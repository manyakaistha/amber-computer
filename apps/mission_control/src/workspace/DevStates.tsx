// DEV-ONLY FIXTURE (#/dev/states). Imported only behind `import.meta.env.DEV` in main.tsx, so production builds drop it.
// Renders the real JobDocument with static props for each state. Nothing here calls the backend: every number on
// these pages is invented sample data and is labelled as a fixture.
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { deliveryFact, type RecommendOutput, type ScheduleOutput } from "../truth/delivery";
import type { Citation, Dag, DagNode, Envelope, EventRow, Job, LedgerEntry, NodeStatus, Ticket } from "../types";
import type { ApprovalPacket, ReconcileResult, ReconciliationItem } from "../workspaceTypes";
import { DeliveryValue, JobDocument, type DocData, type JobDocumentProps, type Outcome } from "./JobDocument";

export const FIXTURE_MARKER = "amber-dev-states-fixture";
const NOW = Date.parse("2026-12-03T11:30:00Z");
const ago = (min: number) => new Date(NOW - min * 60000).toISOString();

const JOB: Job = {
  job_id: "job_FIXTURE", goal_text: "Procure the Alpha 480V main switchgear package", job_type: "procure_package", status: "WAITING_HUMAN",
  plan_version: 1, last_event_seq: 40, max_usd: 5, spent_usd: 0.4, llm_calls: 12, created_at: ago(40), updated_at: ago(2),
  node_counts: { SUCCEEDED: 9, WAITING: 1, PENDING: 1 }, open_hitl: 1,
};

const node = (node_id: string, node_type: string, status: NodeStatus): DagNode => ({
  node_id, node_type, status, params: {}, side_effecting: false, attempt: 1, max_attempts: 3, output_ref: "sha256:x", input_fingerprint: null, last_error: null, updated_at: ago(3),
});
const dag = (award: NodeStatus, rec: NodeStatus = "SUCCEEDED", po: NodeStatus = "PENDING"): Dag => ({
  job_id: JOB.job_id, last_event_seq: 40, edges: [], nodes: [
    node("directory", "mcp.call", "SUCCEEDED"), node("spec", "mcp.call", "SUCCEEDED"), node("need_date", "mcp.call", "SUCCEEDED"),
    node("hitl_plan", "hitl.approval", "SUCCEEDED"), node("rfq_send:V-B", "email.rfq", "SUCCEEDED"), node("rfq_send:V-C", "email.rfq", "SUCCEEDED"),
    node("quote:V-B", "procurement.quote", "SUCCEEDED"), node("quote:V-C", "procurement.quote", "SUCCEEDED"), node("level_bids", "mcp.call", "SUCCEEDED"),
    node("recommend", "decide.recommend", rec), node("hitl_award", "procurement.award_approval", award), node("po_draft", "procurement.po_draft", po),
  ],
});

const ticket = (over: Partial<Ticket>): Ticket => ({
  hitl_id: "hitl_FIX_OPEN", node_id: "hitl_award", trigger_type: "IRREVERSIBLE_ACTION", severity: "HIGH", status: "OPEN", superseded: false, actionable: true,
  title: "Approve V-C Rev A", question: "Create a purchase order draft for V-C at USD 1,329,000 (vendor quote). Owner adders USD 0 give the leveled comparison total USD 1,329,000.",
  options: [], proposed_diff: { recommended_vendor: "V-C" }, citation_ids: ["cit_fix_1", "cit_fix_2"], decision_nonce: "fixture-nonce", resolution: null,
  resolved_by: null, resolved_at: null, created_at: ago(20), ...over,
});
const OPEN_A = ticket({});
const REPLACED_A = ticket({ hitl_id: "hitl_FIX_OLD", status: "SUPERSEDED", superseded: true, actionable: false, decision_nonce: "fixture-old-nonce" });
const OPEN_B = ticket({ hitl_id: "hitl_FIX_NEW", title: "Approve V-B Rev B", created_at: ago(4), proposed_diff: { recommended_vendor: "V-B" },
  question: "Create a purchase order draft for V-B at USD 1,241,750 (vendor quote). Owner adders USD 24,000 give the leveled comparison total USD 1,265,750." });
