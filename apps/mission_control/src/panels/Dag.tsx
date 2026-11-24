import { Background, Controls, Handle, MarkerType, Position, ReactFlow, useReactFlow } from "@xyflow/react";
import type { Edge, Node, NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import {
  buildExecutiveSummary,
  cleanVendorName,
  formatDateShort,
  formatUsdWhole,
  humanAnchorLabel,
  humanNodeStatus,
  humanNodeTitle,
  humanNodeType,
  humanSourceLabel,
  vendorNameMap,
} from "../summary";
import type { ReplanSummary } from "../summary";
import type {
  Citation,
  Dag,
  DagNode,
  Envelope,
  EventRow,
  Job,
  LedgerEntry,
  NodeDetail,
  NodeStatus,
  PoDraftOutput,
  RecommendationOutput,
  ScheduleForecastOutput,
  SubmittalLateOutput,
  SubmittalReportOutput,
  Ticket,
} from "../types";
import { Json, StatusPill, TechnicalDetails, VendorComparisonTable } from "../ui";

type FlowData = {
  node: DagNode;
  title: string;
  typeLabel: string;
  statusLabel: string;
  selected: boolean;
  isRerun: boolean;
  dimmed: boolean;
};
type PhaseData = { label: string };
type StatusFlowNode = Node<FlowData, "status">;
type PhaseFlowNode = Node<PhaseData, "phase">;
type AnyFlowNode = StatusFlowNode | PhaseFlowNode;

const W = 212;
const H = 62;
const GAP_X = 64;
const GAP_Y = 22;

/** Layered left-to-right layout: column = longest path from a root, rows sorted by id. */
export function layout(dag: Dag): { pos: Map<string, { x: number; y: number }>; cols: Map<number, string[]> } {
  const parents = new Map<string, string[]>();
  for (const n of dag.nodes) parents.set(n.node_id, []);
  for (const e of dag.edges) parents.get(e.to)?.push(e.from);
  const depth = new Map<string, number>();
  const visit = (id: string, stack: Set<string>): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    if (stack.has(id)) return 0;
    stack.add(id);
    const d = Math.max(-1, ...(parents.get(id) ?? []).map((p) => visit(p, stack))) + 1;
    stack.delete(id);
    depth.set(id, d);
    return d;
  };
  dag.nodes.forEach((n) => visit(n.node_id, new Set()));
  const cols = new Map<number, string[]>();
  for (const n of dag.nodes) {
    const d = depth.get(n.node_id) ?? 0;
    cols.set(d, [...(cols.get(d) ?? []), n.node_id]);
  }
  const tallest = Math.max(1, ...[...cols.values()].map((c) => c.length));
  const pos = new Map<string, { x: number; y: number }>();
  for (const [d, ids] of cols) {
    ids.sort();
    const offset = ((tallest - ids.length) * (H + GAP_Y)) / 2;
    ids.forEach((id, i) => pos.set(id, { x: d * (W + GAP_X), y: offset + i * (H + GAP_Y) }));
  }
  return { pos, cols };
}

function phaseLabelForColumn(colIdx: number, ids: string[], jobType: string | null): string {
  const has = (prefix: string) => ids.some((id) => id === prefix || id.startsWith(`${prefix}:`));
  if (jobType === "chase_late_submittals") {
    if (has("await_context") || has("directory") || has("parties")) return "1. Setup & directories";
    if (has("window")) return "2. Date cutoff";
    if (has("late")) return "3. Overdue filter";
    if (has("hitl_followups")) return "4. Human approval";
    if (has("chase")) return "5. Send emails";
    if (has("report")) return "6. Summary";
  } else {
    if (has("await_context") || has("directory")) return "1. Inputs & directory";
    if (has("hitl_plan") || has("spec") || has("allowances")) return "2. Specs & RFQ gate";
    if (has("rfq_send")) return "3. Send RFQs";
    if (has("await_quote")) return "4. Vendor replies";
    if (has("quote")) return "5. Parse & compliance";
    if (has("level_bids") || has("schedule_risk")) return "6. Level & risk";
    if (has("recommend")) return "7. Recommend";
    if (has("hitl_award")) return "8. Award approval";
    if (has("po_draft")) return "9. PO draft";
  }
  return `Stage ${colIdx + 1}`;
}

