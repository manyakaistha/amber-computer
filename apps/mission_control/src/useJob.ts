import { useCallback, useEffect, useRef, useState } from "react";
import { api, openStream } from "./api";
import type { Citation, Dag, Economics, EventRow, LedgerEntry, NodeDetail, NodeStatus, Span, Ticket } from "./types";

export interface JobData {
  dag: Dag | null;
  tickets: Ticket[];
  ledger: LedgerEntry[];
  citations: Citation[];
  events: EventRow[];
  spans: Span[];
  economics: Economics | null;
  nodeDetails: Record<string, NodeDetail>;
  live: boolean;
  error: string | null;
  refresh: () => void;
}

const EMPTY: Omit<JobData, "live" | "error" | "refresh"> = {
  dag: null, tickets: [], ledger: [], citations: [], events: [], spans: [], economics: null, nodeDetails: {},
};

const SUMMARY_NODE_IDS = new Set(["recommend", "po_draft", "need_date", "directory", "report", "late"]);

function isSummaryNode(nodeId: string): boolean {
  return SUMMARY_NODE_IDS.has(nodeId) || nodeId.startsWith("schedule_risk:");
}

/** Loads every panel's data for one job, then keeps it live from the job's SSE stream. */
export function useJob(jobId: string | null, onJobChange: () => void): JobData {
  const [data, setData] = useState(EMPTY);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const current = useRef<string | null>(null);
  const detailCache = useRef<Map<string, NodeDetail>>(new Map());

  const load = useCallback(async (id: string) => {
    try {
      const [dag, tickets, ledger, citations, events, tel] = await Promise.all([
        api.dag(id), api.hitl(id), api.ledger(id), api.citations(id), api.events(id), api.telemetry(id),
      ]);
      if (current.current !== id) return;

      const summaryNodes = dag.nodes.filter((n) => isSummaryNode(n.node_id) && n.output_ref);
      const fetchedEntries = await Promise.all(
        summaryNodes.map(async (n) => {
          const cacheKey = `${id}:${n.node_id}:${n.output_ref}`;
          const cached = detailCache.current.get(cacheKey);
          if (cached) return [n.node_id, cached] as const;
          try {
            const detail = await api.node(id, n.node_id);
            detailCache.current.set(cacheKey, detail);
            return [n.node_id, detail] as const;
          } catch {
            return null;
          }
        }),
      );
      if (current.current !== id) return;

      const nodeDetails: Record<string, NodeDetail> = {};
      for (const entry of fetchedEntries) {
        if (entry) nodeDetails[entry[0]] = entry[1];
      }

      setData({ dag, tickets, ledger, citations, events, spans: tel.spans, economics: tel.economics, nodeDetails });
      setError(null);
    } catch (e) {
      if (current.current === id) setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  const refresh = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { if (current.current) void load(current.current); }, 200);
  }, [load]);

  useEffect(() => {
    current.current = jobId;
    setData(EMPTY);
    setLive(false);
    if (!jobId) return;
    void load(jobId);
    const close = openStream(jobId, (m) => {
      if (m.event === "hello") {
        refresh();
      } else if (m.event === "event_log") {
        const ev = m.data as EventRow;
        setData((d) => (d.events.some((x) => x.seq === ev.seq) ? d : { ...d, events: [...d.events, ev] }));
        refresh();
        onJobChange();
      } else if (m.event === "node_status") {
        const { nodes } = m.data as { nodes: Record<string, NodeStatus> };
        setData((d) => (d.dag ? { ...d, dag: { ...d.dag, nodes: d.dag.nodes.map((n) => ({ ...n, status: nodes[n.node_id] ?? n.status })) } } : d));
        refresh();
      } else if (m.event === "job") {
        onJobChange();
      }
    }, setLive);
    return () => { close(); window.clearTimeout(timer.current); };
  }, [jobId, load, refresh, onJobChange]);

  return { ...data, live, error, refresh };
}