const RESOLVED = ticket({ hitl_id: "hitl_FIX_PLAN", node_id: "hitl_plan", title: "Approve RFQs for the 480V switchgear package", status: "APPROVED", actionable: false,
  resolved_by: "script:alpha-reviewer", resolved_at: ago(35), created_at: ago(36) });

const packet = (t: Ticket, vendor: string, amount: number): ApprovalPacket => ({
  hitl_id: t.hitl_id, status: t.status, title: t.title, question: t.question, trigger_type: t.trigger_type, severity: t.severity, actionable: t.actionable,
  decision_nonce: t.decision_nonce, citation_ids: t.citation_ids, source: "approval",
  effects: [{ node_id: "po_draft", connector: "erp", action: "create_po_draft", mode: "DRAFT", vendor_id: vendor, amount_usd: amount, leveled_total_usd: amount, request_hash: `fixture-${vendor}` }],
});

const REC_A: RecommendOutput = {
  recommended_vendor: "V-C", recommended_price_usd: 1329000, owner_adders_usd: 0, recommended_total_usd: 1329000,
  verdicts: [{ vendor_id: "V-C", eligible: true, reasons: [] }], dates: { need_date: "2027-12-01", planned_award_date: "2027-01-11", forecast_basis: "planned_award_date" },
};
const REC_B: RecommendOutput = { ...REC_A, recommended_vendor: "V-B", recommended_price_usd: 1241750, owner_adders_usd: 24000, recommended_total_usd: 1265750,
  verdicts: [{ vendor_id: "V-B", eligible: true, reasons: [] }] };
const SCHED: ScheduleOutput = { schedule: { dates: { P80: "2027-11-12" } }, need_date: "2027-12-01", award_date: "2027-01-11" };

const ev = (seq: number, event_type: string, payload: Record<string, unknown> = {}, actor = "system", node_id: string | null = null, min = 30): EventRow =>
  ({ seq, event_type, payload, actor, node_id, plan_version: 1, created_at: ago(min) });
const EVENTS: EventRow[] = [
  ev(1, "JOB_CREATED", { goal_spec: { objective: "480V, 5000A main service switchgear lineup", package_id: "SWG-480V-DC02", spec_section: "26 23 00", budget_cap_usd: 1450000 } }, "caller", null, 40),
  ev(2, "PLAN_COMPILED", { node_count: 12 }, "system", null, 40),
  ev(5, "HITL_RESOLVED", { hitl_id: RESOLVED.hitl_id, resolution: { decision: "approve" }, status: "APPROVED" }, "script:alpha-reviewer", "hitl_plan", 35),
  ev(8, "EXTERNAL_EVENT_RECEIVED", { event_kind: "vendor_email" }, "external:vendor_email", null, 30),
  ev(9, "ARTIFACT_INGESTED", { logical_name: "quote:V-C", revision: "A" }, "system", null, 30),
  ev(20, "NODE_SUCCEEDED", {}, "system", "recommend", 21),
  ev(21, "HITL_OPENED", { hitl_id: OPEN_A.hitl_id, title: OPEN_A.title }, "system", "hitl_award", 20),
];
const REV_EVENTS: EventRow[] = [...EVENTS,
  ev(30, "EXTERNAL_EVENT_RECEIVED", { event_kind: "vendor_email" }, "external:vendor_email", null, 8),
  ev(31, "ARTIFACT_SUPERSEDED", { logical_name: "quote:V-B", revision: "B", artifact_id: "sha256:fixture-b" }, "system", null, 8),
];
const REV_EVENTS_DONE: EventRow[] = [...REV_EVENTS, ev(35, "NODE_SUCCEEDED", {}, "system", "recommend", 5), ev(36, "HITL_OPENED", { hitl_id: OPEN_B.hitl_id, title: OPEN_B.title }, "system", "hitl_award", 4)];

const cite = (id: string, label: string, page: number | undefined, quote: string, nodes: string[], verified = true): Citation => ({
  citation_id: id, artifact_id: "fixture", anchor_type: page ? "PDF_SPAN" : "EMAIL_SPAN", page, coordinate_space: null, quoted_text: quote, verified, node_ids: nodes, source_label: label,
});
const CITES: Citation[] = [
  cite("cit_fix_1", "output of quote:V-C", 2, "1 Main Switchgear 2A, complete per spec, delivered & set $1,329,000", ["quote:V-C"]),
  cite("cit_fix_2", "output of quote:V-C", 2, "Ship 10/15/2027 provided approved submittals returned by 03/05/2027", ["quote:V-C"]),
  cite("cit_fix_3", "specification rev A", 9, "2.2.C Main bus ampacity: not less than 5000 A.", ["quote:V-B", "quote:V-C"]),
  cite("cit_fix_4", "output of quote:V-B", undefined, "fully per plans and specs", ["quote:V-B"], false),
];

