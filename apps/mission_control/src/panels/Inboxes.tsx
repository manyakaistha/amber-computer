import { useState } from "react";
import { ws } from "../api";
import { QUARANTINE_FIXTURE } from "../fixtures";
import { EmptyState, Resource, SourceBadge, useAsync } from "../resilience";
import { Json, Panel, shortTime } from "../ui";
import type { NextAction } from "../workspaceTypes";

const KIND_LABEL: Record<NextAction["kind"], string> = {
  decision: "Decision", missing_info: "Missing information", conflict: "Conflicting evidence", failed_step: "Failed step",
};

export function NextActionsPanel({ onOpenJob, onCounts }: { onOpenJob: (jobId: string) => void; onCounts?: (n: number) => void }) {
  const res = useAsync(async () => { const d = await ws.nextActions(); onCounts?.(d.total); return d; }, [], 5000);
  return (
    <Panel title="Next actions" aside={res.data && <span className="muted">{res.data.total} waiting</span>}>
      <Resource res={res} rows={4}>{(d) => (
        d.total === 0 ? <EmptyState title="Nothing needs you right now" hint="Decisions, missing information, conflicts and failed steps appear here, most urgent first." /> : (
          <>
            <div className="row wrap">{Object.entries(d.counts).map(([k, n]) => <span key={k} className="badge amber">{KIND_LABEL[k as NextAction["kind"]] ?? k}: {n}</span>)}</div>
            <ul className="tickets">{d.items.map((i) => (
              <li key={`${i.kind}-${i.ref}`} className="ticket">
                <header><h3>{i.title}</h3><span className="pill st-STALE">{KIND_LABEL[i.kind]} · {i.severity}</span></header>
                <p>{i.detail}</p>
                <div className="row"><button className="btn small" onClick={() => onOpenJob(i.job_id)}>Open job</button>
                  <span className="muted small-text">{shortTime(i.created_at)}</span></div>
              </li>))}</ul>
          </>))}
      </Resource>
    </Panel>
  );
}

export function ConnectionsPanel() {
  const health = useAsync(() => ws.health(), []);
  const recon = useAsync(() => ws.reconciliation(), []);
  const quarantine = useAsync(() => ws.quarantine(), []);
  const [dismissed, setDismissed] = useState<string[]>([]);
  return (
    <div className="stack">
      <Panel title="Connection health" aside={health.data && <SourceBadge kind={health.data.source === "registry" ? "live" : "unavailable"} note={health.data.reason} />}>
        <Resource res={health} rows={2}>{(h) => (
          Object.keys(h.specialists).length === 0
            ? <EmptyState title="No adapters reporting" hint={h.reason ?? "Specialist and mailbox adapters appear here with token and breaker status."} />
            : <table className="grid"><thead><tr><th>Adapter</th><th>Live</th><th>Ready</th><th>Breaker</th><th>Failures</th><th>Last error</th></tr></thead>
              <tbody>{Object.entries(h.specialists).map(([n, s]) => <tr key={n}><td>{n}</td><td>{s.live ? "yes" : "NO"}</td><td>{s.ready ? "yes" : "NO"}</td><td>{s.breaker}</td><td className="num">{s.consecutive_failures}</td><td>{s.last_error ?? ""}</td></tr>)}</tbody></table>
        )}</Resource>
      </Panel>

      <Panel title="Send reconciliation" aside={<SourceBadge kind="live" note="unresolved ledger rows" />}>
        <Resource res={recon} rows={2}>{(r) => (
          r.items.length === 0
            ? <EmptyState title="Every outside action has a known outcome" hint="Sends whose result is unknown would be listed here for reconciliation." />
            : <>
              <p className="muted">{r.note}</p>
              <ul className="tickets">{r.items.map((i) => <li key={i.idem_key} className="ticket"><header><h3>{i.connector}/{i.action}</h3><span className="pill st-STALE">{i.status}</span></header>
                <p className="mono">{i.idem_key} · job {i.job_id}</p><p className="muted">Provider evidence: {i.provider_evidence ? "attached" : "not available yet"}</p><Json value={i} collapsed /></li>)}</ul></>
        )}</Resource>
      </Panel>

      <Panel title="Quarantined inbound messages" aside={<SourceBadge kind={quarantine.data?.source === "live" ? "live" : "fixture"} note="Gmail adapter (#36) has not landed; rows below are fixtures" />}>
        <Resource res={quarantine} rows={2}>{(q) => {
          const rows = q.source === "live" ? q.items : QUARANTINE_FIXTURE;
          const shown = rows.filter((r) => !dismissed.includes(r.message_id));
          return (
            <>
              {q.source !== "live" && <div className="banner banner-stale" role="note"><div>Sample fixtures, not live mail. {q.reason}</div></div>}
              {shown.length === 0 ? <EmptyState title="Quarantine is empty" /> : (
                <ul className="tickets">{shown.map((m) => (
                  <li key={m.message_id} className="ticket"><header><h3>{m.subject}</h3><span className="pill st-STALE">{m.reason}</span></header>
                    <p className="mono">{m.from} · {shortTime(m.received_at)}</p>
                    <div className="row"><button className="btn small" disabled title="Assign needs the live quarantine API (#36)">Assign to job</button>
                      <button className="btn small" onClick={() => setDismissed((d) => [...d, m.message_id])}>Dismiss (this view only)</button></div></li>))}</ul>)}
            </>);
        }}</Resource>
      </Panel>
    </div>
  );
}
