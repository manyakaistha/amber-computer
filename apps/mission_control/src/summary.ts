import type {
  Citation,
  Dag,
  DagNode,
  DirectoryVendor,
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
} from "./types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatUsdWhole(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "-";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}

export function formatUsdCompact(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "-";
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (Math.abs(v) >= 1_000) return `$${(v / 1_000).toFixed(0)}k`;
  return formatUsdWhole(v);
}

export function formatDateShort(iso: string | null | undefined, includeYear = true): string {
  if (!iso) return "-";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const mon = MONTHS[Number(m[2]) - 1];
  if (!mon) return iso;
  return includeYear ? `${mon} ${Number(m[3])}, ${m[1]}` : `${mon} ${Number(m[3])}`;
}

export function cleanVendorName(raw: string | undefined): string {
  if (!raw) return "";
  return raw.replace(/\s*\(SYNTHETIC\)\s*/gi, "").trim();
}

export function shortCompanyName(raw: string | undefined): string {
  const clean = cleanVendorName(raw);
  if (!clean) return "";
  return clean.split(/\s+/)[0] ?? clean;
}

export function vendorNameMap(nodeDetails: Record<string, NodeDetail>): Map<string, string> {
  const out = new Map<string, string>();
  const dir = nodeDetails["directory"]?.output as { result?: { vendors?: DirectoryVendor[] } } | undefined;
  for (const v of dir?.result?.vendors ?? []) {
    out.set(v.vendor_id, cleanVendorName(v.legal_name));
  }
  return out;
}

const NODE_TITLE_MAP: Record<string, string> = {
  directory: "Vendor directory",
  parties: "Project directory",
  need_date: "Schedule need date",
  await_context: "Project inputs",
  project_context: "Scope & budget rules",
  spec: "Parse specification",
  allowances: "Parse allowances",
  hitl_plan: "Approve RFQ list",
  level_bids: "Level all bids",
  recommend: "Recommend vendor",
  hitl_award: "Approve award",
  po_draft: "Draft purchase order",
  window: "Overdue window",
  late: "Find late submittals",
  hitl_followups: "Approve follow-ups",
  chase: "Send follow-up emails",
  report: "Submittal summary",
};