const base: DocData = {
  dag: dag("WAITING"), tickets: [OPEN_A, RESOLVED], ledger: [], citations: CITES, events: EVENTS, error: null, resourceErrors: {},
  lastUpdated: ago(1), initialLoading: false,
};
// An escalation as the backend sends it: the title is cut mid-word; the full finding is in the question.
const ESC = ticket({ hitl_id: "hitl_FIX_ESC", node_id: "recommend", trigger_type: "EVIDENCE_CONFLICT", created_at: ago(6), proposed_diff: null, citation_ids: ["cit_fix_3", "cit_fix_4"],
  title: "Escalation: R-02 interrupting_rating_kA_480V: conflicting cited evidence (EVIDENCE_CONFLICT: distinct cited valu",
  question: "R-02 interrupting_rating_kA_480V: conflicting cited evidence (EVIDENCE_CONFLICT: distinct cited values [65] and a blanket claim ('fully per plans and specs') contradicting the data; stricter reading governs eligibility; never averaged) (reported by mcp-spec-compliance/check_compliance:V-B, envelope NEEDS_HUMAN). Acknowledge to continue to the award recommendation, or stop the award." });
const APPROVED_A = { ...OPEN_A, status: "APPROVED", actionable: false, resolved_by: "mission-control", resolved_at: ago(10) } as Ticket;
const LEDGER: LedgerEntry[] = [{ idem_key: "fixture-po", node_id: "po_draft", connector: "erp", action: "create_po_draft", mode: "DRAFT", status: "COMMITTED",
  external_ref: "PO-DRAFT-FIXTURE", prepared_at: ago(9), committed_at: ago(9) }];
const PACKETS = [packet(OPEN_A, "V-C", 1329000), packet(OPEN_B, "V-B", 1241750), { ...packet(ESC, "V-B", 0), effects: [] }];
const env = (e: Envelope) => e;
const STALE: Outcome = { ticketId: REPLACED_A.hitl_id, title: REPLACED_A.title, decision: "approve",
  env: env({ status: "ERROR", error: { code: "STALE_NONCE", message: "decision_nonce does not match the current ticket" } }) };

// Two sends whose answer was lost (shape of GET /api/workspace/reconciliation items, issue #54 doc). FIXTURE values.
const UNKNOWN_ROW = (key: string, node_id: string, min: number): ReconciliationItem => ({
  idem_key: key, job_id: JOB.job_id, node_id, connector: "email", action: "send_email", mode: "COMMIT", status: "UNKNOWN_OUTCOME",
  external_ref: null, prepared_at: ago(min), committed_at: null, provider_evidence: null, project_id: "default",
  interruption: { reason: "UNKNOWN_OUTCOME: UnknownSend: gateway timeout after the request left", at: ago(min) },
  reconcile: { hitl_id: `hitl_FIX_REC_${node_id}`, status: "OPEN", decision_nonce: "fixture-nonce" },
});
const UNKNOWN_ROWS = [UNKNOWN_ROW("fixture-key-vb", "rfq_send:V-B", 12), UNKNOWN_ROW("fixture-key-vc", "rfq_send:V-C", 11)];
const RECONCILE_TICKET = ticket({ hitl_id: "hitl_FIX_REC_rfq_send:V-B", node_id: "rfq_send:V-B", title: "Reconcile uncertain send: email/send_email",
  options: [{ option_id: "confirm_delivered", label: "It was delivered" }, { option_id: "confirm_not_delivered", label: "It was NOT delivered" }] });
const RECONCILE_DAG: Dag = { ...dag("PENDING"), nodes: dag("PENDING").nodes.map((n) => n.node_id.startsWith("rfq_send:")
  ? { ...n, status: "WAITING" as NodeStatus, params: { to_addrs: [`rfq+${n.node_id.slice(9)}@vendors.sandbox.invalid`] } } : n) };
