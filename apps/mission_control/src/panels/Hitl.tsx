import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { humanNodeTitle, vendorNameMap } from "../summary";
import type { Envelope, NodeDetail, RecommendationOutput, Ticket } from "../types";
import { Json, Panel, StatusPill, TechnicalDetails, VendorComparisonTable, shortTime } from "../ui";

type Outcome = { ticket: string; env: Envelope };

function Banner({ o, onClose }: { o: Outcome; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [o]);

  const code = o.env.error?.code;
  const stale = code === "STALE_NONCE";
  const ok = o.env.status !== "ERROR";
  return (
    <div ref={ref} className={`banner ${stale ? "banner-stale" : ok ? "banner-ok" : "banner-err"}`} role="alert">
      <div>
        <strong>{stale ? "Approval refused (STALE_NONCE)" : ok ? "Decision recorded" : code}</strong>
        <div className="small-text" style={{ marginTop: 2 }}>
          {stale
            ? "This approval ticket was superseded by newer evidence. Its approval token is no longer valid, so nothing was approved or sent."
            : ok
              ? "Your decision was accepted and the workflow has resumed."
              : o.env.error?.message}
        </div>
        {!stale && ok && (
          <TechnicalDetails summary="Decision response details">
            <pre className="mono small-text">{JSON.stringify(o.env.result, null, 2)}</pre>
          </TechnicalDetails>
        )}
      </div>
      <button type="button" className="btn ghost small" onClick={onClose}>Dismiss</button>
    </div>
  );
}

interface FollowupMessage {
  party: string;
  to_addrs?: string[];
  subject?: string;
  body_text?: string;
  submittal_ids?: string[];
}

