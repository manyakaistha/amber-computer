import { useCallback, useEffect, useRef, useState } from "react";
import { api, openStream } from "./api";
import type { Citation, Dag, Economics, EventRow, LedgerEntry, NodeStatus, Span, Ticket } from "./types";

export interface JobData {
  dag: Dag | null;
  tickets: Ticket[];
  ledger: LedgerEntry[];
  citations: Citation[];
  events: EventRow[];
  spans: Span[];
  economics: Economics | null;
  live: boolean;
  error: string | null;
  refresh: () => void;
  /** Per-resource failure message from the latest refresh; absent key = last attempt succeeded. */
  resourceErrors?: Partial<Record<JobResource, string>>;
  /** ISO timestamp of the last refresh in which the core resources (dag, tickets) loaded. */
  lastUpdated?: string | null;
  /** True until the first load attempt for this job has settled. */
  initialLoading?: boolean;
}

export type JobResource = "dag" | "tickets" | "ledger" | "citations" | "events" | "telemetry";
const CORE: JobResource[] = ["dag", "tickets"];

type Loaded = Pick<JobData, "dag" | "tickets" | "ledger" | "citations" | "events" | "spans" | "economics">;
const EMPTY: Loaded = {
  dag: null, tickets: [], ledger: [], citations: [], events: [], spans: [], economics: null,
};

/** Loads every panel's data for one job, then keeps it live from the job's SSE stream. */
export function useJob(jobId: string | null, onJobChange: () => void): JobData {
  const [data, setData] = useState(EMPTY);
  const [loadedJob, setLoadedJob] = useState<string | null>(null);
  const latestLoad = useRef(0);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resourceErrors, setResourceErrors] = useState<Partial<Record<JobResource, string>>>({});
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const current = useRef<string | null>(null);

  const load = useCallback(async (id: string) => {
    const generation = ++latestLoad.current;
    const keys: JobResource[] = ["dag", "tickets", "ledger", "citations", "events", "telemetry"];
    const results = await Promise.allSettled([
      api.dag(id), api.hitl(id), api.ledger(id), api.citations(id), api.events(id), api.telemetry(id),
    ]);
    if (current.current !== id || generation !== latestLoad.current) return;
    const errs: Partial<Record<JobResource, string>> = {};
    const [dag, tickets, ledger, citations, events, tel] = results;
    results.forEach((r, i) => {
      if (r.status === "rejected") errs[keys[i]] = r.reason instanceof Error ? r.reason.message : String(r.reason);
    });
    // Keep the last good data per resource: only fulfilled results overwrite.
    setData((d) => ({
      dag: dag.status === "fulfilled" ? dag.value : d.dag,
      tickets: tickets.status === "fulfilled" ? tickets.value : d.tickets,
      ledger: ledger.status === "fulfilled" ? ledger.value : d.ledger,
      citations: citations.status === "fulfilled" ? citations.value : d.citations,
      events: events.status === "fulfilled" ? events.value : d.events,
      spans: tel.status === "fulfilled" ? tel.value.spans : d.spans,
      economics: tel.status === "fulfilled" ? tel.value.economics : d.economics,
    }));
    setResourceErrors(errs);
    setLoadedJob(id);
    const coreFailed = CORE.find((k) => errs[k]);
    setError(coreFailed ? errs[coreFailed]! : null);
    // Freshness tracks the decision-critical core (dag, tickets); optional resource failures are reported separately.
    if (!coreFailed) setLastUpdated(new Date().toISOString());
  }, []);

  const refresh = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { if (current.current) void load(current.current); }, 200);
  }, [load]);

  useEffect(() => {
    current.current = jobId;
    setData(EMPTY);
    setLoadedJob(null);
    setError(null);
    setResourceErrors({});
    setLastUpdated(null);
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
    return () => { current.current = null; latestLoad.current++; close(); window.clearTimeout(timer.current); };
  }, [jobId, load, refresh, onJobChange]);

  const matching = loadedJob === jobId;
  return { ...(matching ? data : EMPTY), live: matching && live, error: current.current === jobId ? error : null, refresh,
    resourceErrors: matching ? resourceErrors : {}, lastUpdated: matching ? lastUpdated : null,
    initialLoading: Boolean(jobId) && !matching };
}
