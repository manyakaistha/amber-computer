// "Needs reconciliation" (#56 on top of the #54 endpoint): ledger rows of this job whose outcome is UNKNOWN_OUTCOME (the
// request left and the answer was lost). Presentational like JobDocument: JobScreen supplies the rows from
// GET /api/workspace/reconciliation and the POST /api/jobs/{job_id}/ledger/{key}/reconcile call.
//
// Semantics are only those of docs/api/issue-54-workspace-endpoints.md ("Reconciliation"):
// * delivered     -> the row becomes COMMITTED with the operator's external_ref (required); the effect is never re-sent.
// * not_delivered -> the row returns to PREPARED; the engine itself then dispatches the already-approved packet once under
//                    the same key. The endpoint never calls a provider.
import { useRef, useState } from "react";
import type { RefObject } from "react";
import { ApiError } from "../api";
import { relativeTime } from "../shell/jobs";
import type { Dag, EventRow, LedgerEntry, Ticket } from "../types";
import { humanize } from "../ui";
import type { ApprovalPacket, ReconcileRequest, ReconcileResult, ReconciliationItem } from "../workspaceTypes";
import { Modal } from "./Modal";

export type ReconcileOutcome = ReconcileRequest["outcome"];

export interface ReconcileProps {
  /** This job's UNKNOWN_OUTCOME rows from the latest reconciliation read. */
  rows: ReconciliationItem[];
  /** The reconciliation read failed (latest error) or has not answered yet: an open reconcile ticket is then still announced. */
  error: string | null;
  loading: boolean;
  onReconcile: (row: ReconciliationItem, body: ReconcileRequest) => Promise<ReconcileResult>;
  /** Fixture-only: pretend a submission is in flight. */
  forceSubmitting?: boolean;
}

type Done = { row: ReconciliationItem; outcome: ReconcileOutcome; result: ReconcileResult | null; error: string | null };

/** True for the engine's reconcile ticket (the options the reconcile endpoint answers). The job screen does not offer
 *  generic Approve / Reject for it: approving without an option leaves the row unresolved, and rejecting reads as dropping it. */
export const isReconcileTicket = (t: { options?: { option_id?: string; id?: string }[] }) =>
  (t.options ?? []).some((o) => (o.option_id ?? o.id) === "confirm_delivered");

const actionText = (r: ReconciliationItem) => r.connector === "email" || r.action?.startsWith("send_") ? "email" : humanize(r.action ?? "action").toLowerCase();
const heading = (r: ReconciliationItem, to: string | null) => `Delivery unknown · ${actionText(r)}${to ? ` to ${to}` : ""}`;

/** Recipient of this exact effect: the approved packet whose request_hash is the row's (the ledger itself holds no args),
 *  else the step's own to_addrs param. Null when neither records one. */
function target(r: ReconciliationItem, dag: Dag | null, packets: ApprovalPacket[] | null): string | null {
  const strs = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string") ? (v as string[]).join(", ") : null;
  const effect = r.request_hash ? packets?.flatMap((p) => p.effects).find((e) => e.request_hash === r.request_hash) : undefined;
  return strs(effect?.to_addrs) ?? strs(dag?.nodes.find((n) => n.node_id === r.node_id)?.params?.to_addrs);
}

function errorText(e: unknown): string {
  if (!(e instanceof ApiError)) return "No answer from Amber · outcome of this request unknown";
  switch (e.status) {
    case 401: return "401 · credentials refused · not recorded";
    case 403: return "403 · role cannot reconcile (approver, project manager or admin) · not recorded";
    case 404: return "404 · no such action in this job · not recorded";
    case 409: return "409 · already resolved or being applied · not recorded";
    case 422: return `422 · ${e.message} · not recorded`;
    default: return `${e.status} ${e.code} · ${e.message} · not recorded`;
  }
}

