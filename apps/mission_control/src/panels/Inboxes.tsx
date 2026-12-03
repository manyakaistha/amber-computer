import { useState } from "react";
import { ws } from "../api";
// (quarantine assign/dismiss go through amberd -> mcp_gmail tools; the reviewer is the verified actor server-side)
import { QUARANTINE_FIXTURE } from "../fixtures";
import { EmptyState, Resource, SourceBadge, useAsync } from "../resilience";
import { Json, Panel, shortTime } from "../ui";
import { Icon } from "../shell/Icon";
import type { Job } from "../types";
import type { NextAction } from "../workspaceTypes";

const ACTION_LABEL: Record<NextAction["kind"], string> = {
  decision: "Decision needed",
  missing_info: "Information needed",
  conflict: "Check conflicting information",
  failed_step: "Work interrupted",
};

export function NextActionsPanel({ jobs, onOpen }: { jobs: Job[]; onOpen: (item: NextAction) => void }) {
  const requests = useAsync(() => ws.nextActions(), [], 5000);
  return (
    <Resource res={requests} rows={3}>{({ items }) =>
      items.length === 0 ? (
        <EmptyState title="You’re caught up" hint="Amber will put new requests here when it needs your help." />
      ) : (
        <ul className="attention-list" aria-label="Requests that need your attention">
          {items.map((item) => {
            const job = jobs.find(j => j.job_id === item.job_id);
            const label = item.node_id === "hitl_award" ? "Review a purchase order draft" : ACTION_LABEL[item.kind];
            return (
              <li key={`${item.kind}-${item.ref}`}>
                <span className="attention-icon"><Icon name={item.kind === "failed_step" ? "clock" : "inbox"} /></span>
                <div><h2>{label}</h2><p>{job?.goal_text ?? "Open the job for context"}</p></div>
                <button className="btn primary" onClick={() => onOpen(item)}>
                  {item.kind === "failed_step" ? "See what stopped" : "Review request"}<Icon name="arrow" />
                </button>
              </li>
            );
          })}
        </ul>
      )
    }</Resource>
  );
}

export function ConnectionsPanel() {
  const health = useAsync(() => ws.health(), []);
  const recon = useAsync(() => ws.reconciliation(), []);
  const quarantine = useAsync(() => ws.quarantine(), []);
  const [dismissed] = useState<number[]>([]);
  const [jobFor, setJobFor] = useState<Record<number, string>>({});
  const [actionErr, setActionErr] = useState<string | null>(null);
  const act = async (id: number, action: "assign" | "dismiss") => {
    setActionErr(null);
    try { await ws.resolveQuarantine(id, action, { job_id: jobFor[id]?.trim() || undefined }); quarantine.reload(); }
    catch (e) { setActionErr(e instanceof Error ? e.message : String(e)); }
  };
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

      <Panel title="Quarantined inbound messages" aside={<SourceBadge kind={quarantine.data?.source === "live" ? "live" : "fixture"} note="Live when a Gmail store is configured on this amberd; otherwise sample fixtures" />}>
        <Resource res={quarantine} rows={2}>{(q) => {
          const live = q.source === "live";
          const rows = live ? q.items : QUARANTINE_FIXTURE;
          const shown = rows.filter((r) => !dismissed.includes(r.quarantine_id));
          return (
            <>
              {!live && <div className="banner banner-stale" role="note"><div>Sample fixtures, not live mail. {q.reason}</div></div>}
              {actionErr && <p className="error" role="alert">{actionErr}</p>}
              {shown.length === 0 ? <EmptyState title="Quarantine is empty" hint="Messages that cannot be matched to exactly one job wait here for a person." /> : (
                <ul className="tickets">{shown.map((m) => (
                  <li key={m.quarantine_id} className="ticket"><header><h3>{m.subject}</h3><span className="pill st-STALE">{m.reason}</span></header>
                    <p className="mono">{m.from} · {shortTime(m.received_at)}{m.project_id ? ` · ${m.project_id}` : ""}</p>
                    {live && <div className="row wrap">
                      <input className="glass-field" placeholder="Job id to assign" aria-label={`Job for message ${m.quarantine_id}`} value={jobFor[m.quarantine_id] ?? ""}
                        onChange={(e) => setJobFor((j) => ({ ...j, [m.quarantine_id]: e.target.value }))} />
                      <button className="btn small" disabled={!jobFor[m.quarantine_id]?.trim()} onClick={() => void act(m.quarantine_id, "assign")}>Assign to job</button>
                      <button className="btn small" onClick={() => void act(m.quarantine_id, "dismiss")}>Dismiss</button></div>}</li>))}</ul>)}
            </>);
        }}</Resource>
      </Panel>
    </div>
  );
}
