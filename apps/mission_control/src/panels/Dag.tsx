import { Background, Controls, Handle, MarkerType, Position, ReactFlow } from "@xyflow/react";
import type { Edge, Node, NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type { Citation, Dag, DagNode, NodeDetail, NodeStatus } from "../types";
import { Json, StatusPill } from "../ui";

type FlowData = { node: DagNode; selected: boolean };
type StatusFlowNode = Node<FlowData, "status">;

const W = 196;
const H = 58;
const GAP_X = 70;
const GAP_Y = 26;

/** Layered left-to-right layout: column = longest path from a root, rows sorted by id. */
export function layout(dag: Dag): Map<string, { x: number; y: number }> {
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
  return pos;
}

function StatusNodeView({ data }: NodeProps<StatusFlowNode>) {
  const { node, selected } = data;
  return (
    <div className={`dag-node st-${node.status}${selected ? " is-selected" : ""}`} style={{ width: W, height: H }}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <div className="dag-node-id" title={node.node_id}>{node.node_id}</div>
      <div className="dag-node-meta">
        <span className="mono">{node.node_type}</span>
        <span className="dag-node-status">{node.status}{node.side_effecting ? " · effect" : ""}</span>
      </div>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

const nodeTypes = { status: StatusNodeView };

export const STATUS_ORDER: NodeStatus[] = ["RUNNING", "READY", "WAITING", "PENDING", "STALE", "FAILED", "SUCCEEDED", "SATISFIED", "SKIPPED", "CANCELLED"];

export function DagPanel({ jobId, dag, onOpenCitation }: { jobId: string; dag: Dag | null; onOpenCitation: (c: Citation) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => setSelected(null), [jobId]);

  const { nodes, edges } = useMemo(() => {
    if (!dag) return { nodes: [] as StatusFlowNode[], edges: [] as Edge[] };
    const pos = layout(dag);
    const status = new Map(dag.nodes.map((n) => [n.node_id, n.status]));
    return {
      nodes: dag.nodes.map<StatusFlowNode>((n) => ({
        id: n.node_id, type: "status", position: pos.get(n.node_id) ?? { x: 0, y: 0 },
        data: { node: n, selected: n.node_id === selected }, draggable: false,
      })),
      edges: dag.edges.map<Edge>((e) => ({
        id: `${e.from}->${e.to}`, source: e.from, target: e.to, type: "smoothstep",
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14 },
        className: status.get(e.to) === "STALE" || status.get(e.from) === "STALE" ? "edge-stale" : "",
      })),
    };
  }, [dag, selected]);

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    dag?.nodes.forEach((n) => c.set(n.status, (c.get(n.status) ?? 0) + 1));
    return STATUS_ORDER.filter((s) => c.has(s)).map((s) => [s, c.get(s)!] as const);
  }, [dag]);

  return (
    <div className={`dag-wrap${selected ? " has-drawer" : ""}`}>
      <div className="dag-canvas">
        <div className="dag-legend" role="list" aria-label="Node status counts">
          {counts.map(([s, n]) => <span role="listitem" key={s} className={`legend st-${s}`}>{s} <b className="num">{n}</b></span>)}
        </div>
        {dag && dag.nodes.length === 0 && <p className="empty">This job has no plan yet.</p>}
        <ReactFlow
          nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.12 }} minZoom={0.15}
          nodesConnectable={false} nodesDraggable={false} proOptions={{ hideAttribution: true }}
          onNodeClick={(_, n) => setSelected(n.id)} onPaneClick={() => setSelected(null)}
        >
          <Background gap={28} color="rgba(255,255,255,0.05)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      {selected && <NodeDrawer jobId={jobId} nodeId={selected} status={dag?.nodes.find((n) => n.node_id === selected)?.status} onClose={() => setSelected(null)} onOpenCitation={onOpenCitation} />}
    </div>
  );
}

function NodeDrawer({ jobId, nodeId, status, onClose, onOpenCitation }: {
  jobId: string; nodeId: string; status?: NodeStatus; onClose: () => void; onOpenCitation: (c: Citation) => void;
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

  return (
    <aside className="drawer" aria-label={`Node ${nodeId}`}>
      <header className="drawer-head">
        <div>
          <h3 className="mono" title={nodeId}>{nodeId}</h3>
          <div className="muted mono">{detail?.node.node_type}</div>
        </div>
        <div className="row">{status && <StatusPill status={status} />}<button className="btn ghost" onClick={onClose} aria-label="Close node drawer">Close</button></div>
      </header>
      <div className="drawer-body">
        {err && <p className="error">{err}</p>}
        {!detail && !err && <p className="muted">Loading node envelope…</p>}
        {detail && (
          <>
            {detail.node.last_error && <p className="error mono">{detail.node.last_error}</p>}
            <dl className="kv">
              <dt>attempt</dt><dd className="num">{detail.node.attempt} / {detail.node.max_attempts}</dd>
              <dt>fingerprint</dt><dd className="mono">{detail.node.input_fingerprint?.slice(0, 16) ?? "-"}</dd>
              <dt>output</dt><dd className="mono">{detail.node.output_ref?.slice(0, 23) ?? "none yet"}</dd>
            </dl>
            <h4>Citations <span className="num muted">{detail.citations.length}</span></h4>
            {detail.citations.length === 0 && <p className="muted">No citations on this node.</p>}
            <ul className="cite-list">
              {detail.citations.map((c) => (
                <li key={c.citation_id}>
                  <button className="cite-btn" onClick={() => onOpenCitation(c)}>
                    <span className="mono">{c.anchor_type}{c.page ? ` p${c.page}` : ""}{c.sheet_cell ? ` ${c.sheet_cell}` : ""}</span>
                    <span className="cite-quote">{c.quoted_text}</span>
                    <span className={c.verified ? "ok" : "warn"}>{c.verified ? "verified" : "unverified"}</span>
                  </button>
                </li>
              ))}
            </ul>
            <h4>Spans <span className="num muted">{detail.spans.length}</span></h4>
            <table className="grid">
              <thead><tr><th>kind</th><th>name</th><th className="r">ms</th><th className="r">USD</th><th>status</th></tr></thead>
              <tbody>{detail.spans.map((s) => (
                <tr key={s.span_id}><td>{s.span_kind}</td><td className="mono clip" title={s.name}>{s.name}</td>
                  <td className="r num">{s.duration_ms ?? "-"}</td><td className="r num">{s.cost_usd ? s.cost_usd.toFixed(5) : "-"}</td><td>{s.status}</td></tr>
              ))}</tbody>
            </table>
            <h4>Reads</h4>
            <ul className="plain mono">{detail.reads.map((r) => <li key={r.read_kind + r.read_key}>{r.read_kind} · {r.read_key} · {r.version_ref.slice(0, 18)}</li>)}
              {detail.reads.length === 0 && <li className="muted">none recorded</li>}</ul>
            <h4>Envelope</h4>
            <Json value={detail.result_envelope ?? detail.output ?? null} />
          </>
        )}
      </div>
    </aside>
  );
}
