import { useEffect, useRef, useState } from "react";
import { api, ws } from "../api";
import { useAsync } from "../resilience";
import { ReviewBrief } from "./ReviewBrief";
import { Icon } from "../shell/Icon";
import type { Citation, Envelope, Ticket } from "../types";
import { humanize, Json, Panel, shortTime } from "../ui";

type Outcome = { ticket: string; env: Envelope };

function Banner({ o, onClose }: { o: Outcome; onClose: () => void }) {
  const code = o.env.error?.code;
  const stale = code === "STALE_NONCE";
  const ok = o.env.status === "OK";
  return (
    <div
      className={`banner decision-outcome ${ok ? "outcome-recorded" : ""} ${stale ? "banner-stale" : ok ? "banner-ok" : "banner-err"}`}
      role="alert"
    >
      <span className="outcome-icon" aria-hidden="true">
        <Icon name={ok ? "check" : "clock"} />
      </span>
      <div>
        <b>
          {stale
            ? "Previous approval safely rejected"
            : ok
              ? "Decision recorded"
              : "Decision could not be recorded"}
        </b>
        {ok && (
          <p>
            Your decision is stored. Amber will re-check its execution gates
            before continuing.
          </p>
        )}
        {stale && (
          <p>
            New evidence replaced this request. Review the current
            recommendation.
          </p>
        )}
        <details>
          <summary>Technical proof{code ? ` · ${code}` : ""}</summary>
          <Json value={o.env} />
        </details>
      </div>
      <button className="btn ghost small" onClick={onClose}>
        Dismiss
      </button>
    </div>
  );
}

