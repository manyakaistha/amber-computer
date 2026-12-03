// The job as a document (issue #56): title, goal, a next-action brief, a property list, then Needs your decision, Evidence, Activity and
// Workflow sections divided by hairlines. Presentational: every fetch lives in JobScreen, so #/dev/states can render
// the same component with static props.
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { DagPanel } from "../panels/Dag";
import { EffectPackets } from "../panels/JobExtras";
import { deliveryFact, type DeliveryFact, type RecommendOutput, type ScheduleOutput } from "../truth/delivery";
import type { Citation, Envelope, Job, Ticket } from "../types";
import type { JobData } from "../useJob";
import { ApiError } from "../api";
import { humanize, money, stepLabel } from "../ui";
import type { ApprovalPacket, AttachmentResult, EffectPacket } from "../workspaceTypes";
import { relativeTime } from "../shell/jobs";
import { outcomeKind, type Decision } from "./decide";
import {
  activity, clockTime, decisionState, isAwardTicket, phases, plainStatus, revisionInfo, sourceTitle, type Revision,
} from "./derive";
import { Icon } from "./icons";
import { Modal } from "./Modal";
import { isReconcileTicket, ReconcileSection, type ReconcileProps } from "./Reconcile";
import { consequence, effectParts, fullTitle, isEscalation, shortTitle, type Consequence } from "./ticketText";


export type DocData = Pick<JobData, "dag" | "tickets" | "ledger" | "citations" | "events" | "error" | "resourceErrors" | "lastUpdated" | "initialLoading">;

export interface Outcome { ticketId: string; title: string; decision: Decision; env: Envelope; escalation?: boolean }

export interface JobDocumentProps {
  job: Job;
  data: DocData;
  recommendation: RecommendOutput | null;
  schedule: ScheduleOutput | null;
  vendorNames: Record<string, string>;
  packets: { data: ApprovalPacket[] | null; error: string | null };
  offline: boolean;
  onRetry: () => void;
  onDecide: (t: Ticket, decision: Decision, resolvedBy: string) => Promise<Envelope>;
  onOpenCitation: (c: Citation) => void;
  selectedCitation: string | null;
  viewHref: (view: string) => string;
  /** Present only when amberd reports `attachments: "live"`; otherwise Evidence keeps the "Not connected yet" line. */
  addDocument?: (file: File) => Promise<AttachmentResult>;
  /** The `actor` from GET /api/me, present only when it reports `attribution: "verified"`: amberd stamps resolved_by with
   *  it, so the confirm dialog shows it read-only instead of the editable label and the result states the persisted resolved_by. */
  verifiedActor?: string | null;
  /** Present only when amberd reports `reconcile_action: "live"` (#54): this job's UNKNOWN_OUTCOME rows and the reconcile call.
   *  The engine's reconcile ticket is then answered only there, never through the generic Approve / Reject. */
  reconcile?: ReconcileProps;
  /** Fixture-only overrides. */
  initialOutcome?: Outcome | null;
  forceSubmitting?: boolean;
  now?: number;
}

export function JobDocument(p: JobDocumentProps) {
  const { job, data } = p;
  if (data.initialLoading) return <DocSkeleton job={job} />;
  if (data.error && !data.dag) return <CoreError job={job} error={data.error} onRetry={p.onRetry} />;
  return <Loaded {...p} />;
}

function Loaded(p: JobDocumentProps) {
  const { job, data, recommendation: rec } = p;
  const ds0 = decisionState(data.dag, data.tickets);
  const ds = p.reconcile ? { ...ds0, open: ds0.open.filter((t) => !isReconcileTicket(t)) } : ds0;
  const revision = revisionInfo(data.events, data.tickets, data.dag, rec);
  const recNode = data.dag?.nodes.find((n) => n.node_type === "decide.recommend");
  const replanning = Boolean(revision && !rec && recNode && ["READY", "RUNNING", "STALE"].includes(recNode.status));
  const status = plainStatus(job, ds, replanning, data.ledger);
  const failedParts = Object.keys(data.resourceErrors ?? {}).filter((k) => k !== "dag" && k !== "tickets");
  const procurement = job.job_type === "procure_package";
  const flow = useDecisionFlow(p);

  return (
    <article className="w-doc" aria-labelledby="w-doc-title">
      <h1 id="w-doc-title" className="w-title" tabIndex={-1}>{job.goal_text}</h1>
      <p className="w-goal">{goalLine(job, data.events)}</p>
      <p className="w-updated"><Freshness offline={p.offline} lastUpdated={data.lastUpdated ?? null} now={p.now} /></p>

      {failedParts.length > 0 && (
        <div className="w-note-retry">
          <p className="w-note" role="status">Some details could not be refreshed ({failedParts.map(resourceName).join(", ")}). Showing the last values received; decisions are unaffected.</p>
          <button type="button" className="w-btn w-btn-sm" onClick={p.onRetry}>Retry</button>
        </div>
      )}

      <NextAction p={p} flow={flow} open={ds.open} rechecking={replanning || ds.rechecking} />

      <dl className="w-props" aria-label="Job properties">
        <Prop label="Status"><span className={`w-tone-${status.tone}`}>{status.text}</span></Prop>
        {procurement && <>
          <Prop label="Recommended vendor" primary>{rec ? (rec.recommended_vendor
            ? <>{p.vendorNames[rec.recommended_vendor] ? `${p.vendorNames[rec.recommended_vendor]} · ` : ""}<span className="w-mono">{rec.recommended_vendor}</span></>
            : <span className="w-tone-bad">No eligible vendor</span>) : <span className="w-muted">{replanning ? "Being re-checked" : "Not computed yet"}</span>}</Prop>
          <Prop label="Delivery (P80 vs need)" primary><DeliveryValue fact={deliveryFact(rec, p.schedule)} /></Prop>
          <Prop label="Vendor quoted price" primary><Money v={rec?.recommended_price_usd} /></Prop>
          <Prop label="Leveled total" primary><Money v={rec?.recommended_total_usd} />{rec?.recommended_total_usd != null && <span className="w-sub"> · comparison basis, not the PO amount</span>}</Prop>
          <Prop label="Owner adders"><Money v={rec?.owner_adders_usd} /></Prop>
        </>}
        {job.job_type === "chase_late_submittals" && (
          <Prop label="Follow-ups sent" primary><span className="w-num">{data.ledger.filter((e) => e.status === "COMMITTED" && e.action === "send_email").length}</span></Prop>
        )}
      </dl>

      {revision && (
        <p className="w-change" role="status">
          <strong>{revision.label}</strong> → {revision.changed
            ? <>recommendation changed: <span className="w-mono">{revision.oldVendor}</span> → <span className="w-mono">{revision.newVendor}</span></>
            : replanning || ds.rechecking ? "Amber is re-checking the recommendation." : "recommendation re-checked."}
        </p>
      )}

      {p.reconcile && <ReconcileSection rec={p.reconcile} ledger={data.ledger} events={data.events} tickets={data.tickets} dag={data.dag} packets={p.packets.data} verifiedActor={p.verifiedActor ?? null}
        offline={p.offline} now={p.now} />}
      <DecisionSection {...p} ds={ds} flow={flow} />
      <EvidenceSection {...p} />
      <ActivitySection {...p} revision={revision} />
      <WorkflowSection {...p} />
      {flow.modal}
    </article>
  );
}