export function ReconcileSection({ rec, ledger, events, tickets, dag, packets, verifiedActor, offline, now }: {
  rec: ReconcileProps; ledger: LedgerEntry[]; events: EventRow[]; tickets: Ticket[]; dag: Dag | null; packets: ApprovalPacket[] | null;
  verifiedActor: string | null; offline: boolean; now?: number;
}) {
  const [done, setDone] = useState<Record<string, Done>>({});
  const [confirm, setConfirm] = useState<{ row: ReconciliationItem; outcome: ReconcileOutcome } | null>(null);
  const [ref, setRef] = useState("");
  const [who, setWho] = useState("mission-control");
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const triggers = useRef(new Map<string, HTMLButtonElement | null>());
  const returnTo = useRef<HTMLElement | null>(null);
  const resultRefs = useRef(new Map<string, HTMLDivElement | null>());
  const cancelRef = useRef<HTMLButtonElement>(null);
  const busy = submitting || Boolean(rec.forceSubmitting);

  // Rows answered here stay listed (with their persisted outcome) after they leave the UNKNOWN_OUTCOME list.
  const keys = new Set(rec.rows.map((r) => r.idem_key));
  const rows = [...rec.rows, ...Object.values(done).filter((d) => !keys.has(d.row.idem_key)).map((d) => d.row)];
  // A row resolved elsewhere while its dialog is open stays (and keeps the dialog) until Confirm or Cancel answers it.
  if (confirm && !rows.some((r) => r.idem_key === confirm.row.idem_key)) rows.push(confirm.row);
  // Open reconcile tickets of this job that no listed row carries (list failed, still loading, or not caught up): the
  // generic decision flow hides them, so they are announced here rather than disappearing.
  const listed = new Set(rec.rows.map((r) => r.reconcile?.hitl_id).filter(Boolean));
  const unlisted = tickets.filter((t) => t.status === "OPEN" && isReconcileTicket(t) && !listed.has(t.hitl_id)).length;
  if (rows.length === 0 && unlisted === 0) return null;

  const ask = (row: ReconciliationItem, outcome: ReconcileOutcome) => {
    returnTo.current = triggers.current.get(`${row.idem_key}:${outcome}`) ?? null;
    setRef("");
    setConfirm({ row, outcome });
  };

  const submit = async () => {
    if (!confirm || inFlight.current) return;
    if (confirm.outcome === "delivered" && !ref.trim()) return;
    inFlight.current = true;
    setSubmitting(true);
    const { row, outcome } = confirm;
    const body: ReconcileRequest = { outcome, ...(outcome === "delivered" ? { external_ref: ref.trim() } : {}),
      // With a verified identity amberd stamps resolved_by itself; only an unverified session sends its label.
      ...(verifiedActor ? {} : { resolved_by: who.trim() || "mission-control" }) };
    let d: Done;
    try {
      d = { row, outcome, result: await rec.onReconcile(row, body), error: null };
    } catch (e) {
      d = { row, outcome, result: null, error: errorText(e) };
    }
    setDone((m) => ({ ...m, [row.idem_key]: d }));
    inFlight.current = false;
    setSubmitting(false);
    returnTo.current = null;
    setConfirm(null);
    // After the dialog's close event restores focus, move it to the persisted result.
    window.setTimeout(() => {
      const r = resultRefs.current.get(row.idem_key);
      if (!r) return;
      r.focus({ preventScroll: true });
      r.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }, 80);
  };

  const open = rec.rows.length;
  return (
    <section className="w-section" aria-labelledby="w-sec-reconcile">
      <header className="w-section-head">
        <h2 id="w-sec-reconcile" className="w-h2" tabIndex={-1}>Needs reconciliation</h2>
        {open > 0 && <span className="w-count">{open}</span>}
      </header>
      {open > 0 && offline && <p className="w-note" role="status">Reconnecting · paused</p>}
      {unlisted > 0 && (
        <p className="w-note" role="status">Delivery unknown · {unlisted} waiting · {rec.error ? `list unavailable (${rec.error})` : rec.loading ? "list loading" : "list not updated yet"}</p>
      )}
      {rows.map((r) => {
        const to = target(r, dag, packets);
        const d = done[r.idem_key];
        const pending = keys.has(r.idem_key) && !(d && d.result);
        return (
          <div key={r.idem_key} className="w-decision" aria-label={heading(r, to)}>
            <h3 className="w-h3">{heading(r, to)}</h3>
            <dl className="w-confirm-effects">
              <dt>Action</dt><dd><span className="w-mono">{r.connector}/{r.action}</span>{r.mode ? <span className="w-muted"> · {r.mode.toLowerCase()}</span> : null}</dd>
              {to && <><dt>Recipient</dt><dd>{to}</dd></>}
              <dt>Attempted</dt><dd><time dateTime={r.prepared_at} className="w-num" title={new Date(r.prepared_at).toLocaleString()}>{relativeTime(r.prepared_at, now)}</time>
                <span className="w-muted"> · step <span className="w-mono">{r.node_id}</span></span></dd>
              <dt>Cause</dt><dd>{r.interruption?.reason ? r.interruption.reason.replace(/^UNKNOWN_OUTCOME:\s*/, "") : <span className="w-muted">Not recorded</span>}</dd>
            </dl>
            {d && <ResultNote d={d} entry={ledger.find((e) => e.idem_key === r.idem_key) ?? null} verifiedActor={verifiedActor}
              via={commitVia(events, r.idem_key)}
              focusRef={(el) => { resultRefs.current.set(r.idem_key, el); }} />}
            {pending && (
              <div className="w-actions w-decide-actions">
                <button type="button" className="w-btn w-btn-lg" disabled={offline || busy} ref={(el) => { triggers.current.set(`${r.idem_key}:delivered`, el); }}
                  onClick={() => ask(r, "delivered")}>Mark delivered</button>
                <button type="button" className="w-btn w-btn-lg" disabled={offline || busy} ref={(el) => { triggers.current.set(`${r.idem_key}:not_delivered`, el); }}
                  onClick={() => ask(r, "not_delivered")}>Not delivered — re-send once</button>
                {busy && <span className="w-muted" role="status">Submitting…</span>}
              </div>
            )}
          </div>
        );
      })}
      <Modal open={confirm !== null} onClose={() => { if (!inFlight.current) setConfirm(null); }} label="Confirm reconciliation"
        initialFocus={cancelRef} returnFocus={returnTo}>
        {confirm && (
          <ConfirmReconcile row={confirm.row} outcome={confirm.outcome} to={target(confirm.row, dag, packets)} extRef={ref} setExtRef={setRef}
            who={who} setWho={setWho} verifiedActor={verifiedActor} busy={busy} cancelRef={cancelRef}
            onCancel={() => setConfirm(null)} onConfirm={() => void submit()} />
        )}
      </Modal>
    </section>
  );
}