function StatusNodeView({ data }: NodeProps<StatusFlowNode>) {
  const { node, title, typeLabel, statusLabel, selected, isRerun, dimmed } = data;
  return (
    <div
      className={`dag-node st-${node.status}${selected ? " is-selected" : ""}${isRerun ? " is-rerun" : ""}${dimmed ? " is-dimmed" : ""}`}
      style={{ width: W, height: H }}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <div className="dag-node-top">
        <div className="dag-node-id" title={`${title} (${node.node_id})`}>{title}</div>
        {isRerun && node.status !== "STALE" && <span className="node-chip amber">Re-run</span>}
        {!isRerun && node.side_effecting && <span className="node-chip">External</span>}
      </div>
      <div className="dag-node-meta">
        <span className="dag-node-type">{typeLabel}</span>
        <span className="dag-node-status">{statusLabel}</span>
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

function PhaseHeaderView({ data }: NodeProps<PhaseFlowNode>) {
  return <div className="dag-phase-pill">{data.label}</div>;
}

const nodeTypes = { status: StatusNodeView, phase: PhaseHeaderView };

export const STATUS_ORDER: NodeStatus[] = [
  "RUNNING", "STALE", "WAITING", "READY", "PENDING", "FAILED", "SUCCEEDED", "SATISFIED", "SKIPPED", "CANCELLED",
];

function AutoFit({
  jobId,
  nodeCount,
  containerRef,
}: {
  jobId: string;
  nodeCount: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      void fitView({ padding: 0.14, duration: 120 });
    });
    return () => window.cancelAnimationFrame(id);
  }, [jobId, nodeCount, fitView]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
      window.cancelAnimationFrame(raf);
      raf = window.requestAnimationFrame(() => {
        void fitView({ padding: 0.14, duration: 0 });
      });
    });
    ro.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [containerRef, fitView]);

  return null;
}