// ---- properties -----------------------------------------------------------------------------------------------

function Prop({ label, children, primary }: { label: string; children: ReactNode; primary?: boolean }) {
  return <div className={`w-prop${primary ? " w-prop-primary" : ""}`}><dt>{label}</dt><dd>{children}</dd></div>;
}

const Money = ({ v }: { v: number | null | undefined }) => v == null ? <span className="w-muted">Not available</span> : <span className="w-num">{money(v)}</span>;

function daysBetween(a: string, b: string) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }

export function DeliveryValue({ fact }: { fact: DeliveryFact }) {
  const detail = [fact.basis, fact.note].filter(Boolean).join(" · ");
  return (
    <span className="w-delivery" data-state={fact.state}>
      {fact.state === "on_time" && <><span className="w-num">P80 {fact.p80} · need {fact.need}</span> <span className="w-tone-ok">On time, {daysBetween(fact.p80!, fact.need!)} days early</span></>}
      {fact.state === "late" && <><span className="w-num">P80 {fact.p80} · need {fact.need}</span> <span className="w-tone-bad">Late by {daysBetween(fact.need!, fact.p80!)} days</span></>}
      {fact.state === "pending" && <span className="w-muted">Pending: no recommendation computed yet</span>}
      {fact.state === "unavailable" && <span className="w-tone-attention">Unavailable: no P80 forecast recorded</span>}
      {fact.state === "check_passed_no_date" && <span>Passed the award schedule check <span className="w-muted">· P80 date not recorded</span></span>}
      {detail && <span className="w-sub w-block">{detail}</span>}
      {fact.orderBy && <span className="w-sub w-block">If awarded at order-by {fact.orderBy.award_date}: P80 {fact.orderBy.p80}, {fact.orderBy.late ? "late" : "on time"}</span>}
    </span>
  );
}

function Freshness({ offline, lastUpdated, now }: { offline: boolean; lastUpdated: string | null; now?: number }) {
  const t = clockTime(lastUpdated);
  if (offline) return <span className="w-tone-attention">Reconnecting · showing data from {t ?? "the last load"}</span>;
  if (!lastUpdated) return <span>Not refreshed yet</span>;
  return <span>Updated <time dateTime={lastUpdated} className="w-num">{t}</time> · {relativeTime(lastUpdated, now)}</span>;
}

function goalLine(job: Job, events: DocData["events"]): string {
  const spec = events.find((e) => e.event_type === "JOB_CREATED")?.payload.goal_spec as Record<string, unknown> | undefined;
  const bits = [job.job_type === "procure_package" ? "Procurement" : job.job_type === "chase_late_submittals" ? "Submittal follow-up" : humanize(job.job_type ?? "job")];
  if (typeof spec?.objective === "string") bits.push(spec.objective);
  if (typeof spec?.package_id === "string") bits.push(`package ${spec.package_id}`);
  if (typeof spec?.spec_section === "string") bits.push(`spec ${spec.spec_section}`);
  if (typeof spec?.budget_cap_usd === "number") bits.push(`budget cap ${money(spec.budget_cap_usd)}`);
  return bits.join(" · ");
}

const resourceName = (k: string) => ({ ledger: "external actions", citations: "evidence", events: "activity", telemetry: "costs" } as Record<string, string>)[k] ?? k;

// ---- states ---------------------------------------------------------------------------------------------------