function ConfirmReconcile({ row, outcome, to, extRef, setExtRef, who, setWho, verifiedActor, busy, cancelRef, onCancel, onConfirm }: {
  row: ReconciliationItem; outcome: ReconcileOutcome; to: string | null; extRef: string; setExtRef: (s: string) => void; who: string;
  setWho: (s: string) => void; verifiedActor: string | null; busy: boolean; cancelRef: RefObject<HTMLButtonElement | null>;
  onCancel: () => void; onConfirm: () => void;
}) {
  const delivered = outcome === "delivered";
  const missingRef = delivered && !extRef.trim();
  return (
    <form method="dialog" className="w-dialog-body" onSubmit={(e) => { e.preventDefault(); onConfirm(); }}>
      <h2 className="w-dialog-title">{delivered ? "Mark delivered?" : "Not delivered — re-send once?"}</h2>
      <p className="w-muted">{heading(row, to)} · <span className="w-mono">{row.connector}/{row.action}</span></p>
      <p className="w-consequence"><strong>{delivered ? "Records delivered · no send" : `Sends once more · mock ${row.connector}`}</strong></p>
      {delivered && (
        <label className="w-field">
          <span className="w-label">Message ID from Sent items <span className="w-muted">(required)</span></span>
          <input className="w-input" value={extRef} onChange={(e) => setExtRef(e.target.value)} maxLength={500} required disabled={busy} />
        </label>
      )}
      {verifiedActor ? (
        <p className="w-field"><span className="w-label">Recorded as <span className="w-mono">{verifiedActor}</span> <span className="w-muted">(verified)</span></span></p>
      ) : (
        <label className="w-field">
          <span className="w-label">Recorded as <span className="w-muted">(label, unverified)</span></span>
          <input className="w-input" value={who} onChange={(e) => setWho(e.target.value)} disabled={busy} />
        </label>
      )}
      <div className="w-actions w-dialog-actions">
        <button ref={cancelRef} type="button" className="w-btn w-btn-lg" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="submit" className="w-btn w-btn-lg w-btn-primary" disabled={busy || missingRef}>
          {busy ? "Submitting…" : delivered ? "Mark delivered" : "Re-send once"}
        </button>
      </div>
    </form>
  );
}