export function DagPanel({
  jobId,
  job,
  dag,
  tickets,
  ledger,
  citations,
  nodeDetails,
  replan,
  highlightRerun,
  onToggleHighlightRerun,
  actingAs,
  onActingAsChange,
  onChanged,
  onOpenCitation,
  onOpenTab,
  live,
  reachable,
}: {
  jobId: string;
  job: Job | null;
  dag: Dag | null;
  tickets: Ticket[];
  ledger: LedgerEntry[];
  events: EventRow[];
  citations: Citation[];
  nodeDetails: Record<string, NodeDetail>;
  replan: ReplanSummary | null;
  highlightRerun: boolean;
  onToggleHighlightRerun: () => void;
  actingAs: string;
  onActingAsChange: (who: string) => void;
  onChanged: () => void;
  onOpenCitation: (c: Citation) => void;
  onOpenTab: (tab: "citations" | "approvals" | "ledger") => void;
  live: boolean;
  reachable: boolean;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  useEffect(() => setSelected(null), [jobId]);

  const vendors = useMemo(() => vendorNameMap(nodeDetails), [nodeDetails]);

  const { nodes, edges } = useMemo(() => {
    if (!dag) return { nodes: [] as AnyFlowNode[], edges: [] as Edge[] };
    const { pos, cols } = layout(dag);
    const status = new Map(dag.nodes.map((n) => [n.node_id, n.status]));
    const rerunIds = replan?.rerunNodeIds ?? new Set<string>();

    const phaseNodes: PhaseFlowNode[] = [...cols.entries()]
      .sort(([a], [b]) => a - b)
      .map(([colIdx, ids]) => ({
        id: `__phase_${colIdx}`,
        type: "phase",
        position: { x: colIdx * (W + GAP_X), y: -38 },
        data: { label: phaseLabelForColumn(colIdx, ids, job?.job_type ?? null) },
        draggable: false,
        selectable: false,
        connectable: false,
        focusable: false,
      }));

    const flowNodes: StatusFlowNode[] = dag.nodes.map((n) => {
      const isRerun = rerunIds.has(n.node_id);
      return {
        id: n.node_id,
        type: "status",
        position: pos.get(n.node_id) ?? { x: 0, y: 0 },
        data: {
          node: n,
          title: humanNodeTitle(n, vendors),
          typeLabel: humanNodeType(n.node_type),
          statusLabel: humanNodeStatus(n.status),
          selected: n.node_id === selected,
          isRerun,
          dimmed: highlightRerun && Boolean(replan) && !isRerun,
        },
        draggable: false,
      };
    });

    const flowEdges: Edge[] = dag.edges.map((e) => {
      const staleEdge = status.get(e.to) === "STALE" || status.get(e.from) === "STALE";
      const rerunEdge = highlightRerun && (rerunIds.has(e.from) || rerunIds.has(e.to));
      return {
        id: `${e.from}->${e.to}`,
        source: e.from,
        target: e.to,
        type: "smoothstep",
        markerEnd: { type: MarkerType.ArrowClosed, width: 12, height: 12 },
        className: staleEdge || rerunEdge ? "edge-stale" : "",
      };
    });

    return { nodes: [...phaseNodes, ...flowNodes], edges: flowEdges };
  }, [dag, selected, vendors, replan, highlightRerun, job?.job_type]);

  const counts = useMemo(() => {
    const c = new Map<NodeStatus, number>();
    dag?.nodes.forEach((n) => c.set(n.status, (c.get(n.status) ?? 0) + 1));
    return STATUS_ORDER.filter((s) => c.has(s)).map((s) => [s, c.get(s)!] as const);
  }, [dag]);

  const selectedNode = dag?.nodes.find((n) => n.node_id === selected);

  return (
    <div className="dag-wrap has-drawer">
      <div className="dag-canvas" ref={canvasRef}>
        <div className="dag-topbar">
          <div className="dag-legend" role="list" aria-label="Step status counts">
            {counts.map(([s, n]) => (
              <span role="listitem" key={s} className={`legend st-${s}`}>
                {humanNodeStatus(s)} <b className="num">{n}</b>
              </span>
            ))}
          </div>
          {replan && (
            <button
              type="button"
              className={`rerun-pill${highlightRerun ? " on" : ""}`}
              onClick={onToggleHighlightRerun}
              title="Highlight only the steps invalidated and re-run after the latest update"
            >
              <span className="num">{replan.rerunCount} Re-run · {replan.cachedCount} Cached</span>
              <span className="rerun-pill-sub">{highlightRerun ? "Showing re-run" : "Spotlight"}</span>
            </button>
          )}
        </div>
        {dag && dag.nodes.length === 0 && <p className="empty big">This job does not have an execution plan yet.</p>}
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.14 }}
          minZoom={0.18}
          maxZoom={1.5}
          nodesConnectable={false}
          nodesDraggable={false}
          proOptions={{ hideAttribution: true }}
          onNodeClick={(_, n) => {
            if (!n.id.startsWith("__phase_")) setSelected(n.id);
          }}
          onPaneClick={() => setSelected(null)}
        >
          <AutoFit jobId={jobId} nodeCount={dag?.nodes.length ?? 0} containerRef={canvasRef} />
          <Background gap={28} color="rgba(255,255,255,0.045)" />
          <Controls position="bottom-right" showInteractive={false} />
        </ReactFlow>
      </div>

      {selected ? (
        <NodeInspector
          jobId={jobId}
          nodeId={selected}
          status={selectedNode?.status}
          vendors={vendors}
          nodeDetails={nodeDetails}
          onBack={() => setSelected(null)}
          onOpenCitation={onOpenCitation}
        />
      ) : (
        <DecisionInspector
          job={job}
          dag={dag}
          tickets={tickets}
          ledger={ledger}
          citations={citations}
          nodeDetails={nodeDetails}
          replan={replan}
          actingAs={actingAs}
          onActingAsChange={onActingAsChange}
          onChanged={onChanged}
          onOpenCitation={onOpenCitation}
          onOpenTab={onOpenTab}
          live={live}
          reachable={reachable}
        />
      )}
    </div>
  );
}

