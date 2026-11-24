import { useEffect, useRef, useState } from "react";
import type { EventRow, LedgerEntry } from "../types";
import { Json, Panel, shortId, shortTime } from "../ui";

const STATUS_CLASS: Record<string, string> = { COMMITTED: "SUCCEEDED", PREPARED: "WAITING", FAILED: "FAILED", COMPENSATED: "STALE" };

export function LedgerPanel({ ledger, events }: { ledger: LedgerEntry[]; events: EventRow[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [follow, setFollow] = useState(true);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (follow && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [events.length, follow]);

  return (
    <div className="two-col">
      <Panel title="Side-effect ledger" aside={<span className="muted num">{ledger.length} entries</span>}>
        <table className="grid">
          <thead><tr><th>action</th><th>node</th><th>status</th><th>external ref</th><th>key</th></tr></thead>
          <tbody>
            {ledger.map((l) => (
              <tr key={l.idem_key}>
                <td>{l.connector}.{l.action}{l.mode === "DRAFT" ? " (draft)" : ""}</td>
                <td className="mono clip" title={l.node_id}>{l.node_id}</td>
                <td><span className={`pill st-${STATUS_CLASS[l.status] ?? "PENDING"}`}>{l.status}</span></td>
                <td className="mono clip" title={l.external_ref ?? ""}>{l.external_ref ?? "-"}</td>
                <td className="mono" title={l.idem_key}>{shortId(l.idem_key, 8)}</td>
              </tr>
            ))}
            {ledger.length === 0 && <tr><td colSpan={5} className="empty">No external side effects yet. Nothing has been sent.</td></tr>}
          </tbody>
        </table>
      </Panel>
      <Panel title="Event timeline" aside={
        <label className="check-inline"><input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} /> Follow latest</label>}>
        <ol className="timeline" ref={list}>
          {events.map((e) => (
            <li key={e.seq} className={`ev ev-${e.event_type}`}>
              <button className="ev-row" onClick={() => setOpen(open === e.seq ? null : e.seq)} aria-expanded={open === e.seq}>
                <span className="num seq">#{e.seq}</span>
                <span className="ev-type">{e.event_type}</span>
                <span className="mono clip">{e.node_id ?? ""}</span>
                <span className="muted">{e.actor}</span>
                <time className="muted num">{shortTime(e.created_at)}</time>
              </button>
              {open === e.seq && <Json value={e.payload} />}
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
