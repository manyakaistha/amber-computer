// Plain-language job facts derived only from server Job records (no UI constants, no invented progress).
import type { Job } from "../types";
import { humanize } from "../ui";

const TITLES: Record<string, string> = { procure_package: "Procurement", chase_late_submittals: "Chase late submittals" };

/** Stable, human job names ("Job #1 · Procurement"), unchanged from the previous switcher labels. */
export function jobLabels(jobs: Job[]): Map<string, string> {
  const seen = new Map<string, number>();
  const labels = new Map<string, string>();
  for (const j of jobs) {
    const kind = j.job_type ?? "job";
    const n = (seen.get(kind) ?? 0) + 1;
    seen.set(kind, n);
    const num = kind === "procure_package" ? 1 : kind === "chase_late_submittals" ? 2 : null;
    labels.set(j.job_id, `${num ? `Job #${num}` : "Job"} · ${TITLES[kind] ?? humanize(kind)}${n > 1 ? ` (${n})` : ""}`);
  }
  return labels;
}

const STATUS_TEXT: Record<string, string> = {
  CREATED: "Planning", PLANNING: "Planning", RUNNING: "Running", WAITING_HUMAN: "Needs decision",
  WAITING_EXTERNAL: "Waiting for replies", SUCCEEDED: "Workflow complete", FAILED: "Failed", CANCELLED: "Cancelled",
  BUDGET_EXCEEDED: "Over budget",
};

export function needsYou(job: Job) { return job.open_hitl > 0 || job.status === "WAITING_HUMAN"; }
export function isFinished(job: Job) { return ["SUCCEEDED", "CANCELLED"].includes(job.status); }
export function isBlocked(job: Job) { return ["FAILED", "BUDGET_EXCEEDED"].includes(job.status); }

/** Status text plus the existing `.pill st-*` class key (color always has this text twin). */
export function jobStatus(job: Job): { text: string; cls: string } {
  if (job.open_hitl > 0 && job.status !== "WAITING_HUMAN") return { text: "Needs decision", cls: "WAITING_HUMAN" };
  return { text: STATUS_TEXT[job.status] ?? humanize(job.status), cls: job.status };
}

/** What happens next, derived from status and open decision count (the API has no next-event field yet). */
export function nextEvent(job: Job): string {
  if (job.open_hitl > 0) return `${job.open_hitl} decision${job.open_hitl === 1 ? "" : "s"} waiting for you`;
  switch (job.status) {
    case "WAITING_HUMAN": return "A decision is waiting for you";
    case "WAITING_EXTERNAL": return "Waiting for outside replies";
    case "CREATED": case "PLANNING": return "Amber is building the plan";
    case "RUNNING": return "Amber is working through steps";
    case "SUCCEEDED": return "Nothing further: job complete";
    case "FAILED": return "Inspect the failed step";
    case "BUDGET_EXCEEDED": return "Raise the model budget or stop the job";
    case "CANCELLED": return "Nothing further: job cancelled";
    default: return "Not reported";
  }
}

export function stepProgress(job: Job): { done: number; total: number } {
  const counts = job.node_counts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const done = (counts.SUCCEEDED ?? 0) + (counts.SATISFIED ?? 0) + (counts.SKIPPED ?? 0);
  return { done, total };
}

export function relativeTime(iso: string, now = Date.now()): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const s = Math.round((now - t) / 1000);
  if (s < 0) return new Date(t).toLocaleString();
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 14 ? `${d} d ago` : new Date(t).toLocaleDateString();
}

/** Deterministic order: needs-you first, then most recently updated, then id. */
export function sortJobs(jobs: Job[]): Job[] {
  return [...jobs].sort((a, b) =>
    Number(needsYou(b)) - Number(needsYou(a)) || b.updated_at.localeCompare(a.updated_at) || a.job_id.localeCompare(b.job_id));
}