export function HitlPanel({
  jobId,
  tickets,
  onChanged,
  offline,
  staleAward,
  citations,
  onOpenCitation,
}: {
  jobId: string;
  tickets: Ticket[];
  onChanged: () => void;
  offline: boolean;
  staleAward: boolean;
  citations: Citation[];
  onOpenCitation: (c: Citation) => void;
}) {
  const packets = useAsync(
    () => ws.packets(jobId),
    [
      jobId,
      tickets
        .map((t) => `${t.hitl_id}:${t.status}:${t.decision_nonce}`)
        .join("|"),
    ],
    0,
  );
  const packetFor = (ticket: Ticket) =>
    packets.data?.find(
      (p) =>
        p.hitl_id === ticket.hitl_id &&
        p.decision_nonce === ticket.decision_nonce,
    );
  const confirmation = useRef<HTMLDialogElement>(null);
  const [proposed, setProposed] = useState<{
    ticket: Ticket;
    decision: "approve" | "reject";
  } | null>(null);
  useEffect(() => {
    if (proposed) confirmation.current?.showModal();
  }, [proposed]);
  const [who, setWho] = useState("mission-control");
  const [busy, setBusy] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [instruction, setInstruction] = useState("");
  const [steerOut, setSteerOut] = useState<Envelope | null>(null);

  const decide = async (t: Ticket, decision: "approve" | "reject") => {
    setBusy(t.hitl_id + decision);
    setOutcome(null);
    try {
      const env = await api.resolve(t.hitl_id, {
        decision_nonce: t.decision_nonce,
        decision,
        resolved_by: who,
      });
      setOutcome({ ticket: t.hitl_id, env });
    } catch (error) {
      setOutcome({
        ticket: t.hitl_id,
        env: {
          status: "ERROR",
          error: { code: "REQUEST_FAILED", message: String(error) },
        },
      });
    } finally {
      setBusy(null);
      onChanged();
    }
  };

  const steer = async (confirm: boolean) => {
    setBusy("steer");
    try {
      setSteerOut(
        await api.steer(jobId, { instruction, confirm, requested_by: who }),
      );
    } catch (error) {
      setSteerOut({
        status: "ERROR",
        error: { code: "REQUEST_FAILED", message: String(error) },
      });
    } finally {
      setBusy(null);
      onChanged();
    }
  };

  const sorted = [...tickets].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  const open = sorted.filter(
    (t) => t.status === "OPEN" && !(staleAward && t.node_id === "hitl_award"),
  );
  const history = sorted.filter((t) => t.status !== "OPEN");

  const renderTicket = (t: Ticket) => (
    <li
      key={t.hitl_id}
      data-ticket-id={t.hitl_id}
      className={`ticket tk-${t.status}`}
    >
      <header className="review-ticket-heading">
        <span className="review-ticket-label">
          {t.status === "OPEN" ? "Ready for your review" : "Decision history"}
        </span>
        <span
          className={`pill st-${t.status === "OPEN" ? "STALE" : "SUCCEEDED"}`}
        >
          {t.superseded ? "Replaced" : humanize(t.status)}
        </span>
      </header>
      <ReviewBrief
        ticket={t}
        packet={packetFor(t)}
        citations={citations}
        onOpenCitation={onOpenCitation}
      />
      {t.actionable && t.status === "OPEN" && (
        <div className="row">
          <button
            className="btn primary"
            disabled={offline || busy !== null || !packetFor(t)}
            onClick={() => setProposed({ ticket: t, decision: "approve" })}
          >
            Approve
          </button>
          {t.actionable && (
            <button
              className="btn"
              disabled={offline || busy !== null}
              onClick={() => setProposed({ ticket: t, decision: "reject" })}
            >
              Reject
            </button>
          )}
        </div>
      )}
      <details className="inspect">
        <summary>Technical proof</summary>
        <p className="mono">
          {t.trigger_type} · {t.severity} · {t.node_id} ·{" "}
          {shortTime(t.created_at)}
        </p>
        <Json value={t} collapsed />
      </details>
    </li>
  );
  return (
    <Panel
      title="Decisions"
      aside={
        <label className="field inline">
          <span>Reviewer</span>
          <input
            className="glass-field"
            value={who}
            onChange={(e) => setWho(e.target.value)}
            aria-label="Reviewer name"
          />
        </label>
      }
    >
      <dialog
        ref={confirmation}
        className="approval-confirm"
        aria-labelledby="confirm-title"
        onClose={() => setProposed(null)}
      >
        <h2 id="confirm-title">
          {proposed?.decision === "approve"
            ? "Confirm approval"
            : "Confirm rejection"}
        </h2>
        {proposed && (
          <ReviewBrief
            ticket={proposed.ticket}
            packet={packetFor(proposed.ticket)}
            citations={citations}
            onOpenCitation={(c) => {
              confirmation.current?.close();
              onOpenCitation(c);
            }}
          />
        )}
        <p className="muted small-text">
          This records your decision against the current request. Approval may
          release the proposed actions. New evidence can invalidate this
          request.
        </p>
        {proposed && !tickets.some(t => t.hitl_id === proposed.ticket.hitl_id && t.decision_nonce === proposed.ticket.decision_nonce && t.actionable) && <p className="banner banner-stale" role="alert">This request changed or is no longer actionable. Close this review and open the current request.</p>}
        <div className="row wrap">
          <button
            autoFocus
            className="btn"
            onClick={() => confirmation.current?.close()}
          >
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={
              offline ||
              busy !== null ||
              !proposed ||
              !packetFor(proposed.ticket) ||
              !tickets.some(
                (t) =>
                  t.hitl_id === proposed.ticket.hitl_id &&
                  t.decision_nonce === proposed.ticket.decision_nonce &&
                  t.actionable,
              )
            }
            onClick={() => {
              if (proposed) {
                const p = proposed;
                confirmation.current?.close();
                void decide(p.ticket, p.decision);
              }
            }}
          >
            {proposed?.decision === "approve"
              ? "Confirm approval"
              : "Confirm rejection"}
          </button>
        </div>
      </dialog>
      <h3 id="review-heading" tabIndex={-1}>
        Current requests
      </h3>
      {packets.error && !packets.data && (
        <p className="muted small-text" role="status">
          Exact-effect details could not load. Inspect the request before
          deciding; do not approve an effect you cannot verify.
        </p>
      )}
      {busy && (
        <div className="action-request-state" role="status">
          <span className="request-spinner" aria-hidden="true" />
          <div>
            <strong>
              {busy === "steer"
                ? "Sending your instruction"
                : "Recording your decision"}
            </strong>
            <p>
              Waiting for Amber to confirm. No completion has been reported yet.
            </p>
          </div>
        </div>
      )}
      {outcome && <Banner o={outcome} onClose={() => setOutcome(null)} />}
      {open.length ? (
        <ul className="tickets">{open.map(renderTicket)}</ul>
      ) : (
        <p className="muted">No decision is waiting for you.</p>
      )}
      {history.length > 0 && (
        <details className="inspect">
          <summary>Decision history ({history.length})</summary>
          <ul className="tickets">{history.map(renderTicket)}</ul>
        </details>
      )}
      <details className="steer">
        <summary>Change job instructions</summary>
        <p className="muted">
          Preview how Amber would apply a change before submitting it.
        </p>
        <textarea
          className="glass-field"
          rows={2}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Instruction"
          aria-label="Steering instruction"
        />
        <div className="row">
          <button
            className="btn"
            disabled={offline || !instruction.trim() || busy !== null}
            onClick={() => void steer(false)}
          >
            Preview
          </button>
          <button
            className="btn primary"
            disabled={offline || !instruction.trim() || busy !== null}
            onClick={() => void steer(true)}
          >
            Apply
          </button>
        </div>
        {steerOut &&
          (steerOut.status === "ERROR" ? (
            <p className="error">
              {steerOut.error?.code}: {steerOut.error?.message}
            </p>
          ) : (
            <Json value={steerOut.result} />
          ))}
      </details>
    </Panel>
  );
}
