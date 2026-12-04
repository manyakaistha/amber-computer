import { useState } from "react";
import type { ReactNode } from "react";

export function StatusPill({ status }: { status: string }) {
  return (
    <span className={`pill st-${status}`}>
      {{
        WAITING_HUMAN: "Needs decision",
        WAITING_EXTERNAL: "Waiting for replies",
        SUCCEEDED: "Workflow finished",
        RUNNING: "In progress",
        PREPARED: "Prepared",
        UNKNOWN_OUTCOME: "Outcome unknown",
      }[status] ?? humanize(status)}
    </span>
  );
}

export function Json({
  value,
  collapsed = false,
}: {
  value: unknown;
  collapsed?: boolean;
}) {
  const [open, setOpen] = useState(!collapsed);
  const text = JSON.stringify(value, null, 2) ?? "null";
  return (
    <div className="json">
      <button
        className="btn ghost small"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        {open ? "Hide JSON" : "Show JSON"}
      </button>
      {open && (
        <pre className="mono">
          {text.length > 12000
            ? `${text.slice(0, 12000)}\n… (${text.length - 12000} more characters)`
            : text}
        </pre>
      )}
    </div>
  );
}

export function Panel({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel">
      <header className="panel-head">
        <h2>{title}</h2>
        <div className="row">{aside}</div>
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}

export const usd = (v: number | null | undefined, digits = 4) =>
  v === null || v === undefined ? "-" : `$${v.toFixed(digits)}`;
const workspaceDateTime = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});
const workspaceCalendarDate = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
export const workspaceTime = (isoOrMs: string | number) => {
  const parsed = new Date(isoOrMs);
  return Number.isNaN(parsed.getTime()) ? String(isoOrMs) : workspaceDateTime.format(parsed);
};
export const workspaceDate = (value?: string | null) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    return "Not provided";
  }
  return workspaceCalendarDate.format(new Date(`${value}T00:00:00Z`));
};
export const shortTime = workspaceTime;

export const shortId = (id: string, n = 10) =>
  id.length > n + 4 ? `${id.slice(0, n)}…${id.slice(-4)}` : id;

export function humanize(value: string) {
  const words = value.toLowerCase().replace(/[_.]/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const money = (value: number | null | undefined) =>
  value == null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
        minimumFractionDigits: 0,
      }).format(value);

const STEP_LABELS: Record<string, string> = {
  await_context: "Collect project inputs",
  directory: "Find qualified vendors",
  need_date: "Get required delivery date",
  allowances: "Read pricing allowances",
  spec: "Read specification",
  project_context: "Check project requirements",
  hitl_plan: "Review quote requests",
  rfq_send: "Send quote request",
  await_quote: "Wait for quote",
  quote: "Review vendor quote",
  schedule_risk: "Forecast delivery",
  level_bids: "Compare adjusted bids",
  recommend: "Recommend supplier",
  hitl_award: "Review award",
  po_draft: "Draft purchase order",
  late: "Find late submittals",
  parties: "Find responsible contacts",
  window: "Check follow-up window",
  hitl_followups: "Review follow-ups",
  chase: "Send follow-ups",
  report: "Summarize follow-ups",
};

export function stepLabel(id: string) {
  const [key, ...suffix] = id.split(":");
  return [STEP_LABELS[key] ?? humanize(key), ...suffix].join(" · ");
}

export const STEP_STATUS: Record<string, string> = {
  SUCCEEDED: "Done",
  SATISFIED: "Reused",
  STALE: "Needs recheck",
  WAITING: "Waiting",
  READY: "Queued",
  RUNNING: "Running",
  PENDING: "Upcoming",
  SKIPPED: "Skipped",
  CANCELLED: "Cancelled",
  FAILED: "Failed",
};