export function humanNodeTitle(nodeOrId: DagNode | string, vendors?: Map<string, string>): string {
  const id = typeof nodeOrId === "string" ? nodeOrId : nodeOrId.node_id;
  if (NODE_TITLE_MAP[id]) return NODE_TITLE_MAP[id];
  const parts = id.split(":");
  if (parts.length === 2) {
    const [prefix, target] = parts;
    const shortVendor = vendors?.get(target) ? `${target} (${vendors.get(target)!.split(" ")[0]})` : target;
    if (prefix === "rfq_send") return `Send RFQ · ${shortVendor}`;
    if (prefix === "await_quote") return `Receive quote · ${shortVendor}`;
    if (prefix === "quote") return `Evaluate quote · ${shortVendor}`;
    if (prefix === "schedule_risk") return `Schedule risk · ${shortVendor}`;
  }
  return id.replace(/[_:]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const NODE_TYPE_LABELS: Record<string, string> = {
  "mcp.call": "Tool lookup",
  "wait.event": "Wait for event",
  "hitl.approval": "Human approval",
  "email.rfq": "Send RFQ email",
  "procurement.context": "Project rules",
  "procurement.quote": "Quote & spec check",
  "procurement.forecast": "Delivery forecast",
  "decide.recommend": "Award decision",
  "procurement.award_approval": "Award approval",
  "procurement.po_draft": "ERP PO draft",
  "submittals.context": "Date window",
  "submittals.select": "Overdue check",
  "submittals.approval": "Email approval",
  "submittals.chase": "Send follow-ups",
  "submittals.report": "Status report",
};

export function humanNodeType(nodeType: string): string {
  return NODE_TYPE_LABELS[nodeType] ?? nodeType;
}

export function humanNodeStatus(status: NodeStatus): string {
  switch (status) {
    case "SUCCEEDED": return "Done";
    case "RUNNING": return "Running";
    case "READY": return "Queued";
    case "WAITING": return "Waiting";
    case "PENDING": return "Pending";
    case "STALE": return "Re-running";
    case "FAILED": return "Failed";
    case "SATISFIED": return "Satisfied";
    case "SKIPPED": return "Skipped";
    case "CANCELLED": return "Cancelled";
  }
}

export function humanJobStatus(status: string, hasStale: boolean, live: boolean, reachable: boolean): { label: string; styleStatus: string } {
  if (!reachable) return { label: "Offline", styleStatus: "FAILED" };
  if (hasStale) return { label: "Re-planning", styleStatus: "STALE" };
  switch (status) {
    case "WAITING_HUMAN": return { label: "Needs approval", styleStatus: "WAITING_HUMAN" };
    case "WAITING_EXTERNAL": return { label: "Waiting on replies", styleStatus: "WAITING_EXTERNAL" };
    case "RUNNING": return { label: live ? "Running" : "Paused", styleStatus: "RUNNING" };
    case "PLANNING": return { label: "Planning", styleStatus: "PLANNING" };
    case "SUCCEEDED": return { label: "Complete", styleStatus: "SUCCEEDED" };
    case "FAILED": return { label: "Failed", styleStatus: "FAILED" };
    case "BUDGET_EXCEEDED": return { label: "Budget cap reached", styleStatus: "BUDGET_EXCEEDED" };
    case "CANCELLED": return { label: "Cancelled", styleStatus: "CANCELLED" };
    default: return { label: status, styleStatus: status };
  }
}

export function humanReason(reason: string, compact = false): string {
  if (reason.startsWith("p80_late:")) {
    const [, span] = reason.split(":");
    const [p80, need] = (span ?? "").split(">");
    if (compact) return "Late P80 delivery";
    if (p80 && need) return `P80 delivery ${formatDateShort(p80)} misses ${formatDateShort(need)} need date`;
    return "Misses schedule need date (P80)";
  }
  if (reason.startsWith("critical_non_compliance:")) {
    const req = reason.split(":")[1];
    return compact ? `Failed spec ${req}` : `Fails critical spec requirement ${req}`;
  }
  if (reason.startsWith("unverifiable:")) {
    const req = reason.split(":")[1] ?? "";
    return compact ? `Unverified ${req}`.trim() : `Unverified spec requirement ${req}`.trim();
  }
  if (reason.startsWith("excluded:")) {
    const why = reason.slice("excluded:".length);
    return why === "NO_BID" ? "Declined to bid" : `Excluded (${why.toLowerCase().replace(/_/g, " ")})`;
  }
  if (reason.startsWith("over_cap:")) {
    return compact ? "Over budget" : "Exceeds package budget cap";
  }
  if (reason === "no_compliance_result") return "Missing spec check";
  if (reason === "no_schedule_result") return "Missing schedule forecast";
  return reason.replace(/[_:]+/g, " ");
}

export function humanSourceLabel(c: Citation, vendors?: Map<string, string>): string {
  const logical = c.artifact?.logical_name;
  const rev = c.artifact?.revision;
  if (logical === "specification") return `Project specification${rev ? ` (Rev ${rev})` : ""}`;
  if (logical === "allowances") return `Allowances workbook${rev ? ` (Rev ${rev})` : ""}`;
  if (logical?.startsWith("quote:")) {
    const vid = logical.slice("quote:".length);
    const name = vendors?.get(vid);
    return `${name ? `${name} (${vid})` : vid} quote${rev ? ` · Rev ${rev}` : ""}`;
  }
  const raw = c.source_label ?? "";
  if (raw.startsWith("quote:")) {
    const m = /^quote:(\S+)(?:\s+rev\s+(\S+))?/i.exec(raw);
    if (m) {
      const vid = m[1];
      const name = vendors?.get(vid);
      return `${name ? `${name} (${vid})` : vid} quote${m[2] ? ` · Rev ${m[2]}` : ""}`;
    }
  }
  if (raw.startsWith("output of ")) {
    const nid = raw.slice("output of ".length).trim();
    if (nid.startsWith("quote:")) {
      const vid = nid.slice("quote:".length);
      const name = vendors?.get(vid);
      return `${name ? `${name} (${vid})` : vid} quote`;
    }
    return humanNodeTitle(nid, vendors);
  }
  if (raw.startsWith("schedule:")) {
    return `Schedule milestone ${raw.slice("schedule:".length)}`;
  }
  if (raw) return raw;
  const quoteNode = c.node_ids?.find((n) => n.startsWith("quote:"));
  if (quoteNode) {
    const vid = quoteNode.slice("quote:".length);
    return `${vendors?.get(vid) ?? vid} quote`;
  }
  return c.artifact_id.slice(0, 14);
}

export function humanAnchorLabel(c: Citation): string {
  const bits: string[] = [];
  if (c.page) bits.push(`p. ${c.page}`);
  if (c.sheet_cell) bits.push(c.sheet_cell);
  if (c.anchor_type === "PDF_TABLE_CELL") bits.push("Table cell");
  else if (c.anchor_type === "XLSX_CELL") bits.push("Spreadsheet");
  else if (c.anchor_type === "SCHEDULE_TASK") bits.push("Schedule");
  else if (c.anchor_type === "EMAIL_SPAN") bits.push("Email");
  return bits.join(" · ") || c.anchor_type;
}

export const KEY_MILESTONE_EVENTS = new Set([
  "JOB_CREATED",
  "PLAN_COMPILED",
  "EXTERNAL_EVENT_RECEIVED",
  "ARTIFACT_INGESTED",
  "HITL_OPENED",
  "HITL_RESOLVED",
  "NODE_INVALIDATED",
  "SIDE_EFFECT_COMMITTED",
  "NODE_FAILED",
  "JOB_SUCCEEDED",
  "JOB_FAILED",
  "JOB_STEERED",
]);

const EVENT_LABELS: Record<string, string> = {
  JOB_CREATED: "Job created",
  PLAN_COMPILED: "Plan built",
  EXTERNAL_EVENT_RECEIVED: "External update arrived",
  ARTIFACT_INGESTED: "Document recorded",
  HITL_OPENED: "Approval requested",
  HITL_RESOLVED: "Approval updated",
  NODE_INVALIDATED: "Step invalidated for re-run",
  SIDE_EFFECT_PREPARED: "External action prepared",
  SIDE_EFFECT_COMMITTED: "External action committed",
  NODE_FAILED: "Step failed",
  NODE_SUCCEEDED: "Step completed",
  NODE_STARTED: "Step started",
  NODE_READY: "Step queued",
  NODE_WAITING: "Step waiting",
  NODE_WOKEN: "Step resumed",
  JOB_SUCCEEDED: "Job completed",
  JOB_FAILED: "Job failed",
  JOB_STEERED: "Job steered",
};

export function humanEventType(evType: string): string {
  return EVENT_LABELS[evType] ?? evType.toLowerCase().replace(/_/g, " ");
}

export function formatEventSummary(ev: EventRow, vendors?: Map<string, string>): string {
  if (ev.event_type === "ARTIFACT_INGESTED") {
    const name = String(ev.payload.logical_name ?? "artifact");
    const rev = ev.payload.revision ? ` Rev ${String(ev.payload.revision)}` : "";
    return `${name}${rev}`;
  }
  if (ev.event_type === "EXTERNAL_EVENT_RECEIVED") {
    return String(ev.payload.event_kind ?? ev.actor.replace(/^external:/, ""));
  }
  if (ev.event_type === "HITL_RESOLVED") {
    const proj = (ev.payload._proj as { resolution?: { decision?: string }; status?: string }[] | undefined)?.[0];
    const who = ev.actor.replace(/^human:/, "");
    const status = proj?.status ?? proj?.resolution?.decision ?? "resolved";
    return `${ev.node_id ? humanNodeTitle(ev.node_id, vendors) : "Ticket"} · ${status.toLowerCase()} by ${who}`;
  }
  if (ev.event_type === "SIDE_EFFECT_COMMITTED" || ev.event_type === "SIDE_EFFECT_PREPARED") {
    return ev.node_id ? humanNodeTitle(ev.node_id, vendors) : "External connector";
  }
  return ev.node_id ? humanNodeTitle(ev.node_id, vendors) : "";
}

export interface ReplanSummary {
  causeSeq: number;
  triggerLabel: string;
  rerunNodeIds: Set<string>;
  rerunCount: number;
  cachedCount: number;
  staleNowCount: number;
  prevVendor: string | null;
  prevRev: string | null;
  prevTotal: number | null;
  nextVendor: string | null;
  nextRev: string | null;
  nextTotal: number | null;
  awardFlipped: boolean;
  savingsUsd: number | null;
  supersededTicket: Ticket | null;
}

export function analyzeReplan(
  dag: Dag | null,
  events: EventRow[],
  tickets: Ticket[],
  nodeDetails: Record<string, NodeDetail>,
): ReplanSummary | null {
  const invalidations = events.filter((e) => e.event_type === "NODE_INVALIDATED");
  if (invalidations.length === 0) return null;

  const waves = new Map<number, EventRow[]>();
  for (const ev of invalidations) {
    const causeSeq = typeof ev.payload.cause_seq === "number" ? ev.payload.cause_seq : ev.seq;
    waves.set(causeSeq, [...(waves.get(causeSeq) ?? []), ev]);
  }
  const latestCause = Math.max(...waves.keys());
  const wave = waves.get(latestCause) ?? [];
  const rerunNodeIds = new Set(wave.map((e) => e.node_id).filter((id): id is string => Boolean(id)));
  const totalNodes = dag?.nodes.length ?? rerunNodeIds.size;
  const rerunCount = rerunNodeIds.size;
  const cachedCount = Math.max(0, totalNodes - rerunCount);
  const staleNowCount = dag?.nodes.filter((n) => n.status === "STALE").length ?? 0;

  const supersededAwards = tickets
    .filter((t) => t.node_id === "hitl_award" && t.status === "SUPERSEDED")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const supersededTicket = supersededAwards[0] ?? null;
  const prevRec = supersededTicket?.proposed_diff as RecommendationOutput | undefined;

  const recOut = nodeDetails["recommend"]?.output as RecommendationOutput | undefined;
  const activeAward = tickets
    .filter((t) => t.node_id === "hitl_award" && t.status !== "SUPERSEDED")
    .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const nextRec = recOut ?? (activeAward?.proposed_diff as RecommendationOutput | undefined);

  const prevVendor = prevRec?.recommended_vendor ?? null;
  const prevRev = prevRec?.recommended_rev ?? null;
  const prevTotal = prevRec?.recommended_total_usd ?? null;
  const nextVendor = nextRec?.recommended_vendor ?? null;
  const nextRev = nextRec?.recommended_rev ?? null;
  const nextTotal = nextRec?.recommended_total_usd ?? null;

  const artifactNearCause = events.find(
    (e) => e.event_type === "ARTIFACT_INGESTED" && e.seq >= latestCause - 2 && e.seq <= latestCause + 6,
  );
  const triggerEvent = events.find((e) => e.seq === latestCause);
  const causePairs = (wave[0]?.payload.cause as [string, string][] | undefined) ?? [];
  const artCause = causePairs.find(([kind]) => kind === "ARTIFACT")?.[1];

  let triggerLabel = "New evidence arrived";
  if (artifactNearCause) {
    const logical = String(artifactNearCause.payload.logical_name ?? "update");
    const rev = artifactNearCause.payload.revision ? ` Rev ${String(artifactNearCause.payload.revision)}` : "";
    const label = logical.startsWith("quote:") ? logical.slice("quote:".length) : logical;
    triggerLabel = `${label}${rev} arrived`;
  } else if (artCause) {
    const label = artCause.startsWith("quote:") ? artCause.slice("quote:".length) : artCause;
    const rev = nextVendor === label && nextRev ? ` Rev ${nextRev}` : "";
    triggerLabel = `${label}${rev} arrived`;
  } else if (triggerEvent?.event_type === "JOB_STEERED") {
    triggerLabel = "Goal steering applied";
  }

  const awardFlipped = Boolean(
    prevVendor && nextVendor && (prevVendor !== nextVendor || prevRev !== nextRev || prevTotal !== nextTotal),
  );
  const savingsUsd = prevTotal !== null && nextTotal !== null ? prevTotal - nextTotal : null;

  return {
    causeSeq: latestCause,
    triggerLabel,
    rerunNodeIds,
    rerunCount,
    cachedCount,
    staleNowCount,
    prevVendor,
    prevRev,
    prevTotal,
    nextVendor,
    nextRev,
    nextTotal,
    awardFlipped,
    savingsUsd,
    supersededTicket,
  };
}

export interface ExecutiveSummary {
  kind: "procurement" | "submittals" | "generic";
  title: string;
  metadataChips: string[];
  statusLabel: string;
  statusStyle: string;
  openTicket: Ticket | null;
  recommendation: RecommendationOutput | null;
  recommendedSchedule: ScheduleForecastOutput | null;
  poDraft: PoDraftOutput | null;
  needDate: string | null;
  budgetCapUsd: number | null;
  submittals: SubmittalReportOutput | null;
  submittalLate: SubmittalLateOutput | null;
  emailsSentCount: number;
  vendors: Map<string, string>;
  nodeProgress: { done: number; total: number };
}

export function buildExecutiveSummary(
  job: Job | null,
  dag: Dag | null,
  tickets: Ticket[],
  ledger: LedgerEntry[],
  nodeDetails: Record<string, NodeDetail>,
  live: boolean,
  reachable: boolean,
): ExecutiveSummary | null {
  if (!job) return null;
  const vendors = vendorNameMap(nodeDetails);
  const hasStale = (dag?.nodes.some((n) => n.status === "STALE") ?? false);
  const { label: statusLabel, styleStatus: statusStyle } = humanJobStatus(job.status, hasStale, live, reachable);
  const openTicket = tickets.find((t) => t.status === "OPEN") ?? null;

  const done = dag?.nodes.filter((n) => n.status === "SUCCEEDED" || n.status === "SATISFIED").length ?? 0;
  const total = dag?.nodes.length ?? 0;

  const spec = job.goal_spec ?? {};
  const pkgId = typeof spec.package_id === "string" ? spec.package_id : null;
  const specSec = typeof spec.spec_section === "string" ? spec.spec_section : null;
  const budgetCapUsd = typeof spec.budget_cap_usd === "number" ? spec.budget_cap_usd : null;

  const needOut = nodeDetails["need_date"]?.output as { result?: { need_date?: string } } | undefined;
  const needDate = needOut?.result?.need_date ?? null;

  const recommendation = (nodeDetails["recommend"]?.output as RecommendationOutput | undefined)
    ?? (openTicket?.node_id === "hitl_award" ? (openTicket.proposed_diff as RecommendationOutput | undefined) : undefined)
    ?? null;
  const recVendor = recommendation?.recommended_vendor ?? null;
  const recommendedSchedule = recVendor
    ? ((nodeDetails[`schedule_risk:${recVendor}`]?.output as ScheduleForecastOutput | undefined) ?? null)
    : null;
  const poDraft = (nodeDetails["po_draft"]?.output as PoDraftOutput | undefined) ?? null;

  const submittals = (nodeDetails["report"]?.output as SubmittalReportOutput | undefined) ?? null;
  const submittalLate = (nodeDetails["late"]?.output as SubmittalLateOutput | undefined) ?? null;
  const emailsSentCount = ledger.filter((l) => l.connector === "email" && l.status === "COMMITTED").length;

  const kind = job.job_type === "procure_package"
    ? "procurement"
    : job.job_type === "chase_late_submittals"
      ? "submittals"
      : "generic";

  const metadataChips: string[] = [];
  if (pkgId) metadataChips.push(`Package ${pkgId}`);
  if (specSec) metadataChips.push(`Spec ${specSec}`);
  if (kind === "procurement") {
    if (needDate) metadataChips.push(`Need date ${formatDateShort(needDate)}`);
    if (budgetCapUsd) metadataChips.push(`Cap ${formatUsdCompact(budgetCapUsd)}`);
  } else if (kind === "submittals") {
    const asOf = submittals?.as_of_date ?? submittalLate?.as_of_date;
    const days = submittals?.overdue_days ?? submittalLate?.overdue_days;
    if (asOf) metadataChips.push(`As of ${formatDateShort(asOf)}`);
    if (days !== undefined) metadataChips.push(`Overdue >${days} days`);
  }

  return {
    kind,
    title: job.goal_text,
    metadataChips,
    statusLabel,
    statusStyle,
    openTicket,
    recommendation,
    recommendedSchedule,
    poDraft,
    needDate,
    budgetCapUsd,
    submittals,
    submittalLate,
    emailsSentCount,
    vendors,
    nodeProgress: { done, total },
  };
}

export function buildVendorRows(
  recommendation: RecommendationOutput | null,
  nodeDetails: Record<string, NodeDetail>,
  vendors: Map<string, string>,
): {
  vendorId: string;
  vendorName: string;
  shortVendorName: string;
  rev: string;
  leveledTotal: number | null;
  p80Date: string | null;
  floatDays: number | null;
  recommended: boolean;
  eligible: boolean;
  statusText: string;
  compactStatusText: string;
  tone: "ok" | "warn" | "bad" | "muted";
}[] {
  const rows: {
    vendorId: string;
    vendorName: string;
    shortVendorName: string;
    rev: string;
    leveledTotal: number | null;
    p80Date: string | null;
    floatDays: number | null;
    recommended: boolean;
    eligible: boolean;
    statusText: string;
    compactStatusText: string;
    tone: "ok" | "warn" | "bad" | "muted";
  }[] = [];

  const seen = new Set<string>();
  for (const v of recommendation?.verdicts ?? []) {
    seen.add(v.vendor_id);
    const sched = nodeDetails[`schedule_risk:${v.vendor_id}`]?.output as ScheduleForecastOutput | undefined;
    const p80 = sched?.schedule?.dates?.P80 ?? null;
    const floatDays = sched?.schedule?.float_at_p80_days ?? null;
    const isRec = recommendation?.recommended_vendor === v.vendor_id && v.eligible;
    const name = vendors.get(v.vendor_id);
    const shortName = shortCompanyName(name);
    rows.push({
      vendorId: v.vendor_id,
      vendorName: name ? `${v.vendor_id} · ${name}` : v.vendor_id,
      shortVendorName: shortName ? `${v.vendor_id} · ${shortName}` : v.vendor_id,
      rev: v.rev,
      leveledTotal: v.leveled_total,
      p80Date: p80,
      floatDays,
      recommended: isRec,
      eligible: v.eligible,
      statusText: isRec
        ? "Recommended"
        : v.eligible
          ? "Eligible"
          : v.reasons.map((r) => humanReason(r, false)).join("; "),
      compactStatusText: isRec
        ? "Recommended"
        : v.eligible
          ? "Eligible"
          : v.reasons.map((r) => humanReason(r, true)).join("; "),
      tone: isRec ? "ok" : v.eligible ? "muted" : "warn",
    });
  }

  for (const [nid, detail] of Object.entries(nodeDetails)) {
    if (!nid.startsWith("schedule_risk:")) continue;
    const vid = nid.slice("schedule_risk:".length);
    if (seen.has(vid)) continue;
    const out = detail.output as ScheduleForecastOutput | undefined;
    if (out?.disposition === "NO_BID") {
      const name = vendors.get(vid);
      const shortName = shortCompanyName(name);
      rows.push({
        vendorId: vid,
        vendorName: name ? `${vid} · ${name}` : vid,
        shortVendorName: shortName ? `${vid} · ${shortName}` : vid,
        rev: "-",
        leveledTotal: null,
        p80Date: null,
        floatDays: null,
        recommended: false,
        eligible: false,
        statusText: "Declined to bid (No bid)",
        compactStatusText: "No bid",
        tone: "muted",
      });
    }
  }

  return rows;
}