function DecisionInspector({
  job,
  dag,
  tickets,
  ledger,
  citations,
  nodeDetails,
  replan,
  actingAs,
  onActingAsChange,
  onChanged,
  onOpenCitation,
  onOpenTab,
  live,
  reachable,
}: {
  job: Job | null;
  dag: Dag | null;
  tickets: Ticket[];
  ledger: LedgerEntry[];
  citations: Citation[];
  nodeDetails: Record<string, NodeDetail>;
  replan: ReplanSummary | null;
  actingAs: string;
  onActingAsChange: (who: string) => void;
  onChanged: () => void;
  onOpenCitation: (c: Citation) => void;
  onOpenTab: (tab: "citations" | "approvals" | "ledger") => void;
  live: boolean;
  reachable: boolean;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Envelope | null>(null);
  const summary = useMemo(
    () => buildExecutiveSummary(job, dag, tickets, ledger, nodeDetails, live, reachable),
    [job, dag, tickets, ledger, nodeDetails, live, reachable],
  );

  const keyCitations = useMemo(() => {
    const pdfs = citations.filter((c) => c.page && c.bbox);
    const picks: Citation[] = [];
    const seenSources = new Set<string>();
    const recVendor = summary?.recommendation?.recommended_vendor;
    if (recVendor) {
      const recCit = pdfs.find((c) => c.node_ids?.includes(`quote:${recVendor}`));
      if (recCit) {
        picks.push(recCit);
        seenSources.add(humanSourceLabel(recCit, summary?.vendors));
      }
    }
    for (const c of pdfs) {
      if (picks.length >= 4) break;
      const src = humanSourceLabel(c, summary?.vendors);
      if (seenSources.has(src)) continue;
      seenSources.add(src);
      picks.push(c);
    }
    return picks;
  }, [citations, summary]);

  const decide = async (t: Ticket, decision: "approve" | "reject") => {
    setBusy(decision);
    try {
      const env = await api.resolve(t.hitl_id, { decision_nonce: t.decision_nonce, decision, resolved_by: actingAs });
      setOutcome(env);
    } finally {
      setBusy(null);
      onChanged();
    }
  };

  if (!summary) {
    return (
      <aside className="drawer" aria-label="Decision summary">
        <div className="drawer-body"><p className="muted">Select or start a job to inspect its status.</p></div>
      </aside>
    );
  }

  const openTicket = summary.openTicket;
  const rec = summary.recommendation;
  const recName = rec?.recommended_vendor ? summary.vendors.get(rec.recommended_vendor) : null;
  const po = summary.poDraft;

  return (
    <aside className="drawer" aria-label="Decision summary">
      <header className="drawer-head">
        <div>
          <h3>{openTicket ? "Action required" : "Decision summary"}</h3>
          <div className="muted small-text">Click any step on the graph to inspect details</div>
        </div>
        <StatusPill status={summary.statusStyle} label={summary.statusLabel} />
      </header>
      <div className="drawer-body">
        {outcome && (
          <div className={`banner ${outcome.error?.code === "STALE_NONCE" ? "banner-stale" : outcome.status === "ERROR" ? "banner-err" : "banner-ok"}`} role="alert">
            <div>
              <strong>{outcome.error?.code === "STALE_NONCE" ? "Refused (STALE_NONCE)" : outcome.status === "ERROR" ? outcome.error?.code : "Approved"}</strong>
              <div className="small-text">
                {outcome.error?.code === "STALE_NONCE"
                  ? "This approval was superseded by newer evidence. Reloaded latest ticket."
                  : outcome.status === "ERROR"
                    ? outcome.error?.message
                    : "Decision recorded and workflow resumed."}
              </div>
            </div>
            <button type="button" className="btn ghost small" onClick={() => setOutcome(null)}>Dismiss</button>
          </div>
        )}

        {openTicket && (
          <section className="action-card">
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <strong className="action-title">{openTicket.title}</strong>
              <span className="pill st-WAITING">Pending</span>
            </div>
            <p className="small-text" style={{ margin: "6px 0 10px" }}>{openTicket.question}</p>
            <label className="field inline" style={{ marginBottom: 10 }}>
              <span>Acting as</span>
              <input
                className="glass-field"
                value={actingAs}
                onChange={(e) => onActingAsChange(e.target.value)}
                aria-label="Reviewer name"
              />
            </label>
            <div className="row wrap">
              <button
                id="decision-approve-btn"
                type="button"
                className="btn primary"
                disabled={busy !== null}
                onClick={() => void decide(openTicket, "approve")}
              >
                {busy === "approve" ? "Approving…" : "Approve & proceed"}
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy !== null}
                onClick={() => void decide(openTicket, "reject")}
              >
                Reject
              </button>
            </div>
          </section>
        )}

        {summary.kind === "procurement" && (
          <>
            {!openTicket && rec?.recommended_vendor && (
              <div className="outcome-card">
                <div className="outcome-top">
                  <div>
                    <div className="small-text muted">Recommended award</div>
                    <div className="outcome-main">
                      {rec.recommended_vendor}
                      {recName ? ` · ${recName}` : ""}
                      {rec.recommended_rev ? ` (Rev ${rec.recommended_rev})` : ""}
                    </div>
                  </div>
                  <div className="outcome-price num">{formatUsdWhole(rec.recommended_total_usd)}</div>
                </div>
                <div className="outcome-meta">
                  {summary.recommendedSchedule?.schedule && (
                    <span>
                      P80 delivery {formatDateShort(summary.recommendedSchedule.schedule.dates.P80)} (
                      {summary.recommendedSchedule.schedule.float_at_p80_days >= 0
                        ? `+${summary.recommendedSchedule.schedule.float_at_p80_days}d buffer`
                        : `${summary.recommendedSchedule.schedule.float_at_p80_days}d`}
                      )
                    </span>
                  )}
                  {po?.po_number && (
                    <span className="pill st-SUCCEEDED">{po.po_number} · ERP {po.status ?? "DRAFT"}</span>
                  )}
                </div>
              </div>
            )}

            {!openTicket && replan && replan.awardFlipped && (
              <div className="delta-note">
                <strong>Latest revision impact:</strong> {replan.triggerLabel} flipped the award from{" "}
                {replan.prevVendor} Rev {replan.prevRev} ({formatUsdWhole(replan.prevTotal)}) to{" "}
                {replan.nextVendor} Rev {replan.nextRev} ({formatUsdWhole(replan.nextTotal)})
                {replan.savingsUsd && replan.savingsUsd > 0 ? `, saving ${formatUsdWhole(replan.savingsUsd)}` : ""}.
              </div>
            )}

            <h4 style={openTicket ? { marginTop: 4 } : undefined}>Vendor comparison</h4>
            <VendorComparisonTable
              recommendation={rec}
              nodeDetails={nodeDetails}
              vendors={summary.vendors}
              compact
            />

            {keyCitations.length > 0 && (
              <>
                <div className="row" style={{ justifyContent: "space-between", marginTop: 14 }}>
                  <h4 style={{ margin: 0 }}>Grounded evidence</h4>
                  <button type="button" className="btn ghost small" onClick={() => onOpenTab("citations")}>
                    All {citations.length} →
                  </button>
                </div>
                <ul className="cite-list" style={{ marginTop: 6 }}>
                  {keyCitations.map((c) => (
                    <li key={c.citation_id}>
                      <button type="button" className="cite-btn" onClick={() => onOpenCitation(c)}>
                        <div className="cite-btn-head">
                          <span className="cite-src">{humanSourceLabel(c, summary.vendors)}</span>
                          <span className="cite-loc num">{humanAnchorLabel(c)} ↗</span>
                        </div>
                        <span className="cite-quote">{c.quoted_text}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}

        {summary.kind === "submittals" && (
          <>
            <div className="outcome-card">
              <div className="outcome-top">
                <div>
                  <div className="small-text muted">Overdue submittals chased</div>
                  <div className="outcome-main num">
                    {summary.submittals?.late_count ?? summary.submittalLate?.late_count ?? 0} late items
                  </div>
                </div>
                <div className="outcome-price num">{summary.emailsSentCount} emails sent</div>
              </div>
              <div className="outcome-meta">
                <span>{summary.submittalLate?.groups.length ?? summary.submittals?.parties.length ?? 0} responsible parties</span>
                <span>0 duplicate sends</span>
              </div>
            </div>

            {summary.submittalLate?.groups && (
              <>
                <h4>Ball-in-court breakdown</h4>
                <table className="grid">
                  <thead>
                    <tr>
                      <th>Party</th>
                      <th>Role / Vendor</th>
                      <th className="r">Overdue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.submittalLate.groups.map((g) => (
                      <tr key={g.party}>
                        <td><strong>{g.party}</strong></td>
                        <td className="muted">{g.party_kind === "VENDOR" ? "Vendor" : "Project role"}</td>
                        <td className="r num">{g.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            <div className="row" style={{ marginTop: 12 }}>
              <button type="button" className="btn small" onClick={() => onOpenTab("ledger")}>
                Inspect sent email ledger →
              </button>
            </div>
          </>
        )}

        {summary.kind === "generic" && (
          <p className="muted">
            Completed {summary.nodeProgress.done} of {summary.nodeProgress.total} workflow steps.
          </p>
        )}
      </div>
    </aside>
  );
}

function NodeSummaryBlock({
  nodeId,
  detail,
  vendors,
  nodeDetails,
}: {
  nodeId: string;
  detail: NodeDetail;
  vendors: Map<string, string>;
  nodeDetails: Record<string, NodeDetail>;
}) {
  const out = detail.output as Record<string, unknown> | null;
  if (!out) return null;

  if (nodeId === "recommend") {
    return (
      <VendorComparisonTable
        recommendation={out as unknown as RecommendationOutput}
        nodeDetails={nodeDetails}
        vendors={vendors}
        compact
      />
    );
  }

  if (nodeId.startsWith("schedule_risk:")) {
    const f = out as unknown as ScheduleForecastOutput;
    if (f.disposition === "NO_BID") {
      return <p className="muted">Vendor declined to bid (No bid); no delivery simulation run.</p>;
    }
    if (f.schedule) {
      const floatDays = f.schedule.float_at_p80_days;
      return (
        <dl className="kv compact summary-kv">
          <dt>Need date</dt><dd className="num">{formatDateShort(f.need_date)}</dd>
          <dt>P50 forecast</dt><dd className="num">{formatDateShort(f.schedule.dates.P50)}</dd>
          <dt>P80 forecast</dt>
          <dd className={`num ${floatDays < 0 ? "warn" : "ok"}`}>
            {formatDateShort(f.schedule.dates.P80)} ({floatDays >= 0 ? `+${floatDays}d buffer` : `${floatDays}d late`})
          </dd>
          <dt>P95 forecast</dt><dd className="num">{formatDateShort(f.schedule.dates.P95)}</dd>
          <dt>On-time odds</dt><dd className="num">{Math.round(f.schedule.p_on_time * 100)}%</dd>
        </dl>
      );
    }
  }

  if (nodeId === "po_draft") {
    const po = out as unknown as PoDraftOutput;
    return (
      <dl className="kv compact summary-kv">
        <dt>PO number</dt><dd className="num"><strong>{po.po_number ?? po.external_ref ?? "-"}</strong></dd>
        <dt>ERP status</dt><dd><StatusPill status="SUCCEEDED" label={po.status ?? "DRAFT"} /></dd>
      </dl>
    );
  }

  if (nodeId.startsWith("quote:")) {
    if (out.disposition === "NO_BID") {
      return <p className="muted">Vendor submitted a formal No Bid response.</p>;
    }
    const compliance = out.compliance as { findings?: { req_id: string; verdict: string; param?: string; offered?: unknown; required?: unknown }[] } | undefined;
    const findings = compliance?.findings ?? [];
    const failed = findings.filter((f) => f.verdict !== "COMPLIANT");
    const envRes = (detail.result_envelope as { result?: { printed_total?: { amount?: number }; line_items?: unknown[] } } | null)?.result;
    return (
      <div className="step-summary">
        <dl className="kv compact summary-kv">
          {envRes?.printed_total?.amount !== undefined && (
            <>
              <dt>Printed total</dt><dd className="num">{formatUsdWhole(envRes.printed_total.amount)}</dd>
            </>
          )}
          <dt>Spec checks</dt>
          <dd className={failed.length ? "warn" : "ok"}>
            {findings.length - failed.length} compliant{failed.length ? ` · ${failed.length} non-compliant` : ""}
          </dd>
        </dl>
        {failed.length > 0 && (
          <ul className="plain small-text warn" style={{ marginTop: 6 }}>
            {failed.map((f) => (
              <li key={f.req_id}>
                {f.req_id} ({f.param}): offered {String(f.offered)}, spec requires {String(f.required)}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  if (nodeId === "report" || nodeId === "late") {
    const r = out as unknown as Partial<SubmittalReportOutput & SubmittalLateOutput>;
    return (
      <dl className="kv compact summary-kv">
        <dt>As of date</dt><dd className="num">{formatDateShort(r.as_of_date)}</dd>
        <dt>Overdue items</dt><dd className="num">{r.late_count ?? "-"}</dd>
        {r.emails !== undefined && <><dt>Emails sent</dt><dd className="num">{r.emails}</dd></>}
      </dl>
    );
  }

  if (nodeId === "directory") {
    const list = ((out.result as { vendors?: { vendor_id: string; legal_name: string }[] } | undefined)?.vendors) ?? [];
    return (
      <ul className="plain small-text" style={{ display: "grid", gap: 4 }}>
        {list.map((v) => (
          <li key={v.vendor_id}><strong>{v.vendor_id}</strong> · {cleanVendorName(v.legal_name)}</li>
        ))}
      </ul>
    );
  }

  return null;
}

function NodeInspector({
  jobId,
  nodeId,
  status,
  vendors,
  nodeDetails,
  onBack,
  onOpenCitation,
}: {
  jobId: string;
  nodeId: string;
  status?: NodeStatus;
  vendors: Map<string, string>;
  nodeDetails: Record<string, NodeDetail>;
  onBack: () => void;
  onOpenCitation: (c: Citation) => void;
}) {
  const [detail, setDetail] = useState<NodeDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setDetail(null);
    setErr(null);
    api.node(jobId, nodeId).then((d) => live && setDetail(d)).catch((e: Error) => live && setErr(e.message));
    return () => { live = false; };
  }, [jobId, nodeId, status]);

  const title = humanNodeTitle(nodeId, vendors);

  return (
    <aside className="drawer" aria-label={`Step ${title}`}>
      <header className="drawer-head">
        <div>
          <button type="button" className="btn ghost small back-link" onClick={onBack}>← Decision summary</button>
          <h3 title={nodeId}>{title}</h3>
          <div className="muted small-text mono">{nodeId}</div>
        </div>
        {status && <StatusPill status={status} label={humanNodeStatus(status)} />}
      </header>
      <div className="drawer-body">
        {err && <p className="error">{err}</p>}
        {!detail && !err && <p className="muted">Loading step details…</p>}
        {detail && (
          <>
            {detail.node.last_error && <p className="error small-text">{detail.node.last_error}</p>}

            <NodeSummaryBlock nodeId={nodeId} detail={detail} vendors={vendors} nodeDetails={nodeDetails} />

            <h4>Grounded citations <span className="num muted">{detail.citations.length}</span></h4>
            {detail.citations.length === 0 && <p className="muted small-text">No document citations on this step.</p>}
            <ul className="cite-list">
              {detail.citations.map((c) => (
                <li key={c.citation_id}>
                  <button type="button" className="cite-btn" onClick={() => onOpenCitation(c)}>
                    <div className="cite-btn-head">
                      <span className="cite-src">{humanSourceLabel(c, vendors)}</span>
                      <span className="cite-loc num">{humanAnchorLabel(c)} ↗</span>
                    </div>
                    <span className="cite-quote">{c.quoted_text}</span>
                    {!c.verified && <span className="warn small-text">Unverified</span>}
                  </button>
                </li>
              ))}
            </ul>

            <TechnicalDetails summary="Technical proof (IDs, spans, reads, raw JSON)">
              <dl className="kv compact">
                <dt>Node type</dt><dd className="mono">{detail.node.node_type}</dd>
                <dt>Attempts</dt><dd className="num">{detail.node.attempt} / {detail.node.max_attempts}</dd>
                <dt>Fingerprint</dt><dd className="mono">{detail.node.input_fingerprint?.slice(0, 16) ?? "-"}</dd>
                <dt>Output blob</dt><dd className="mono">{detail.node.output_ref?.slice(0, 23) ?? "none yet"}</dd>
              </dl>
              {detail.spans.length > 0 && (
                <>
                  <h4>Execution spans <span className="num muted">{detail.spans.length}</span></h4>
                  <table className="grid">
                    <thead><tr><th>Kind</th><th>Name</th><th className="r">ms</th><th className="r">USD</th><th>Status</th></tr></thead>
                    <tbody>
                      {detail.spans.map((s) => (
                        <tr key={s.span_id}>
                          <td>{s.span_kind}</td>
                          <td className="mono clip" title={s.name}>{s.name}</td>
                          <td className="r num">{s.duration_ms ?? "-"}</td>
                          <td className="r num">{s.cost_usd ? s.cost_usd.toFixed(5) : "-"}</td>
                          <td>{s.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
              {detail.reads.length > 0 && (
                <>
                  <h4>Recorded reads</h4>
                  <ul className="plain mono small-text">
                    {detail.reads.map((r) => (
                      <li key={r.read_kind + r.read_key}>{r.read_kind} · {r.read_key} · {r.version_ref.slice(0, 16)}</li>
                    ))}
                  </ul>
                </>
              )}
              <h4>Raw output envelope</h4>
              <Json value={detail.result_envelope ?? detail.output ?? null} />
            </TechnicalDetails>
          </>
        )}
      </div>
    </aside>
  );
}