function TicketContext({
  ticket,
  nodeDetails,
  vendors,
}: {
  ticket: Ticket;
  nodeDetails: Record<string, NodeDetail>;
  vendors: Map<string, string>;
}) {
  const diff = ticket.proposed_diff;
  if (!diff || typeof diff !== "object") return null;

  if ("verdicts" in diff && Array.isArray((diff as RecommendationOutput).verdicts)) {
    return (
      <VendorComparisonTable
        recommendation={diff as RecommendationOutput}
        nodeDetails={nodeDetails}
        vendors={vendors}
      />
    );
  }

  if ("messages" in diff && Array.isArray((diff as { messages?: FollowupMessage[] }).messages)) {
    const msgs = (diff as { messages: FollowupMessage[] }).messages;
    return (
      <div className="followup-preview">
        <div className="small-text muted" style={{ marginBottom: 6 }}>Drafted follow-up messages ({msgs.length} parties)</div>
        <ul className="plain followup-list">
          {msgs.map((m) => (
            <li key={m.party} className="followup-item">
              <div className="row wrap" style={{ justifyContent: "space-between" }}>
                <strong>{m.party}</strong>
                <span className="mono small-text muted">{m.to_addrs?.join(", ") || "Manual routing"}</span>
              </div>
              {m.submittal_ids && (
                <div className="small-text muted">Submittals: {m.submittal_ids.join(", ")}</div>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return null;
}

const TICKET_PILL: Record<Ticket["status"], { status: string; label: string }> = {
  OPEN: { status: "WAITING", label: "Needs decision" },
  SUPERSEDED: { status: "STALE", label: "Superseded · Stale" },
  APPROVED: { status: "SUCCEEDED", label: "Approved" },
  REJECTED: { status: "FAILED", label: "Rejected" },
  EDITED: { status: "SUCCEEDED", label: "Edited" },
  EXPIRED: { status: "SKIPPED", label: "Expired" },
  CANCELLED: { status: "CANCELLED", label: "Cancelled" },
};

export function HitlPanel({
  jobId,
  tickets,
  nodeDetails = {},
  actingAs,
  onActingAsChange,
  onChanged,
}: {
  jobId: string;
  tickets: Ticket[];
  nodeDetails?: Record<string, NodeDetail>;
  actingAs?: string;
  onActingAsChange?: (who: string) => void;
  onChanged: () => void;
}) {
  const [localWho, setLocalWho] = useState("mission-control");
  const who = actingAs ?? localWho;
  const setWho = onActingAsChange ?? setLocalWho;

  const [busy, setBusy] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [instruction, setInstruction] = useState("");
  const [steerOut, setSteerOut] = useState<Envelope | null>(null);

  const vendors = useMemo(() => vendorNameMap(nodeDetails), [nodeDetails]);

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
    try {
      setSteerOut(await api.steer(jobId, { instruction, confirm, requested_by: who }));
    } finally {
      setBusy(null);
      onChanged();
    }
  };

  const primaryTickets = useMemo(
    () =>
      tickets
        .filter((t) => t.status !== "SUPERSEDED")
        .sort((a, b) => (a.status === "OPEN" ? -1 : b.status === "OPEN" ? 1 : b.created_at.localeCompare(a.created_at))),
    [tickets],
  );
  const supersededTickets = useMemo(
    () => tickets.filter((t) => t.status === "SUPERSEDED").sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [tickets],
  );

  const openCount = tickets.filter((t) => t.status === "OPEN").length;

  const renderCard = (t: Ticket) => {
    const pill = TICKET_PILL[t.status];
    return (
      <li key={t.hitl_id} className={`ticket tk-${t.status}`}>
        <header>
          <div>
            <h3>{t.title}</h3>
            <div className="muted small-text">
              {humanNodeTitle(t.node_id, vendors)} · {shortTime(t.created_at)}
              {t.resolved_by ? ` · resolved by ${t.resolved_by}${t.resolved_at ? ` at ${shortTime(t.resolved_at)}` : ""}` : ""}
            </div>
          </div>
          <StatusPill status={pill.status} label={pill.label} />
        </header>
        <p>{t.question}</p>

        <TicketContext ticket={t} nodeDetails={nodeDetails} vendors={vendors} />

        {(t.status === "OPEN" || t.status === "SUPERSEDED") && (
          <div className="row wrap">
            <button
              type="button"
              className={t.status === "OPEN" ? "btn primary" : "btn danger"}
              disabled={busy !== null}
              onClick={() => void decide(t, "approve")}
            >
              {t.status === "OPEN" ? "Approve decision" : "Test stale approval (refused by engine)"}
            </button>
            <button type="button" className="btn" disabled={busy !== null} onClick={() => void decide(t, "reject")}>
              Reject
            </button>
          </div>
        )}

        <TechnicalDetails summary="Technical proof (nonce, ticket ID, raw payload)">
          <dl className="kv compact">
            <dt>Ticket ID</dt><dd className="mono">{t.hitl_id}</dd>
            <dt>Trigger</dt><dd className="mono">{t.trigger_type} · {t.severity} · {t.node_id}</dd>
            <dt>Decision nonce</dt>
            <dd className="mono">
              {t.decision_nonce.slice(0, 14)}
              {t.status === "SUPERSEDED" ? " (invalidated)" : t.status === "OPEN" ? " (active)" : ""}
            </dd>
          </dl>
          {t.proposed_diff != null && <Json value={t.proposed_diff} collapsed />}
        </TechnicalDetails>
      </li>
    );
  };

  return (
    <Panel
      title="Approvals"
      aside={
        <label className="field inline">
          <span>Acting as</span>
          <input
            className="glass-field"
            value={who}
            onChange={(e) => setWho(e.target.value)}
            aria-label="Reviewer name"
          />
        </label>
      }
    >
      {outcome && <Banner o={outcome} onClose={() => setOutcome(null)} />}
      <p className="muted small-text" style={{ marginTop: 0 }}>
        {openCount} pending · {primaryTickets.length - openCount} completed · {supersededTickets.length} superseded by newer evidence
      </p>

      <ul className="tickets">
        {primaryTickets.map(renderCard)}
        {tickets.length === 0 && <li className="empty">No approval requests for this job.</li>}
      </ul>

      {supersededTickets.length > 0 && (
        <section className="superseded-group">
          <h4 style={{ marginTop: 18 }}>Superseded approvals (invalidated by newer evidence)</h4>
          <p className="muted small-text" style={{ margin: "2px 0 8px" }}>
            These approvals were invalidated when newer quotes arrived. Submitting an invalidated token is safely refused with <span className="mono">STALE_NONCE</span>.
          </p>
          <ul className="tickets">{supersededTickets.map(renderCard)}</ul>
        </section>
      )}

      <section className="steer">
        <h3>Steer job constraints</h3>
        <p className="muted small-text" style={{ margin: 0 }}>
          Enter a plain-English change such as &quot;need date moves to 2027-11-15&quot;. Preview affected steps before applying.
        </p>
        <textarea
          className="glass-field"
          rows={2}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Describe a schedule or budget change"
          aria-label="Steering instruction"
        />
        <div className="row">
          <button type="button" className="btn" disabled={!instruction.trim() || busy !== null} onClick={() => void steer(false)}>
            Preview change
          </button>
          <button type="button" className="btn primary" disabled={!instruction.trim() || busy !== null} onClick={() => void steer(true)}>
            Apply change
          </button>
        </div>
        {steerOut && (
          steerOut.status === "ERROR"
            ? <p className="error">{steerOut.error?.code}: {steerOut.error?.message}</p>
            : <Json value={steerOut.result} />
        )}
      </section>
    </Panel>
  );
}