const fakeReconcile = async (row: ReconciliationItem, body: { outcome: "delivered" | "not_delivered"; external_ref?: string }): Promise<ReconcileResult> =>
  ({ row: { ...row, status: body.outcome === "delivered" ? "COMMITTED" : "PREPARED", external_ref: body.external_ref ?? null },
    outcome: body.outcome, path: "hitl", settled: true, resolved_by: "mission-control", hitl: { hitl_id: row.reconcile!.hitl_id, status: "APPROVED" } });

type Fx = Partial<Omit<JobDocumentProps, "data">> & { data?: Partial<DocData> };
const STATES: Record<string, { title: string; note: string; props: Fx }> = {
  loading: { title: "Loading", note: "First load: stable skeleton rows, no numbers.", props: { data: { initialLoading: true } } },
  "core-error": { title: "Core load error", note: "dag and tickets failed and nothing was loaded before: no stale facts, Retry.", props: { data: { dag: null, tickets: [], error: "HTTP_502: Bad Gateway" } } },
  partial: { title: "Partial failure", note: "Optional resources failed (resourceErrors); the decision is still shown.", props: { data: { resourceErrors: { citations: "HTTP_500", telemetry: "HTTP_500" } } } },
  offline: { title: "Offline / reconnecting", note: "Stream down: last-updated time shown, decision buttons paused.", props: { offline: true } },
  submitting: { title: "Decision submitting", note: "Buttons disabled; a single submission is in flight.", props: { forceSubmitting: true } },
  "stale-replaced": { title: "Stale / replaced", note: "Rev B arrived; the award node is STALE, the old request is Replaced, the recommendation is being re-checked.",
    props: { recommendation: null, data: { dag: dag("STALE", "RUNNING"), tickets: [REPLACED_A, RESOLVED], events: REV_EVENTS } } },
  "stale-refusal": { title: "STALE_NONCE refusal", note: "The replaced ticket's old approval was sent and Amber refused it; the new request is open.",
    props: { recommendation: REC_B, schedule: null, initialOutcome: STALE, onDecide: async () => STALE.env, data: { tickets: [OPEN_B, REPLACED_A, RESOLVED], events: REV_EVENTS_DONE } } },
  "recheck-escalation": { title: "Re-checking with an open escalation", note: "Rev B arrived; the award node is STALE and the only open ticket is an escalation that must be answered first.",
    props: { recommendation: null, data: { dag: dag("STALE", "WAITING"), tickets: [ESC, REPLACED_A, RESOLVED], events: REV_EVENTS } } },
  "packets-error": { title: "Effect details unavailable", note: "The approval-packet request failed: the brief and dialog say so instead of loading forever.",
    props: { packets: { data: null, error: "HTTP_502" } } },
  complete: { title: "Complete (neutral)", note: "Job SUCCEEDED with a committed PO draft in the ledger: neutral status, not green.",
    props: { job: { ...JOB, status: "SUCCEEDED", open_hitl: 0, node_counts: { SUCCEEDED: 12 } }, data: { dag: dag("SUCCEEDED", "SUCCEEDED", "SUCCEEDED"), tickets: [APPROVED_A, RESOLVED], ledger: LEDGER } } },
  reconcile: { title: "Needs reconciliation", note: "Two sends with UNKNOWN_OUTCOME (reconcile_action live). Their reconcile ticket is answered only here. Confirm is simulated: nothing calls Amber.",
    props: { recommendation: null, schedule: null, reconcile: { rows: UNKNOWN_ROWS, error: null, loading: false, onReconcile: fakeReconcile },
      data: { dag: RECONCILE_DAG, tickets: [RECONCILE_TICKET, RESOLVED], ledger: UNKNOWN_ROWS } } },
  "reconcile-found": { title: "Reconcile: provider already had it", note: "Not delivered was confirmed, but the re-dispatch lookup found the message: COMMITTED via reconcile, so the note says nothing was re-sent. Simulated.",
    props: { recommendation: null, schedule: null, reconcile: { rows: UNKNOWN_ROWS.slice(0, 1), error: null, loading: false, onReconcile: async (row, body) => ({ ...(await fakeReconcile(row, body)), row: { ...row, status: "COMMITTED", external_ref: "<found-by-lookup@fixture>" } }) },
      data: { dag: RECONCILE_DAG, tickets: [RECONCILE_TICKET, RESOLVED], events: [...EVENTS, ev(50, "SIDE_EFFECT_COMMITTED", { key: "fixture-key-vb", external_ref: "<found-by-lookup@fixture>", via: "reconcile" }, "system", "rfq_send:V-B", 1)],
        ledger: [{ ...UNKNOWN_ROWS[0], status: "COMMITTED", external_ref: "<found-by-lookup@fixture>" }] } } },
  "reconcile-list-error": { title: "Reconcile: list failed", note: "An open reconcile ticket exists but GET /api/workspace/reconciliation failed: the block still announces it (the generic flow hides that ticket).",
    props: { recommendation: null, schedule: null, reconcile: { rows: [], error: "HTTP_502: Bad Gateway", loading: false, onReconcile: fakeReconcile },
      data: { dag: RECONCILE_DAG, tickets: [RECONCILE_TICKET, RESOLVED] } } },
  delivery: { title: "Delivery: five states", note: "deliveryFact() from truth/delivery.ts with five inputs.", props: {} },
};

