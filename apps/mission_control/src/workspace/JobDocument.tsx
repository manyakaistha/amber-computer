// The job as a document (issue #56): title, goal, a property list, then Needs your decision, Evidence, Activity and
// Workflow sections divided by hairlines. Presentational: every fetch lives in JobScreen, so #/dev/states can render
// the same component with static props.
import { useMemo, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { DagPanel } from "../panels/Dag";
import { EffectPackets } from "../panels/JobExtras";
import { deliveryFact, type DeliveryFact, type RecommendOutput, type ScheduleOutput } from "../truth/delivery";
import type { Citation, Envelope, Job, Ticket } from "../types";
import type { JobData } from "../useJob";
import { humanize, money, stepLabel } from "../ui";
import type { ApprovalPacket, EffectPacket } from "../workspaceTypes";
import { relativeTime } from "../shell/jobs";
import { outcomeKind, type Decision } from "./decide";
import {
  activity, clockTime, decisionState, isAwardTicket, phases, plainStatus, revisionInfo, sourceTitle, type Revision,
} from "./derive";
import { Icon } from "./icons";
import { Modal } from "./Modal";


export type DocData = Pick<JobData, "dag" | "tickets" | "ledger" | "citations" | "events" | "error" | "resourceErrors" | "lastUpdated" | "initialLoading">;

export interface Outcome { ticketId: string; title: string; decision: Decision; env: Envelope }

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
  const ds = decisionState(data.dag, data.tickets);
  const revision = revisionInfo(data.events, data.tickets, data.dag, rec);
  const recNode = data.dag?.nodes.find((n) => n.node_type === "decide.recommend");
  const replanning = Boolean(revision && !rec && recNode && ["READY", "RUNNING", "STALE"].includes(recNode.status));
  const status = plainStatus(job, ds, replanning, data.ledger);
  const failedParts = Object.keys(data.resourceErrors ?? {}).filter((k) => k !== "dag" && k !== "tickets");
  const procurement = job.job_type === "procure_package";

  return (
    <article className="w-doc" aria-labelledby="w-doc-title">
      <h1 id="w-doc-title" className="w-title" tabIndex={-1}>{job.goal_text}</h1>
      <p className="w-goal">{goalLine(job, data.events)}</p>

      {failedParts.length > 0 && (
        <p className="w-note" role="status">
          Some details could not be refreshed ({failedParts.map(resourceName).join(", ")}). Showing the last values received; decisions are unaffected.
        </p>
      )}

      <dl className="w-props" aria-label="Job properties">
        <Prop label="Status"><span className={`w-tone-${status.tone}`}>{status.text}</span></Prop>
        {procurement && <>
          <Prop label="Recommended vendor">{rec ? (rec.recommended_vendor
            ? <>{p.vendorNames[rec.recommended_vendor] ? `${p.vendorNames[rec.recommended_vendor]} · ` : ""}<span className="w-mono">{rec.recommended_vendor}</span></>
            : <span className="w-tone-bad">No eligible vendor</span>) : <span className="w-muted">{replanning ? "Being re-checked" : "Not computed yet"}</span>}</Prop>
          <Prop label="Delivery (P80 vs need)"><DeliveryValue fact={deliveryFact(rec, p.schedule)} /></Prop>
          <Prop label="Vendor quoted price"><Money v={rec?.recommended_price_usd} /></Prop>
          <Prop label="Owner adders"><Money v={rec?.owner_adders_usd} /></Prop>
          <Prop label="Leveled total"><Money v={rec?.recommended_total_usd} />{rec?.recommended_total_usd != null && <span className="w-sub"> comparison basis, not the PO amount</span>}</Prop>
        </>}
        {job.job_type === "chase_late_submittals" && (
          <Prop label="Follow-ups sent"><span className="w-num">{data.ledger.filter((e) => e.status === "COMMITTED" && e.action === "send_email").length}</span></Prop>
        )}
        <Prop label="Updated"><Freshness offline={p.offline} lastUpdated={data.lastUpdated ?? null} now={p.now} /></Prop>
      </dl>

      {revision && (
        <p className="w-change" role="status">
          <strong>{revision.label}</strong> → {revision.changed
            ? <>recommendation changed: <span className="w-mono">{revision.oldVendor}</span> → <span className="w-mono">{revision.newVendor}</span></>
            : replanning || ds.rechecking ? "Amber is re-checking the recommendation." : "recommendation re-checked."}
        </p>
      )}

      <DecisionSection {...p} ds={ds} revision={revision} />
      <EvidenceSection {...p} />
      <ActivitySection {...p} revision={revision} />
      <WorkflowSection {...p} />
    </article>
  );
}

// ---- properties -----------------------------------------------------------------------------------------------