function DocSkeleton({ job }: { job: Job }) {
  return (
    <article className="w-doc" aria-busy="true" aria-labelledby="w-doc-title">
      <h1 id="w-doc-title" className="w-title" tabIndex={-1}>{job.goal_text}</h1>
      <p className="w-goal w-muted">Loading job details…</p>
      <dl className="w-props" aria-hidden="true">
        {["Status", "Recommended vendor", "Delivery (P80 vs need)", "Vendor quoted price", "Leveled total", "Owner adders"].map((l, i) => (
          <div key={l} className="w-prop"><dt>{l}</dt><dd><span className="w-skel" style={{ width: `${[38, 52, 64, 28, 30, 22][i]}%` }} /></dd></div>
        ))}
      </dl>
      {["Needs your decision", "Evidence", "Activity"].map((s) => (
        <section key={s} className="w-section" aria-hidden="true"><h2 className="w-h2">{s}</h2>
          <span className="w-skel" style={{ width: "72%" }} /><span className="w-skel" style={{ width: "56%" }} /></section>
      ))}
      <span className="w-sr" role="status">Loading</span>
    </article>
  );
}

function CoreError({ job, error, onRetry }: { job: Job; error: string; onRetry: () => void }) {
  return (
    <article className="w-doc" aria-labelledby="w-doc-title">
      <h1 id="w-doc-title" className="w-title" tabIndex={-1}>{job.goal_text}</h1>
      <div className="w-error" role="alert">
        <h2 className="w-h2">This job could not be loaded</h2>
        <p>Amber did not return the job's steps or decisions, so nothing here is shown as current. No decision can be made until it loads.</p>
        <div className="w-actions"><button type="button" className="w-btn" onClick={onRetry}>Retry</button></div>
        <details className="w-details"><summary>Error details</summary><code className="w-code">{error}</code></details>
      </div>
    </article>
  );
}

// ---- decision flow (one dialog for the brief, the detail section and the demo replay) -----------------------

type Pending = { ticket: Ticket; decision: Decision; replayed: boolean };
type Flow = ReturnType<typeof useDecisionFlow>;