function DeliveryStates() {
  const sens = (p80: string) => ({ dates: { ...REC_A.dates, order_by_sensitivity: { "V-C": { award_date: "2027-03-01", p80: "2027-12-20", late_vs_need: true, p80_at_planned_award: p80 } } } });
  const rows: [string, ReturnType<typeof deliveryFact>][] = [
    ["On time", deliveryFact(REC_A, SCHED)],
    ["Late", deliveryFact({ ...REC_A, ...sens("2027-12-13") })],
    ["Pending", deliveryFact(null)],
    ["Unavailable", deliveryFact({ ...REC_A, verdicts: [] })],
    ["Check passed, no date", deliveryFact(REC_A)],
  ];
  return (
    <dl className="w-props" aria-label="Delivery states">
      {rows.map(([label, f]) => <div key={label} className="w-prop" data-state={f.state}><dt>{label}</dt><dd><DeliveryValue fact={f} /></dd></div>)}
    </dl>
  );
}

function Frame({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="w-app w-app-fixture" data-fixture={FIXTURE_MARKER}>
      <main className="w-main">
        <header className="w-header">
          <nav className="w-crumbs" aria-label="Breadcrumb"><a className="w-crumb" href="#/dev/states">Fixture states</a>{name && <><span aria-hidden="true">›</span><span className="w-crumb-current">{STATES[name]?.title ?? name}</span></>}</nav>
          <span className="w-grow" />
          <span className="w-fixture-tag">FIXTURE · static props, not live data</span>
        </header>
        <div className="w-scroll">{children}</div>
      </main>
    </div>
  );
}

export default function DevStates() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => { const on = () => setHash(window.location.hash); window.addEventListener("hashchange", on); return () => window.removeEventListener("hashchange", on); }, []);
  const name = hash.replace(/^#\/dev\/states\/?/, "").split("?")[0];
  const s = STATES[name];
  if (!s) {
    return (
      <Frame name="">
        <div className="w-page">
          <h1 className="w-title w-title-page">Fixture states</h1>
          <p className="w-muted">Development only. Each page renders the job document with static props; nothing calls Amber.</p>
          <ul className="w-rows">{Object.entries(STATES).map(([k, v]) => (
            <li key={k}><a className="w-row w-jobrow" href={`#/dev/states/${k}`}><span className="w-row-main">{v.title}</span><span className="w-muted">{v.note}</span></a></li>))}</ul>
        </div>
      </Frame>
    );
  }
  const props: JobDocumentProps = {
    job: JOB, recommendation: REC_A, schedule: SCHED, vendorNames: { "V-B": "Meridian Power Systems (SYNTHETIC)", "V-C": "Cobalt Switchgear Co. (SYNTHETIC)" },
    packets: { data: PACKETS, error: null }, offline: false, onRetry: () => {}, selectedCitation: "cit_fix_2", viewHref: () => "#/dev/states",
    onDecide: async () => ({ status: "OK", result: { fixture: true } }), onOpenCitation: () => {}, now: NOW,
    ...s.props, data: { ...base, ...s.props.data },
  };
  return (
    <Frame name={name}>
      <p className="w-fixture-note">{s.note}</p>
      {name === "delivery" ? <div className="w-doc"><h1 className="w-title" tabIndex={-1}>Delivery: P80 vs need date</h1><DeliveryStates /></div> : <JobDocument key={name} {...props} />}
    </Frame>
  );
}
