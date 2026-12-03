// Pure derivations for the job document (issue #56). Shared by the live screen and the #/dev/states fixture so both
// render the stale / replaced / Rev B states through the same code. Field paths follow panels/Overview.tsx.
import type { Dag, EventRow, Job, LedgerEntry, Ticket } from "../types";
import type { RecommendOutput } from "../truth/delivery";
import { humanize, stepLabel } from "../ui";
import { shortTitle } from "./ticketText";

/** Stable "JOB-n" keys in creation order. */
export function jobKeys(jobs: Job[]): Map<string, string> {
  const ordered = [...jobs].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.job_id.localeCompare(b.job_id));
  return new Map(ordered.map((j, i) => [j.job_id, `JOB-${i + 1}`]));
}

export const isAwardTicket = (dag: Dag | null, t: Ticket) =>
  Boolean(dag?.nodes.some((n) => n.node_id === t.node_id && n.node_type === "procurement.award_approval"));

export const staleAward = (dag: Dag | null) =>
  Boolean(dag?.nodes.some((n) => n.node_type === "procurement.award_approval" && n.status === "STALE"));

export interface DecisionState {
  /** Open, actionable tickets, newest first; the award ticket is held back while its node is STALE (as HitlPanel does). */
  open: Ticket[];
  /** Superseded tickets ("Replaced"), newest first. */
  replaced: Ticket[];
  /** Resolved tickets that were not superseded. */
  resolved: Ticket[];
  /** True while the award node is STALE: new evidence arrived and the recommendation is being re-checked. */
  rechecking: boolean;
}

export function decisionState(dag: Dag | null, tickets: Ticket[]): DecisionState {
  const sorted = [...tickets].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const rechecking = staleAward(dag);
  return {
    open: sorted.filter((t) => t.status === "OPEN" && !t.superseded && !(rechecking && t.node_id === "hitl_award")),
    replaced: sorted.filter((t) => t.superseded),
    resolved: sorted.filter((t) => t.status !== "OPEN" && !t.superseded),
    rechecking,
  };
}

export interface Revision {
  /** "V-C quote Rev B received" */
  label: string;
  seq: number;
  at: string;
  oldVendor: string | null;
  newVendor: string | null;
  changed: boolean;
}

/** The latest superseding artifact and whether the recommendation moved because of it. */
export function revisionInfo(events: EventRow[], tickets: Ticket[], dag: Dag | null, current: RecommendOutput | null): Revision | null {
  const rev = events.filter((e) => e.event_type === "ARTIFACT_SUPERSEDED").at(-1);
  if (!rev) return null;
  const name = rev.payload.revision;
  const logical = rev.payload.logical_name;
  const label = typeof name === "string"
    ? `${typeof logical === "string" ? `${sourceTitle(logical)} ` : ""}Rev ${name} received`
    : "Updated evidence received";
  const previous = [...tickets].sort((a, b) => b.created_at.localeCompare(a.created_at)).find((t) => t.superseded && isAwardTicket(dag, t));
  const oldVendor = (previous?.proposed_diff as RecommendOutput | undefined)?.recommended_vendor ?? null;
  const newVendor = current?.recommended_vendor ?? null;
  return { label, seq: rev.seq, at: rev.created_at, oldVendor, newVendor, changed: Boolean(oldVendor && newVendor && oldVendor !== newVendor) };
}

/** "quote:V-C" -> "V-C quote", "specification" -> "Specification". */
export function sourceTitle(logical: string): string {
  if (logical.startsWith("quote:")) return `${logical.slice(6)} quote`;
  return humanize(logical);
}

export type JobPlainStatus = { text: string; tone: "attention" | "ok" | "neutral" | "bad" };