function useDecisionFlow(p: JobDocumentProps) {
  const [outcome, setOutcome] = useState<Outcome | null>(p.initialOutcome ?? null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [confirm, setConfirm] = useState<Pending | null>(null);
  const [who, setWho] = useState("mission-control");
  const triggers = useRef(new Map<string, HTMLButtonElement | null>());
  const returnTo = useRef<HTMLElement | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const busy = submitting || Boolean(p.forceSubmitting);
  const packetFor = (t: Ticket) => p.packets.data?.find((x) => x.hitl_id === t.hitl_id);
  const consequenceFor = (t: Ticket) => consequence(t, packetFor(t), p.packets.data ? "loaded" : p.packets.error ? "error" : "loading");
  const bind = (t: Ticket, decision: Decision) => (el: HTMLButtonElement | null) => { triggers.current.set(`${t.hitl_id}:${decision}`, el); };

  const ask = (t: Ticket, decision: Decision, replayed = false) => {
    returnTo.current = triggers.current.get(`${t.hitl_id}:${decision}`) ?? null;
    setConfirm({ ticket: t, decision, replayed }); // the ticket (and its nonce) is captured now, not re-looked-up at Confirm
  };

  const submit = async () => {
    if (!confirm || inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    const { ticket, decision } = confirm;
    try {
      // With identity the body value is overwritten by amberd (IdentityAuth._stamp); send the API default, not a typed label.
      const env = await p.onDecide(ticket, decision, p.verifiedActor ? "mission-control" : who.trim() || "mission-control");
      setOutcome({ ticketId: ticket.hitl_id, title: shortTitle(ticket).text, decision, env, escalation: isEscalation(ticket) });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
      returnTo.current = null;
      setConfirm(null);
      // The dialog's async "close" event restores focus to its opener; move focus to the authoritative result after it,
      // and bring the result into view (a refusal or success must never land off-screen).
      window.setTimeout(() => {
        const r = resultRef.current;
        if (!r) return;
        r.focus({ preventScroll: true });
        r.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }, 80);
    }
  };

  const modal = (
    <Modal open={confirm !== null} onClose={() => { if (!inFlight.current) setConfirm(null); }} label="Confirm decision"
      initialFocus={cancelRef} returnFocus={returnTo}>
      {confirm && (
        <ConfirmBody pending={confirm} packet={packetFor(confirm.ticket)} award={isAwardTicket(p.data.dag, confirm.ticket)}
          c={consequenceFor(confirm.ticket)} vendorNames={p.vendorNames} who={who} setWho={setWho} verifiedActor={p.verifiedActor ?? null} busy={busy} cancelRef={cancelRef}
          onCancel={() => setConfirm(null)} onConfirm={() => void submit()} />
      )}
    </Modal>
  );
  return { outcome, setOutcome, busy, ask, bind, triggers, resultRef, packetFor, consequenceFor, modal };
}

// ---- Next action brief (above the property list) ------------------------------------------------------------

function NextAction({ p, flow, open, rechecking }: { p: JobDocumentProps; flow: Flow; open: Ticket[]; rechecking: boolean }) {
  if (!flow.outcome && open.length === 0 && !rechecking) return null;
  const onlyEscalations = open.length > 0 && open.every(isEscalation);
  return (
    <section className="w-next" aria-labelledby="w-next-heading">
      <h2 id="w-next-heading" className={open.length ? "w-next-heading" : "w-sr"} tabIndex={-1}>
        {open.length ? <>Next action{open.length > 1 && <span className="w-count"> · {open.length} waiting</span>}</> : "Latest"}
      </h2>
      {flow.outcome && <OutcomeNote o={flow.outcome} focusRef={flow.resultRef} onDismiss={() => flow.setOutcome(null)}
        verifiedActor={p.verifiedActor ?? null}
        recordedBy={p.verifiedActor ? p.data.tickets.find((t) => t.hitl_id === flow.outcome?.ticketId && t.status !== "OPEN")?.resolved_by ?? null : null} />}
      {rechecking && (
        <p className="w-callout" role="status">
          {onlyEscalations
            ? `New evidence replaced the award request and Amber is re-checking the recommendation. ${open.length > 1 ? "These checks" : "This check"} must be answered before Amber can finish re-checking.`
            : open.length
              ? "New evidence replaced the award request. Amber is re-checking the recommendation."
              : "New evidence replaced the award request. Amber is re-checking the recommendation; a new request will appear here when it is ready."}
        </p>
      )}
      {open.length > 0 && p.offline && <p className="w-note" role="status">Reconnecting. Decisions are paused until Amber is reachable again.</p>}
      {open.map((t) => <NextCard key={t.hitl_id} t={t} p={p} flow={flow} />)}
    </section>
  );
}

function NextCard({ t, p, flow }: { t: Ticket; p: JobDocumentProps; flow: Flow }) {
  const st = shortTitle(t);
  const c = flow.consequenceFor(t);
  const effects = flow.packetFor(t)?.effects ?? [];
  const parts = effects.slice(0, 2).map((e) => effectParts(e, p.vendorNames));
  const disabled = p.offline || flow.busy;
  const toDetail = () => {
    const el = document.getElementById(`w-tk-${t.hitl_id}`);
    el?.scrollIntoView({ block: "start" });
    el?.focus({ preventScroll: true });
  };
  return (
    <div className="w-next-card" data-kind={c.escalation ? "escalation" : "request"} aria-labelledby={`w-next-${t.hitl_id}`}>
      <h3 id={`w-next-${t.hitl_id}`} className="w-next-title">{st.text}</h3>
      {st.clipped && <details className="w-details w-next-full"><summary>Show full title</summary><p>{st.full}</p></details>}
      <p className="w-next-ask">{c.ask}</p>
      {flow.packetFor(t) && effects.length === 0 && (
        <ul className="w-next-effects" aria-label="Exact effect if approved">
          <li><span className="w-strong">No external action</span><span className="w-muted">nothing is sent outside Amber</span></li>
        </ul>
      )}
      {parts.length > 0 && (
        <ul className="w-next-effects" aria-label="Exact effect if approved">
          {parts.map((x, i) => (
            <li key={i}>
              <span className="w-strong">{x.action}</span>
              {x.vendor && <span>{x.vendorName ? `${x.vendorName} · ` : ""}<span className="w-mono">{x.vendor}</span></span>}
              {x.to && !x.vendor && <span>{x.to}</span>}
              {x.amount && <span className="w-num w-strong">{x.amount}</span>}
              {x.mode && <span className="w-muted">{x.mode}</span>}
            </li>
          ))}
          {effects.length > parts.length && <li className="w-muted">and {effects.length - parts.length} more, listed below</li>}
        </ul>
      )}
      <dl className="w-next-conseq">
        <div><dt>{c.approveLabel}</dt><dd>{c.approveText}</dd></div>
        <div><dt>{c.rejectLabel}</dt><dd>{c.rejectText}</dd></div>
      </dl>
      <div className="w-actions w-decide-actions">
        <button type="button" className="w-btn w-btn-primary w-btn-lg" disabled={disabled} ref={flow.bind(t, "approve")} onClick={() => flow.ask(t, "approve")}>
          {flow.busy ? "Submitting…" : c.approveLabel}
        </button>
        <button type="button" className="w-btn w-btn-lg" disabled={disabled} ref={flow.bind(t, "reject")} onClick={() => flow.ask(t, "reject")}>{c.rejectLabel}</button>
        {flow.busy && <span className="w-muted" role="status">Submitting decision…</span>}
        <span className="w-grow" />
        <button type="button" className="w-btn w-btn-quiet w-btn-sm w-next-more" onClick={toDetail}>Full request and evidence</button>
      </div>
    </div>
  );
}

// ---- Needs your decision (detail; the buttons live in the brief) ----------------------------------------------

function DecisionSection(p: JobDocumentProps & { ds: ReturnType<typeof decisionState>; flow: Flow }) {
  const { ds, flow } = p;
  const open = ds.open;
  const toButtons = (t: Ticket) => {
    const b = flow.triggers.current.get(`${t.hitl_id}:approve`);
    b?.scrollIntoView({ block: "center" });
    b?.focus({ preventScroll: true });
  };
  return (
    <section className="w-section" aria-labelledby="w-sec-decision">
      <header className="w-section-head">
        <h2 id="w-sec-decision" className="w-h2" tabIndex={-1}>Needs your decision</h2>
        {open.length > 0 && <span className="w-count">{open.length}</span>}
        <span className="w-grow" />
        <a className="w-link" href={p.viewHref("decisions")}>All decisions and instructions</a>
      </header>

      {p.packets.error && !p.packets.data && open.length > 0 && (
        <p className="w-note" role="status">Exact-effect details are unavailable right now. Decisions still work, and the confirmation restates what is known.</p>
      )}

      {open.length === 0 && <p className="w-empty">{ds.rechecking ? "Nothing to decide while Amber re-checks; see the note above." : "No decision is waiting for you."}</p>}

      {open.map((t) => {
        const packet = flow.packetFor(t);
        const c = flow.consequenceFor(t);
        return (
          <div key={t.hitl_id} id={`w-tk-${t.hitl_id}`} tabIndex={-1} className="w-decision" aria-label={`Details: ${shortTitle(t).text}`}>
            {open.length > 1 && <h3 className="w-h3">{shortTitle(t).text}</h3>}
            {c.escalation
              ? <p className="w-question w-muted">Raised as {humanize(t.trigger_type).toLowerCase()} · severity {t.severity.toLowerCase()}</p>
              : <><div className="w-label">Request</div><p className="w-question">{t.question}</p></>}
            <div className="w-effects">
              <div className="w-label">If you {c.escalation ? "acknowledge" : "approve"}</div>
              {packet ? <>
                {packet.effects.length > 0 && <dl className="w-confirm-effects w-effect-summary">{packet.effects.map((e, i) => <EffectSummary key={e.request_hash ?? i} e={e} vendorNames={p.vendorNames} />)}</dl>}
                {packet.effects.length > 0
                  ? <details className="w-details w-effect-exact"><summary>Exact effect record: terms and request hash</summary><EffectPackets packet={packet} /></details>
                  : <EffectPackets packet={packet} />}
              </> : <p className="w-muted">{p.packets.data ? "No effect details were recorded for this request." : "Loading exact effect…"}</p>}
            </div>
            <button type="button" className="w-btn w-btn-sm" onClick={() => toButtons(t)}>Go to {c.approveLabel} / {c.rejectLabel}</button>
          </div>
        );
      })}

      {ds.replaced.length > 0 && (
        <div className="w-sublist">
          <div className="w-label">Replaced by newer evidence</div>
          <ul className="w-rows">
            {ds.replaced.map((t) => (
              <li key={t.hitl_id} className="w-row-static">
                <span className="w-tag">Replaced</span>
                <span className="w-row-main" title={fullTitle(t)}>{shortTitle(t, 72).text}</span>
                <span className="w-muted w-num">{relativeTime(t.created_at, p.now)}</span>
              </li>
            ))}
          </ul>
          <details className="w-details w-demo">
            <summary>Demo controls</summary>
            <p className="w-muted">Sends a replaced request's old approval to show that Amber refuses it. Nothing is approved if the refusal works.</p>
            <div className="w-actions">
              {ds.replaced.filter((t) => t.actionable || t.superseded).map((t) => (
                <button key={t.hitl_id} type="button" className="w-btn" disabled={p.offline || flow.busy}
                  ref={flow.bind(t, "approve")} onClick={() => flow.ask(t, "approve", true)}>
                  Test previous approval{ds.replaced.length > 1 ? ` · ${shortTitle(t, 48).text}` : ""}
                </button>
              ))}
            </div>
          </details>
        </div>
      )}

      {ds.resolved.length > 0 && (
        <details className="w-details">
          <summary>Earlier decisions ({ds.resolved.length})</summary>
          <ul className="w-rows">
            {ds.resolved.map((t) => (
              <li key={t.hitl_id} className="w-row-static">
                <span className="w-tag">{humanize(t.status)}</span>
                <span className="w-row-main" title={fullTitle(t)}>{shortTitle(t, 72).text}</span>
                <span className="w-muted">{t.resolved_by ?? ""}{t.resolved_at ? ` · ${relativeTime(t.resolved_at, p.now)}` : ""}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function ConfirmBody({ pending, packet, award, c, vendorNames, who, setWho, verifiedActor, busy, cancelRef, onCancel, onConfirm }: {
  pending: Pending; packet: ApprovalPacket | undefined; award: boolean; c: Consequence; vendorNames: Record<string, string>; who: string;
  setWho: (s: string) => void; verifiedActor: string | null; busy: boolean; cancelRef: RefObject<HTMLButtonElement | null>; onCancel: () => void; onConfirm: () => void;
}) {
  const { ticket, decision, replayed } = pending;
  const effects = packet?.effects ?? [];
  const approve = decision === "approve";
  const title = replayed ? "Send the replaced approval?"
    : c.escalation ? (approve ? "Acknowledge and continue?" : "Stop here?")
      : `${approve ? "Approve" : "Reject"} ${award ? "this award" : "this request"}?`;
  const confirmLabel = replayed ? "Send old approval" : c.escalation ? (approve ? "Acknowledge and continue" : "Stop")
    : `Confirm ${approve ? "approval" : "rejection"}`;
  return (
    <form method="dialog" className="w-dialog-body" onSubmit={(e) => { e.preventDefault(); onConfirm(); }}>
      <h2 className="w-dialog-title">{title}</h2>
      <p className="w-muted" title={fullTitle(ticket)}>{shortTitle(ticket, 120).text}</p>
      {replayed && <p className="w-callout">This request was replaced by newer evidence. Amber should refuse this approval; the result is shown exactly as Amber returns it.</p>}
      {approve && effects.length > 0 && (
        <dl className="w-confirm-effects">
          {effects.map((e, i) => <EffectSummary key={e.request_hash ?? i} e={e} vendorNames={vendorNames} />)}
        </dl>
      )}
      <p className="w-consequence">{approve ? c.approveText : c.rejectText}</p>
      {verifiedActor ? (
        <p className="w-field"><span className="w-label">Recorded as <span className="w-mono">{verifiedActor}</span> <span className="w-muted">(verified by Amber)</span></span></p>
      ) : (
        <label className="w-field">
          <span className="w-label">Recorded as <span className="w-muted">(a label, not a verified identity)</span></span>
          <input className="w-input" value={who} onChange={(e) => setWho(e.target.value)} disabled={busy} />
        </label>
      )}
      <div className="w-actions w-dialog-actions">
        <button ref={cancelRef} type="button" className="w-btn w-btn-lg" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="submit" className={`w-btn w-btn-lg ${approve ? "w-btn-primary" : "w-btn-danger"}`} disabled={busy}>
          {busy ? "Submitting…" : confirmLabel}
        </button>
      </div>
    </form>
  );
}

function leadRaw(e: EffectPacket): string | null {
  const terms = (e.terms ?? (e.args as Record<string, unknown> | undefined)?.terms) as { lead_time?: { raw?: unknown } } | undefined;
  return typeof terms?.lead_time?.raw === "string" ? terms.lead_time.raw : null;
}

function EffectSummary({ e, vendorNames }: { e: EffectPacket; vendorNames: Record<string, string> }) {
  const args = (e.args ?? {}) as Record<string, unknown>;
  const vendor = e.vendor_id ?? (typeof args.vendor_id === "string" ? args.vendor_id : undefined);
  const to = e.to_addrs ?? (Array.isArray(args.to_addrs) ? (args.to_addrs as string[]) : undefined);
  const amount = typeof e.amount_usd === "number" ? e.amount_usd : typeof args.amount_usd === "number" ? (args.amount_usd as number) : undefined;
  const action = e.action === "create_po_draft" ? "Create a purchase order draft" : e.action === "send_email" ? "Send an email" : humanize(e.action ?? "action");
  return (
    <>
      <dt>Action</dt><dd>{action} <span className="w-muted">· {e.connector}/{e.action}{e.mode === "DRAFT" ? " · draft only" : e.mode ? ` · ${e.mode.toLowerCase()}` : ""}</span></dd>
      {vendor && <><dt>Vendor</dt><dd>{vendorNames[vendor] ? `${vendorNames[vendor]} · ` : ""}<span className="w-mono">{vendor}</span></dd></>}
      {amount !== undefined && <><dt>Amount</dt><dd className="w-num w-strong">{money(amount)}</dd></>}
      {typeof e.leveled_total_usd === "number" && e.leveled_total_usd !== amount && <><dt>Leveled total</dt><dd className="w-num">{money(e.leveled_total_usd)}</dd></>}
      {leadRaw(e) && <><dt>Delivery terms</dt><dd>{leadRaw(e)}</dd></>}
      {to && to.length > 0 && <><dt>Recipient</dt><dd>{to.join(", ")}</dd></>}
      {e.subject !== undefined && <><dt>Subject</dt><dd>{e.subject}</dd></>}
    </>
  );
}

const OutcomeNote = ({ o, focusRef, onDismiss, verifiedActor = null, recordedBy = null }: {
  o: Outcome; focusRef: RefObject<HTMLDivElement | null>; onDismiss: () => void;
  /** Actor from GET /api/me when it reported `attribution: "verified"`. */
  verifiedActor?: string | null;
  /** Persisted resolved_by read from the refreshed ticket (identity mode only); never the value the client sent. */
  recordedBy?: string | null;
}) => {
  const kind = outcomeKind(o.env);
  const verb = o.escalation ? (o.decision === "approve" ? "Acknowledgement" : "Stop") : o.decision === "approve" ? "Approval" : "Rejection";
  return (
    <div ref={focusRef} tabIndex={-1} className={`w-outcome w-outcome-${kind}`} role="status" aria-live="polite">
      <div className="w-outcome-text">
        <strong>{kind === "stale_refused" ? `Previous approval refused — it was for a replaced request (${o.title}).`
          : kind === "recorded" ? `${verb} recorded` : `${verb} could not be recorded`}</strong>
        <span className="w-muted">
          {kind === "stale_refused" ? "Nothing was approved or sent."
            : kind === "recorded" ? `${o.title} · Amber returned ${o.env.status}.${recordedBy ? ` Recorded as ${recordedBy}${recordedBy === verifiedActor ? " (verified)" : ""}.` : ""}` : `${o.env.error?.code ?? "ERROR"}: ${o.env.error?.message ?? "no message"}`}
        </span>
        <details className="w-details"><summary>Amber's response{kind === "stale_refused" ? "" : o.env.error?.code ? ` · ${o.env.error.code}` : ` · ${o.env.status}`}</summary>
          <pre className="w-code">{JSON.stringify(o.env, null, 2)}</pre></details>
      </div>
      <button type="button" className="w-btn w-btn-quiet" onClick={onDismiss}>Dismiss</button>
    </div>
  );
};


// ---- Evidence -------------------------------------------------------------------------------------------------

export function citationSource(c: Citation): string {
  const label = c.source_label ?? c.artifact?.logical_name;
  if (label?.startsWith("output of ")) return label === "output of level_bids" ? "Bid comparison" : sourceTitle(label.slice(10));
  if (label?.includes(" rev ")) { const [name, rev] = label.split(" rev "); return `${humanize(name)} Rev ${rev}`; }
  return label ? humanize(label) : "Source document";
}
export const citationWhere = (c: Citation) =>
  c.page ? `p. ${c.page}` : c.sheet_cell ? c.sheet_cell : c.anchor_type === "EMAIL_SPAN" ? "Email" : c.anchor_type === "XLSX_CELL" ? "Sheet" : humanize(c.anchor_type);
const supports = (c: Citation) => (c.node_ids ?? []).map(stepLabel).join(", ");

function EvidenceSection(p: JobDocumentProps) {
  const { data } = p;
  const cited = useMemo(() => {
    const ids = new Set<string>([...(p.recommendation as { award_citation_ids?: string[] } | null)?.award_citation_ids ?? [],
      ...data.tickets.filter((t) => t.status === "OPEN").flatMap((t) => t.citation_ids)]);
    return data.citations.filter((c) => ids.has(c.citation_id));
  }, [data.citations, data.tickets, p.recommendation]);
  const [tab, setTab] = useState<"cited" | "all">("cited");
  const [limit, setLimit] = useState(12);
  const effectiveTab = cited.length ? tab : "all";
  const list = effectiveTab === "cited" ? cited : data.citations;
  const shown = list.slice(0, effectiveTab === "all" ? limit : list.length);

  return (
    <section className="w-section" aria-labelledby="w-sec-evidence">
      <header className="w-section-head">
        <h2 id="w-sec-evidence" className="w-h2">Evidence</h2>
        <span className="w-count">{data.citations.length}</span>
        <span className="w-grow" />
        <a className="w-link" href={p.viewHref("search")}>Search evidence</a>
      </header>
      {data.citations.length === 0 ? <p className="w-empty">No citations yet. They appear as Amber reads documents.</p> : <>
        {cited.length > 0 && (
          <div className="w-seg" role="group" aria-label="Evidence filter">
            <button type="button" aria-pressed={effectiveTab === "cited"} onClick={() => setTab("cited")}>Supports the decision <span className="w-num">{cited.length}</span></button>
            <button type="button" aria-pressed={effectiveTab === "all"} onClick={() => setTab("all")}>All citations <span className="w-num">{data.citations.length}</span></button>
          </div>
        )}
        <ul className="w-rows w-cites" aria-label={effectiveTab === "cited" ? "Citations supporting the decision" : "All citations"}>
          {shown.map((c) => (
            <li key={c.citation_id}>
              <button type="button" className="w-row w-cite" aria-current={p.selectedCitation === c.citation_id ? "true" : undefined}
                data-citation={c.citation_id} onClick={() => p.onOpenCitation(c)}>
                <span className="w-cite-source">{citationSource(c)}</span>
                <span className="w-cite-where w-num">{citationWhere(c)}</span>
                <span className="w-cite-quote">“{c.quoted_text}”</span>
                <span className="w-cite-supports">{supports(c) ? `Supports ${supports(c)}` : ""}{c.verified ? "" : <span className="w-tone-attention"> · Unverified</span>}</span>
              </button>
            </li>
          ))}
        </ul>
        {effectiveTab === "all" && list.length > shown.length && (
          <button type="button" className="w-btn w-btn-quiet w-more" onClick={() => setLimit(list.length)}>Show all {list.length} citations</button>
        )}
      </>}
      {p.addDocument
        ? <AddDocument add={p.addDocument} />
        : <p className="w-unavailable">Adding documents from here: <span title="Waiting on backend endpoint; tracked in #54">Not connected yet</span></p>}
    </section>
  );
}

// Same allowlist and per-file cap as POST /api/jobs/{id}/attachments. Only the size is checked here: type and emptiness
// are left to amberd (magic bytes), so its 415 / 422 reach the user unchanged.
const ATTACH_ACCEPT = ".pdf,.xlsx,.eml,.txt,.png,.jpg,.jpeg";
const ATTACH_MAX_BYTES = 8_000_000;

type Upload =
  | { state: "idle" }
  | { state: "busy"; name: string }
  | { state: "done"; r: AttachmentResult }
  | { state: "failed"; name: string; message: string };

const sizeText = (n: number) => n < 1000 ? `${n} bytes` : n < 1_000_000 ? `${(n / 1000).toFixed(1)} kB` : `${(n / 1_000_000).toFixed(2)} MB`;

function uploadError(e: unknown, name: string): string {
  if (!(e instanceof ApiError)) return `Could not reach Amber to upload ${name}. Nothing was added.`;
  switch (e.status) {
    case 413: return `${name} is too large (limit 8 MB). Nothing was added.`;
    case 415: return `${name} is not an accepted type (PDF, XLSX, EML, TXT, PNG or JPG). Nothing was added.`;
    case 422: return `${name} is empty or could not be read. Nothing was added.`;
    case 403: return "Your role cannot add documents to this job. Nothing was added.";
    case 404: return "This job was not found. Nothing was added.";
    default: return `Upload of ${name} failed (${e.status} ${e.code}). Nothing was added.`;
  }
}

function AddDocument({ add }: { add: (file: File) => Promise<AttachmentResult> }) {
  const input = useRef<HTMLInputElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const [up, setUp] = useState<Upload>({ state: "idle" });
  const busy = up.state === "busy";
  useEffect(() => { if (up.state === "done" || up.state === "failed") result.current?.focus(); }, [up]);

  const onPick = async (file: File | undefined) => {
    if (input.current) input.current.value = ""; // re-picking the same file must fire change again
    if (!file || busy) return;
    if (file.size > ATTACH_MAX_BYTES) {
      setUp({ state: "failed", name: file.name, message: `${file.name} is too large (${sizeText(file.size)}; limit 8 MB). Nothing was added.` });
      return;
    }
    setUp({ state: "busy", name: file.name });
    try {
      setUp({ state: "done", r: await add(file) });
    } catch (e) {
      setUp({ state: "failed", name: file.name, message: uploadError(e, file.name) });
    }
  };

  return (
    <div className="w-sublist">
      <div className="w-actions">
        <button type="button" className="w-btn w-btn-sm" disabled={busy} aria-busy={busy} onClick={() => input.current?.click()}>
          {busy ? "Uploading…" : "Add document"}
        </button>
        <span className="w-sub">{busy ? `Uploading ${up.name}` : "PDF, XLSX, EML, TXT, PNG or JPG · up to 8 MB"}</span>
        <input ref={input} type="file" accept={ATTACH_ACCEPT} hidden onChange={(e) => void onPick(e.target.files?.[0])} />
      </div>
      {(up.state === "done" || up.state === "failed") && (
        <div ref={result} tabIndex={-1} className={`w-outcome w-outcome-${up.state === "done" ? "recorded" : "failed"} w-details`} role="status" aria-live="polite">
          <div className="w-outcome-text">
            {up.state === "done" ? <>
              <strong>{up.r.duplicate ? "Duplicate — already attached, nothing changed" : "Document added"}</strong>
              <span className="w-muted">{up.r.filename} · {up.r.kind} · {sizeText(up.r.bytes)} · sha256 <span className="w-mono">{up.r.sha256.slice(0, 12)}</span></span>
            </> : <>
              <strong>Not added</strong>
              <span className="w-muted">{up.message}</span>
            </>}
          </div>
          <button type="button" className="w-btn w-btn-quiet" onClick={() => setUp({ state: "idle" })}>Dismiss</button>
        </div>
      )}
    </div>
  );
}

// ---- Activity -------------------------------------------------------------------------------------------------

function ActivitySection(p: JobDocumentProps & { revision: Revision | null }) {
  const { data } = p;
  const [all, setAll] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const lines = activity(data.events, data.tickets, p.revision, all);
  const LIMIT = 10;
  const shown = expanded ? lines : lines.slice(-LIMIT);
  return (
    <section className="w-section" aria-labelledby="w-sec-activity">
      <header className="w-section-head">
        <h2 id="w-sec-activity" className="w-h2">Activity</h2>
        <span className="w-grow" />
        <button type="button" className="w-btn w-btn-quiet w-btn-sm" aria-pressed={all} onClick={() => { setAll(!all); setExpanded(false); }}>
          {all ? "Show key events" : `Show every event (${data.events.length})`}
        </button>
      </header>
      {lines.length === 0 ? <p className="w-empty">No activity yet.</p> : <>
        {lines.length > shown.length && (
          <button type="button" className="w-btn w-btn-quiet w-btn-sm w-more" onClick={() => setExpanded(true)}>Show {lines.length - shown.length} earlier</button>
        )}
        <ol className="w-activity">
          {shown.map((l) => (
            <li key={l.seq} data-event-type={l.type} title={`${l.type} · seq ${l.seq} · ${new Date(l.at).toLocaleString()}`} className={l.emphasis ? "is-emphasis" : undefined}>
              <span className="w-act-dot" aria-hidden="true" />
              <span className="w-act-text">{l.text}</span>
              <span className="w-act-actor">{l.actor}</span>
              <time className="w-act-time w-num" dateTime={l.at}>{relativeTime(l.at, p.now)}</time>
            </li>
          ))}
        </ol>
      </>}
      <a className="w-link" href={p.viewHref("timeline")}>Open the full timeline</a>
    </section>
  );
}

// ---- Workflow -------------------------------------------------------------------------------------------------

function WorkflowSection(p: JobDocumentProps) {
  const list = phases(p.data.dag);
  const [graph, setGraph] = useState(false);
  return (
    <section className="w-section" aria-labelledby="w-sec-workflow">
      <header className="w-section-head"><h2 id="w-sec-workflow" className="w-h2">Workflow</h2></header>
      <ol className="w-phases">
        {list.map((ph) => (
          <li key={ph.name} data-state={ph.state}>
            <span className="w-phase-mark" aria-hidden="true">{ph.state === "done" ? <Icon name="check" size={12} /> : null}</span>
            <span className="w-phase-name">{ph.name}</span>
            <span className="w-phase-state">{ph.state === "done" ? "Done" : ph.state === "current" ? "Current" : "Waiting"}</span>
            <span className="w-phase-count w-num">{ph.done}/{ph.total}</span>
            {ph.note && <span className="w-phase-note">{ph.note}</span>}
          </li>
        ))}
      </ol>
      <details className="w-details" onToggle={(e) => setGraph((e.target as HTMLDetailsElement).open)}>
        <summary>Show the workflow graph</summary>
        {graph && p.data.dag && (
          <div className="legacy w-legacy-graph">
            <DagPanel jobId={p.job.job_id} dag={p.data.dag} onOpenCitation={p.onOpenCitation} />
          </div>
        )}
      </details>
    </section>
  );
}