function Prop({ label, children }: { label: string; children: ReactNode }) {
  return <div className="w-prop"><dt>{label}</dt><dd>{children}</dd></div>;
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
  if (!lastUpdated) return <span className="w-muted">Not refreshed yet</span>;
  return <span><time dateTime={lastUpdated} className="w-num">{t}</time> <span className="w-muted">· {relativeTime(lastUpdated, now)}</span></span>;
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
        {["Status", "Recommended vendor", "Delivery (P80 vs need)", "Vendor quoted price", "Owner adders", "Leveled total", "Updated"].map((l, i) => (
          <div key={l} className="w-prop"><dt>{l}</dt><dd><span className="w-skel" style={{ width: `${[38, 52, 64, 28, 22, 30, 34][i]}%` }} /></dd></div>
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

// ---- Needs your decision --------------------------------------------------------------------------------------

type Pending = { ticket: Ticket; decision: Decision; replayed: boolean };

function DecisionSection(p: JobDocumentProps & { ds: ReturnType<typeof decisionState>; revision: Revision | null }) {
  const { ds, data } = p;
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
      const env = await p.onDecide(ticket, decision, who.trim() || "mission-control");
      setOutcome({ ticketId: ticket.hitl_id, title: ticket.title, decision, env });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
      returnTo.current = null;
      setConfirm(null);
      // The dialog's async "close" event restores focus to its opener; move focus to the authoritative result after it,
      // and bring the result into view (a refusal or success must never land off-screen above the trigger).
      window.setTimeout(() => {
        const r = resultRef.current;
        if (!r) return;
        r.focus({ preventScroll: true });
        r.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      }, 80);
    }
  };

  const open = ds.open;
  return (
    <section className="w-section" aria-labelledby="w-sec-decision">
      <header className="w-section-head">
        <h2 id="w-sec-decision" className="w-h2" tabIndex={-1}>Needs your decision</h2>
        {open.length > 0 && <span className="w-count">{open.length}</span>}
        <span className="w-grow" />
        <a className="w-link" href={p.viewHref("decisions")}>All decisions and instructions</a>
      </header>

      {outcome && <OutcomeNote o={outcome} focusRef={resultRef} onDismiss={() => setOutcome(null)} />}

      {ds.rechecking && (
        <p className="w-callout" role="status">New evidence replaced the award request. Amber is re-checking the recommendation; a new request will appear here when it is ready.</p>
      )}
      {p.packets.error && !p.packets.data && open.length > 0 && (
        <p className="w-note" role="status">Exact-effect details are unavailable right now. Decisions still work, and the confirmation restates what is known.</p>
      )}

      {open.length === 0 && !ds.rechecking && <p className="w-empty">No decision is waiting for you.</p>}

      {open.map((t) => (
        <div key={t.hitl_id} className="w-decision" aria-labelledby={`w-tk-${t.hitl_id}`}>
          <h3 id={`w-tk-${t.hitl_id}`} className="w-h3">{t.title}</h3>
          <p className="w-question">{t.question}</p>
          <div className="w-effects">
            <div className="w-label">If you approve</div>
            {packetFor(t) ? <>
              {packetFor(t)!.effects.length > 0 && <dl className="w-confirm-effects w-effect-summary">{packetFor(t)!.effects.map((e, i) => <EffectSummary key={e.request_hash ?? i} e={e} vendorNames={p.vendorNames} />)}</dl>}
              {packetFor(t)!.effects.length > 0
                ? <details className="w-details w-effect-exact"><summary>Exact effect record: terms and request hash</summary><EffectPackets packet={packetFor(t)} /></details>
                : <EffectPackets packet={packetFor(t)} />}
            </> : <p className="w-muted">{p.packets.data ? "No effect details were recorded for this request." : "Loading exact effect…"}</p>}
          </div>
          {p.offline && <p className="w-note" role="status">Reconnecting. Decisions are paused until Amber is reachable again.</p>}
          <div className="w-actions w-decide-actions">
            <button type="button" className="w-btn w-btn-primary w-btn-lg" disabled={p.offline || busy}
              ref={(el) => { triggers.current.set(`${t.hitl_id}:approve`, el); }} onClick={() => ask(t, "approve")}>
              {busy ? "Submitting…" : "Approve"}
            </button>
            <button type="button" className="w-btn w-btn-lg" disabled={p.offline || busy}
              ref={(el) => { triggers.current.set(`${t.hitl_id}:reject`, el); }} onClick={() => ask(t, "reject")}>Reject</button>
            {busy && <span className="w-muted" role="status">Submitting decision…</span>}
          </div>
        </div>
      ))}

      {ds.replaced.length > 0 && (
        <div className="w-sublist">
          <div className="w-label">Replaced by newer evidence</div>
          <ul className="w-rows">
            {ds.replaced.map((t) => (
              <li key={t.hitl_id} className="w-row-static">
                <span className="w-tag">Replaced</span>
                <span className="w-row-main">{t.title}</span>
                <span className="w-muted w-num">{relativeTime(t.created_at, p.now)}</span>
              </li>
            ))}
          </ul>
          <details className="w-details w-demo">
            <summary>Demo controls</summary>
            <p className="w-muted">Sends a replaced request's old approval to show that Amber refuses it. Nothing is approved if the refusal works.</p>
            <div className="w-actions">
              {ds.replaced.filter((t) => t.actionable || t.superseded).map((t) => (
                <button key={t.hitl_id} type="button" className="w-btn" disabled={p.offline || busy}
                  ref={(el) => { triggers.current.set(`${t.hitl_id}:approve`, el); }} onClick={() => ask(t, "approve", true)}>
                  Test previous approval{ds.replaced.length > 1 ? ` · ${t.title}` : ""}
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
                <span className="w-row-main">{t.title}</span>
                <span className="w-muted">{t.resolved_by ?? ""}{t.resolved_at ? ` · ${relativeTime(t.resolved_at, p.now)}` : ""}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Modal open={confirm !== null} onClose={() => { if (!inFlight.current) setConfirm(null); }} label="Confirm decision"
        initialFocus={cancelRef} returnFocus={returnTo}>
        {confirm && (
          <ConfirmBody pending={confirm} packet={packetFor(confirm.ticket)} award={isAwardTicket(data.dag, confirm.ticket)}
            vendorNames={p.vendorNames} who={who} setWho={setWho} busy={busy} cancelRef={cancelRef}
            onCancel={() => setConfirm(null)} onConfirm={() => void submit()} />
        )}
      </Modal>
    </section>
  );
}

function ConfirmBody({ pending, packet, award, vendorNames, who, setWho, busy, cancelRef, onCancel, onConfirm }: {
  pending: Pending; packet: ApprovalPacket | undefined; award: boolean; vendorNames: Record<string, string>; who: string;
  setWho: (s: string) => void; busy: boolean; cancelRef: RefObject<HTMLButtonElement | null>; onCancel: () => void; onConfirm: () => void;
}) {
  const { ticket, decision, replayed } = pending;
  const effects = packet?.effects ?? [];
  const verb = decision === "approve" ? "Approve" : "Reject";
  return (
    <form method="dialog" className="w-dialog-body" onSubmit={(e) => { e.preventDefault(); onConfirm(); }}>
      <h2 className="w-dialog-title">{replayed ? "Send the replaced approval?" : `${verb} ${award ? "this award" : "this request"}?`}</h2>
      <p className="w-muted">{ticket.title}</p>
      {replayed && <p className="w-callout">This request was replaced by newer evidence. Amber should refuse this approval; the result is shown exactly as Amber returns it.</p>}
      {decision === "approve" ? (
        effects.length ? (
          <dl className="w-confirm-effects">
            {effects.map((e, i) => <EffectSummary key={e.request_hash ?? i} e={e} vendorNames={vendorNames} />)}
          </dl>
        ) : (
          <p className="w-note">{packet ? "This decision does not send anything outside Amber." : "Exact effect details are unavailable. Review the request before approving."}</p>
        )
      ) : (
        <p>Rejecting stops this step. Nothing is sent and no purchase order draft is created.</p>
      )}
      <label className="w-field">
        <span className="w-label">Recorded as <span className="w-muted">(a label, not a verified identity)</span></span>
        <input className="w-input" value={who} onChange={(e) => setWho(e.target.value)} disabled={busy} />
      </label>
      <div className="w-actions w-dialog-actions">
        <button ref={cancelRef} type="button" className="w-btn w-btn-lg" disabled={busy} onClick={onCancel}>Cancel</button>
        <button type="submit" className={`w-btn w-btn-lg ${decision === "approve" ? "w-btn-primary" : "w-btn-danger"}`} disabled={busy}>
          {busy ? "Submitting…" : replayed ? "Send old approval" : `Confirm ${decision === "approve" ? "approval" : "rejection"}`}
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

const OutcomeNote = ({ o, focusRef, onDismiss }: { o: Outcome; focusRef: RefObject<HTMLDivElement | null>; onDismiss: () => void }) => {
  const kind = outcomeKind(o.env);
  const verb = o.decision === "approve" ? "Approval" : "Rejection";
  return (
    <div ref={focusRef} tabIndex={-1} className={`w-outcome w-outcome-${kind}`} role="status" aria-live="polite">
      <div className="w-outcome-text">
        <strong>{kind === "stale_refused" ? "Previous approval safely refused — new evidence replaced it"
          : kind === "recorded" ? `${verb} recorded` : `${verb} could not be recorded`}</strong>
        <span className="w-muted">
          {kind === "stale_refused" ? "Amber rejected the old decision token. Review the current recommendation."
            : kind === "recorded" ? `${o.title} · Amber returned ${o.env.status}.` : `${o.env.error?.code ?? "ERROR"}: ${o.env.error?.message ?? "no message"}`}
        </span>
        <details className="w-details"><summary>Amber's response{o.env.error?.code ? ` · ${o.env.error.code}` : ` · ${o.env.status}`}</summary>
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
      <p className="w-unavailable">Adding documents from here is not available yet; the upload backend is still being built (#54).</p>
    </section>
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