export function plainStatus(job: Job, decisions: DecisionState, replanning: boolean, ledger: LedgerEntry[] = []): JobPlainStatus {
  if (replanning || decisions.rechecking) return { text: "Re-checking with new evidence", tone: "attention" };
  if (decisions.open.length) return { text: decisions.open.length === 1 ? "Waiting for your decision" : `${decisions.open.length} decisions waiting for you`, tone: "attention" };
  switch (job.status) {
    case "SUCCEEDED": {
      // Workflow completion is not business completion: name the persisted effect, never "issued/accepted/delivered".
      const poDraft = ledger.some((e) => e.action === "create_po_draft" && e.status === "COMMITTED");
      // Neutral, not green: green is reserved for on-time delivery facts.
      return { text: poDraft ? "Workflow complete · PO draft created (not issued)" : "Workflow complete", tone: "neutral" };
    }
    case "FAILED": return { text: "Failed", tone: "bad" };
    case "BUDGET_EXCEEDED": return { text: "Over budget", tone: "bad" };
    case "CANCELLED": return { text: "Cancelled", tone: "neutral" };
    case "WAITING_EXTERNAL": return { text: "Waiting for outside replies", tone: "neutral" };
    case "WAITING_HUMAN": return { text: "Waiting for your decision", tone: "attention" };
    case "CREATED": case "PLANNING": return { text: "Planning", tone: "neutral" };
    case "RUNNING": return { text: "Running", tone: "neutral" };
    default: return { text: humanize(job.status), tone: "neutral" };
  }
}

// ---- Activity -------------------------------------------------------------------------------------------------

export interface ActivityLine {
  seq: number;
  at: string;
  actor: string;
  text: string;
  /** Exact event_type, shown on hover / inspection. */
  type: string;
  emphasis?: boolean;
}

const NOTABLE = new Set([
  "JOB_CREATED", "PLAN_COMPILED", "HITL_OPENED", "HITL_RESOLVED", "EXTERNAL_EVENT_RECEIVED", "ARTIFACT_INGESTED",
  "ARTIFACT_SUPERSEDED", "SIDE_EFFECT_COMMITTED", "SIDE_EFFECT_FAILED", "NODE_FAILED", "JOB_SUCCEEDED", "JOB_FAILED",
  "JOB_CANCELLED", "JOB_STATUS_CHANGED", "STEER_APPLIED", "PLAN_AMENDED", "BUDGET_EXCEEDED",
]);

export function actorLabel(actor: string): string {
  if (actor === "system") return "Amber";
  if (actor === "caller") return "You";
  if (actor.startsWith("external:")) return humanize(actor.slice(9));
  if (actor.startsWith("script:")) return actor.slice(7);
  return actor;
}

function eventText(e: EventRow, titles: Map<string, string>, rev: Revision | null): { text: string; emphasis?: boolean } {
  const p = e.payload;
  const str = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : null);
  switch (e.event_type) {
    case "JOB_CREATED": return { text: "Job created" };
    case "PLAN_COMPILED": return { text: typeof p.node_count === "number" ? `Plan prepared · ${p.node_count} steps` : "Plan prepared" };
    case "HITL_OPENED": return { text: `Asked for a decision: ${(str("hitl_id") && titles.get(str("hitl_id")!)) ?? str("title") ?? "approval"}` };
    case "HITL_RESOLVED": {
      const id = str("hitl_id");
      const res = p.resolution as { decision?: string } | undefined;
      const verb = res?.decision === "reject" ? "Rejected" : str("status") === "SUPERSEDED" ? "Replaced" : "Approved";
      return { text: `${verb}: ${(id && titles.get(id)) ?? "decision"}` };
    }
    case "EXTERNAL_EVENT_RECEIVED": {
      const kind = str("event_kind") ?? e.actor.replace(/^external:/, "");
      return { text: kind === "vendor_email" ? "Vendor email received" : kind === "document_uploaded" ? "Documents uploaded" : `${humanize(kind)} received` };
    }
    case "ARTIFACT_INGESTED": {
      const name = str("logical_name");
      const r = str("revision");
      return { text: `Read ${name ? sourceTitle(name) : "document"}${r ? ` Rev ${r}` : ""}` };
    }
    case "ARTIFACT_SUPERSEDED": {
      if (rev && rev.seq === e.seq) {
        const tail = rev.changed ? `recommendation changed (${rev.oldVendor} → ${rev.newVendor})` : rev.newVendor ? "recommendation re-checked" : "recommendation being re-checked";
        return { text: `${rev.label} → ${tail}`, emphasis: true };
      }
      return { text: `${str("logical_name") ? sourceTitle(str("logical_name")!) : "Document"} replaced by a newer revision` };
    }
    case "SIDE_EFFECT_COMMITTED": return { text: `Done: ${e.node_id ? stepLabel(e.node_id) : "external action"}` };
    case "SIDE_EFFECT_FAILED": return { text: `Failed: ${e.node_id ? stepLabel(e.node_id) : "external action"}` };
    case "NODE_FAILED": return { text: `Step failed: ${e.node_id ? stepLabel(e.node_id) : "unknown"}` };
    case "NODE_SUCCEEDED": return { text: `Finished: ${e.node_id ? stepLabel(e.node_id) : "step"}` };
    case "NODE_STARTED": return { text: `Started: ${e.node_id ? stepLabel(e.node_id) : "step"}` };
    case "NODE_INVALIDATED": return { text: `Marked for re-check: ${e.node_id ? stepLabel(e.node_id) : "step"}` };
    default: return { text: `${humanize(e.event_type)}${e.node_id ? `: ${stepLabel(e.node_id)}` : ""}` };
  }
}