/** How the ledger row was committed, from its SIDE_EFFECT_COMMITTED event: "act" (the connector sent it), "reconcile" (the
 *  provider already had it, nothing sent), "operator" (recorded by a person). Null when the event is not loaded. */
function commitVia(events: EventRow[], key: string): string | null {
  const e = events.filter((x) => x.event_type === "SIDE_EFFECT_COMMITTED" && x.payload.key === key).at(-1);
  return typeof e?.payload.via === "string" ? e.payload.via : null;
}

/** The persisted outcome: the job ledger row (refreshed after the POST) and its commit event, not the client's intent. */
function ResultNote({ d, entry, via, verifiedActor, focusRef }: {
  d: Done; entry: LedgerEntry | null; via: string | null; verifiedActor: string | null; focusRef: (el: HTMLDivElement | null) => void;
}) {
  const status = entry?.status ?? d.result?.row.status ?? null;
  const extRef = entry ? entry.external_ref : d.result?.row.external_ref ?? null;
  let head: string;
  let text: string;
  const ref = extRef ?? "no message ID";
  if (d.error || !d.result) {
    head = d.outcome === "delivered" ? "Not marked delivered" : "Re-send not recorded";
    text = d.error ?? "No answer from Amber";
  } else if (status === "COMMITTED" && d.outcome === "delivered") {
    head = "Delivered";
    text = `Ledger COMMITTED · ${ref} · no send`;
  } else if (status === "COMMITTED" && via === "act") {
    head = "Re-sent once";
    text = `Ledger COMMITTED · ${ref}`;
  } else if (status === "COMMITTED" && via === "reconcile") {
    head = "Not re-sent · provider already had it";
    text = `Ledger COMMITTED · ${ref} · no send`;
  } else if (status === "COMMITTED") {
    head = "Committed";
    text = `Ledger COMMITTED · ${ref}`;
  } else if (status === "PREPARED") {
    head = "Re-send pending";
    text = "Ledger PREPARED";
  } else if (status === "UNKNOWN_OUTCOME") {
    head = "Recorded · not applied yet";
    text = "Ledger UNKNOWN_OUTCOME";
  } else {
    head = "Recorded";
    text = `Ledger ${status ?? "not loaded"}`;
  }
  const failed = Boolean(d.error || !d.result);
  const by = d.result?.resolved_by;
  return (
    <div ref={focusRef} tabIndex={-1} className={`w-outcome w-outcome-${failed ? "failed" : "recorded"}`} role="status" aria-live="polite">
      <div className="w-outcome-text">
        <strong>{head}</strong>
        <span className="w-muted">{text}{by ? ` · by ${by}${by === verifiedActor ? " (verified)" : ""}` : ""}</span>
        {d.result && (
          <details className="w-details"><summary>Amber's response · {d.result.path} · {d.result.settled ? "settled" : "not settled yet"}</summary>
            <pre className="w-code">{JSON.stringify(d.result, null, 2)}</pre></details>
        )}
      </div>
    </div>
  );
}
