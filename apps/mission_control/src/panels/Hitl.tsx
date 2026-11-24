import { useState } from "react";
import { api } from "../api";
import type { Envelope, Ticket } from "../types";
import { Json, Panel, shortTime } from "../ui";

type Outcome = { ticket: string; env: Envelope };

function Banner({ o, onClose }: { o: Outcome; onClose: () => void }) {
  const code = o.env.error?.code;
  const stale = code === "STALE_NONCE";
  const ok = o.env.status !== "ERROR";
  return (
    <div className={`banner ${stale ? "banner-stale" : ok ? "banner-ok" : "banner-err"}`} role="alert">
      <div>
        <b>{stale ? "STALE_NONCE: refused by the engine" : ok ? "Decision recorded" : code}</b>
        <div className="mono small-text">
          {stale
            ? `Ticket ${o.ticket.slice(0, 18)} was superseded by newer evidence. Its nonce is no longer valid; nothing was approved or sent. ${o.env.error?.message ?? ""}`
            : ok ? JSON.stringify(o.env.result) : o.env.error?.message}
        </div>
      </div>
      <button className="btn ghost small" onClick={onClose}>Dismiss</button>
    </div>
  );
}

export function HitlPanel({ jobId, tickets, onChanged }: { jobId: string; tickets: Ticket[]; onChanged: () => void }) {
  const [who, setWho] = useState("mission-control");
  const [busy, setBusy] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [instruction, setInstruction] = useState("");
  const [steerOut, setSteerOut] = useState<Envelope | null>(null);

  const decide = async (t: Ticket, decision: "approve" | "reject") => {
    setBusy(t.hitl_id + decision);
    try {
      const env = await api.resolve(t.hitl_id, { decision_nonce: t.decision_nonce, decision, resolved_by: who });
      setOutcome({ ticket: t.hitl_id, env });
    } finally {
      setBusy(null);
      onChanged();
    }
  };

  const steer = async (confirm: boolean) => {
    setBusy("steer");
    try { setSteerOut(await api.steer(jobId, { instruction, confirm, requested_by: who })); } finally { setBusy(null); onChanged(); }
  };

  const rank = (t: Ticket) => (t.status === "OPEN" ? 0 : t.status === "SUPERSEDED" ? 1 : 2);
  const sorted = [...tickets].sort((a, b) => rank(a) - rank(b) || b.created_at.localeCompare(a.created_at));
  const open = tickets.filter((t) => t.status === "OPEN").length;

  return (
    <Panel title="HITL inbox" aside={<label className="field inline"><span>Acting as</span><input className="glass-field" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Reviewer name" /></label>}>
      {outcome && <Banner o={outcome} onClose={() => setOutcome(null)} />}
      <p className="muted">{open} open · {tickets.filter((t) => t.status === "SUPERSEDED").length} superseded · {tickets.filter((t) => !["OPEN", "SUPERSEDED"].includes(t.status)).length} resolved</p>
      <ul className="tickets">
        {sorted.map((t) => (
          <li key={t.hitl_id} className={`ticket tk-${t.status}`}>
            <header>
              <div>
                <h3>{t.title}</h3>
                <div className="muted mono">{t.trigger_type} · {t.severity} · node {t.node_id} · {shortTime(t.created_at)}</div>
              </div>
              <span className={`pill st-${t.status === "OPEN" ? "WAITING" : t.status === "SUPERSEDED" ? "STALE" : t.status === "REJECTED" ? "FAILED" : "SUCCEEDED"}`}>
                {t.status === "SUPERSEDED" ? "SUPERSEDED · STALE" : t.status}
              </span>
            </header>
            <p>{t.question}</p>
            <div className="mono small-text nonce" title={t.decision_nonce}>
              nonce <b>{t.decision_nonce.slice(0, 12)}</b>{t.status === "SUPERSEDED" ? " (no longer valid)" : t.status === "OPEN" ? " (current)" : ""}
              {t.resolved_by && ` · resolved by ${t.resolved_by} ${t.resolved_at ? shortTime(t.resolved_at) : ""}`}
            </div>
            {(t.status === "OPEN" || t.status === "SUPERSEDED") && (
              <div className="row">
                <button className={t.status === "OPEN" ? "btn primary" : "btn danger"} disabled={busy !== null} onClick={() => void decide(t, "approve")}>
                  {t.status === "OPEN" ? "Approve" : "Approve anyway (will be refused)"}
                </button>
                <button className="btn" disabled={busy !== null} onClick={() => void decide(t, "reject")}>Reject</button>
              </div>
            )}
            {t.proposed_diff != null && <Json value={t.proposed_diff} collapsed />}
          </li>
        ))}
        {tickets.length === 0 && <li className="empty">No tickets for this job.</li>}
      </ul>

      <section className="steer">
        <h3>Steer job</h3>
        <p className="muted">Natural-language change, e.g. "need date moves to 2027-11-15". Preview first; Apply sends confirm=true.</p>
        <textarea className="glass-field" rows={2} value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="Instruction" aria-label="Steering instruction" />
        <div className="row">
          <button className="btn" disabled={!instruction.trim() || busy !== null} onClick={() => void steer(false)}>Preview</button>
          <button className="btn primary" disabled={!instruction.trim() || busy !== null} onClick={() => void steer(true)}>Apply</button>
        </div>
        {steerOut && (steerOut.status === "ERROR"
          ? <p className="error">{steerOut.error?.code}: {steerOut.error?.message}</p>
          : <Json value={steerOut.result} />)}
      </section>
    </Panel>
  );
}