/** Single-line, plain-language activity. `all` keeps every event; otherwise only the notable ones (plus recommendation results). */
export function activity(events: EventRow[], tickets: Ticket[], rev: Revision | null, all = false): ActivityLine[] {
  const titles = new Map(tickets.map((t) => [t.hitl_id, shortTitle(t, 88).text]));
  return [...events].sort((a, b) => a.seq - b.seq)
    .filter((e) => all || NOTABLE.has(e.event_type) || (e.event_type === "NODE_SUCCEEDED" && e.node_id === "recommend"))
    .map((e) => {
      const { text, emphasis } = e.event_type === "NODE_SUCCEEDED" && e.node_id === "recommend" && !all
        ? { text: "Recommendation ready", emphasis: false } : eventText(e, titles, rev);
      return { seq: e.seq, at: e.created_at, actor: actorLabel(e.actor), text, type: e.event_type, emphasis };
    });
}

// ---- Workflow phases ----------------------------------------------------------------------------------------

const PHASES: [string, string[]][] = [
  ["Gather project inputs", ["await_context", "directory", "need_date", "allowances", "spec", "project_context", "late", "parties", "window"]],
  ["Request quotes", ["hitl_plan", "rfq_send", "remind_gate", "remind", "await_quote", "await_quote_2", "await_quote_final"]],
  ["Evaluate bids", ["quote", "schedule_risk", "level_bids", "recommend"]],
  ["Review", ["hitl_award", "hitl_followups"]],
  ["Issue", ["po_draft", "chase", "report"]],
];

export type PhaseState = "done" | "current" | "waiting";
export interface Phase { name: string; state: PhaseState; done: number; total: number; note: string | null }

const DONE = new Set(["SUCCEEDED", "SATISFIED", "SKIPPED", "CANCELLED"]);
const ACTIVE = new Set(["RUNNING", "WAITING", "READY", "STALE", "FAILED"]);

export function phases(dag: Dag | null): Phase[] {
  if (!dag) return [];
  const groups = new Map<string, Dag["nodes"]>();
  for (const n of dag.nodes) {
    const key = n.node_id.split(":")[0];
    const phase = PHASES.find(([, keys]) => keys.includes(key))?.[0] ?? "Other steps";
    groups.set(phase, [...(groups.get(phase) ?? []), n]);
  }
  const order = [...PHASES.map(([n]) => n), "Other steps"];
  return order.filter((name) => groups.has(name)).map((name) => {
    const nodes = groups.get(name)!;
    const done = nodes.filter((n) => DONE.has(n.status)).length;
    const active = nodes.filter((n) => ACTIVE.has(n.status));
    const state: PhaseState = done === nodes.length ? "done" : active.length ? "current" : "waiting";
    const failed = active.find((n) => n.status === "FAILED");
    const stale = active.find((n) => n.status === "STALE");
    const waitingHuman = active.find((n) => n.status === "WAITING" && n.node_type.includes("approval"));
    const note = failed ? `Failed: ${stepLabel(failed.node_id)}` : stale ? `Needs re-check: ${stepLabel(stale.node_id)}`
      : waitingHuman ? `Waiting on you: ${stepLabel(waitingHuman.node_id)}` : active[0] ? `${humanize(active[0].status)}: ${stepLabel(active[0].node_id)}` : null;
    return { name, state, done, total: nodes.length, note };
  });
}

// ---- Time -----------------------------------------------------------------------------------------------------

export function clockTime(iso: string | null | undefined): string | null {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : null;
}
