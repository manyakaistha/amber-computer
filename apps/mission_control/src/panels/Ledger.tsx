import { useEffect, useMemo, useRef, useState } from "react";
import type { EventRow, LedgerEntry, NodeDetail } from "../types";
import {
  formatEventSummary,
  humanEventType,
  humanNodeTitle,
  KEY_MILESTONE_EVENTS,
  vendorNameMap,
} from "../summary";
import { Json, Panel, StatusPill, TechnicalDetails, shortId, shortTime } from "../ui";

const STATUS_CLASS: Record<string, string> = {
  COMMITTED: "SUCCEEDED",
  PREPARED: "WAITING",
  FAILED: "FAILED",
  COMPENSATED: "STALE",
};

const LEDGER_STATUS_LABEL: Record<string, string> = {
  COMMITTED: "Committed",
  PREPARED: "Prepared",
  FAILED: "Failed",
  COMPENSATED: "Rolled back",
};

function ledgerActionLabel(l: LedgerEntry, vendors: Map<string, string>): string {
  if (l.connector === "erp" && l.action === "create_po_draft") return "Create ERP purchase order draft";
  if (l.connector === "email") {
    if (l.node_id.startsWith("rfq_send:")) {
      const vid = l.node_id.slice("rfq_send:".length);
      const name = vendors.get(vid);
      return `Send RFQ email · ${name ? `${vid} (${name})` : vid}`;
    }
    if (l.node_id === "chase") return "Send late-submittal follow-ups";
    return `Send email · ${humanNodeTitle(l.node_id, vendors)}`;
  }
  return `${l.connector}.${l.action}`;
}

export function LedgerPanel({
  ledger,
  events,
  nodeDetails = {},
}: {
  ledger: LedgerEntry[];
  events: EventRow[];
  nodeDetails?: Record<string, NodeDetail>;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const [mode, setMode] = useState<"milestones" | "all">("milestones");
  const list = useRef<HTMLOListElement>(null);

  const vendors = useMemo(() => vendorNameMap(nodeDetails), [nodeDetails]);
  const shownEvents = useMemo(
    () => (mode === "milestones" ? events.filter((e) => KEY_MILESTONE_EVENTS.has(e.event_type)) : events),
    [events, mode],
  );

  useEffect(() => {
    if (follow && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [shownEvents.length, follow]);

  return (
    <div className="two-col">
      <Panel
        title="Side-effect ledger"
        aside={<span className="muted num">{ledger.length} external actions</span>}
      >
        <p className="muted small-text" style={{ marginTop: 0 }}>
          Every email and ERP draft is recorded before execution and guarded by a unique idempotency key so crash restarts never duplicate sends.
        </p>
        <table className="grid ledger-table">
          <thead>
            <tr>
              <th>Action</th>
              <th>Mode</th>
              <th>Status</th>
              <th>Reference</th>
              <th>Key</th>
            </tr>
          </thead>
          <tbody>
            {ledger.map((l) => (
              <tr key={l.idem_key}>
                <td>
                  <div>{ledgerActionLabel(l, vendors)}</div>
                  <div className="muted mono small-text">{l.node_id}</div>
                </td>
                <td>
                  <span className="mode-tag">{l.mode === "DRAFT" ? "ERP Draft" : "Sent"}</span>
                </td>
                <td>
                  <StatusPill
                    status={STATUS_CLASS[l.status] ?? "PENDING"}
                    label={LEDGER_STATUS_LABEL[l.status] ?? l.status}
                  />
                </td>
                <td className="mono clip" title={l.external_ref ?? ""}>{l.external_ref ?? "-"}</td>
                <td className="mono nowrap" title={l.idem_key}>{shortId(l.idem_key, 8)}</td>
              </tr>
            ))}
            {ledger.length === 0 && (
              <tr>
                <td colSpan={5} className="empty">No external side effects yet. Nothing has left the system.</td>
              </tr>
            )}
          </tbody>
        </table>
      </Panel>

      <Panel
        title="Event timeline"
        aside={
          <>
            <div className="seg" role="group" aria-label="Event filter">
              <button
                type="button"
                className={`btn small${mode === "milestones" ? " on" : ""}`}
                onClick={() => setMode("milestones")}
              >
                Key milestones
              </button>
              <button
                type="button"
                className={`btn small${mode === "all" ? " on" : ""}`}
                onClick={() => setMode("all")}
              >
                All ({events.length})
              </button>
            </div>
            <label className="check-inline">
              <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Follow latest
            </label>
          </>
        }
      >
        <ol className="timeline" ref={list}>
          {shownEvents.map((e) => {
            const summary = formatEventSummary(e, vendors);
            const actor = e.actor.replace(/^(human|external):/, "");
            return (
              <li key={e.seq} className={`ev ev-${e.event_type}`}>
                <button
                  type="button"
                  className="ev-row"
                  onClick={() => setOpen(open === e.seq ? null : e.seq)}
                  aria-expanded={open === e.seq}
                >
                  <span className="num seq">#{e.seq}</span>
                  <span className="ev-type">{humanEventType(e.event_type)}</span>
                  <span className="clip muted" title={summary}>{summary}</span>
                  <span className="muted small-text">{actor}</span>
                  <time className="muted num small-text">{shortTime(e.created_at)}</time>
                </button>
                {open === e.seq && (
                  <div className="ev-detail">
                    <TechnicalDetails summary={`Raw event · ${e.event_type}`} defaultOpen>
                      <Json value={e.payload} />
                    </TechnicalDetails>
                  </div>
                )}
              </li>
            );
          })}
          {shownEvents.length === 0 && <li className="empty">No events recorded yet.</li>}
        </ol>
      </Panel>
    </div>
  );
}
