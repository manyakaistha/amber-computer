import { useEffect, useRef, useState } from "react";
import { api, ws } from "../api";
import { useAsync } from "../resilience";
import { CitationView } from "./Citations";
import { ReviewBrief } from "./ReviewBrief";
import { Icon } from "../shell/Icon";
import type { Citation, Envelope, Ticket, Job } from "../types";
import type { JobData } from "../useJob";
import { useDecisionContext } from "./useDecisionContext";
import { decisionLabels } from "./decisionModel";
import { WorkResult } from "./WorkStory";
import { EffectPackets } from "./JobExtras";
import { DecisionActions, type PendingDecision } from "./DecisionActions";
import { humanize, Json, shortTime } from "../ui";

type Outcome = {
  ticket: string;
  env: Envelope;
  decision: "approve" | "reject" | "edit";
};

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
            {o.decision === "reject"
              ? "This request was declined. Amber has not received permission for the action. Check the job record for its resulting state."
              : o.decision === "edit"
                ? "Your information is saved. Amber will recheck the affected work. This did not approve the previous action."
                : "Your decision is saved. Amber can now continue according to that choice. The record below updates when the resulting action is confirmed."}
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
  selectedRequest,
  job,
  data,
  embedded = false,
}: {
  jobId: string;
  tickets: Ticket[];
  onChanged: () => void;
  offline: boolean;
  staleAward: boolean;
  citations: Citation[];
  selectedRequest: string | null;
  job?: Job;
  data?: JobData;
  embedded?: boolean;
}) {
  const context = useDecisionContext(jobId, data?.dag);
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
  const evidenceDialog = useRef<HTMLDialogElement>(null);
  const [source, setSource] = useState<Citation | null>(null);
  const openSource = (citation: Citation) => {
    setSource(citation);
    evidenceDialog.current?.showModal();
  };
  const confirmation = useRef<HTMLDialogElement>(null);
  const [proposed, setProposed] = useState<PendingDecision | null>(null);
  const [comment, setComment] = useState("");
  useEffect(() => {
    if (proposed) {
      setComment("");
      confirmation.current?.showModal();
    }
  }, [proposed]);
  const [who, setWho] = useState("mission-control");
  const [busy, setBusy] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [instruction, setInstruction] = useState("");
  const [steerOut, setSteerOut] = useState<Envelope | null>(null);

  const decide = async (proposal: PendingDecision) => {
    const { ticket: t, decision, option_id, constraint_patch } = proposal;
    setBusy(t.hitl_id + decision);
    setOutcome(null);
    try {
      const env = await api.resolve(t.hitl_id, {
        decision_nonce: t.decision_nonce,
        decision,
        resolved_by: who,
        ...(option_id ? { option_id } : {}),
        ...(constraint_patch ? { constraint_patch } : {}),
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      });
      setOutcome({ ticket: t.hitl_id, env, decision });
    } catch (error) {
      setOutcome({
        ticket: t.hitl_id,
        decision,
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
  const selected = open.find((t) => t.hitl_id === selectedRequest);
  const displayed = selected
    ? [selected]
    : selectedRequest && sorted.some((t) => t.hitl_id === selectedRequest)
      ? []
      : open;
  const history = sorted.filter((t) => t.status !== "OPEN");

  const renderTicket = (t: Ticket) => (
    <li
      key={t.hitl_id}
      data-ticket-id={t.hitl_id}
      className={`ticket tk-${t.status}`}
    >
      <ReviewBrief
        ticket={t}
        packet={packetFor(t)}
        citations={citations}
        onOpenCitation={openSource}
        context={context}
        job={job}
      />
      {t.actionable && t.status === "OPEN" && (
        <DecisionActions
          ticket={t}
          packet={packetFor(t)}
          disabled={
            offline || busy !== null || !packetFor(t) || context.loading
          }
          onPropose={setProposed}
        />
      )}
      <details className="inspect">
        <summary>Request record</summary>
        <p className="mono">
          {t.trigger_type} · {t.severity} · {t.node_id} ·{" "}
          {shortTime(t.created_at)}
        </p>
        <Json value={t} collapsed />
      </details>
    </li>
  );
  return (
    <section
      className="manager-review"
      aria-labelledby={embedded ? "inbox-request-heading" : "review-heading"}
    >
      {!embedded && (
        <div className="manager-review-heading">
          <div>
            <h2 id="review-heading" tabIndex={-1}>
              Review requests
            </h2>
            <p>Amber pauses here when it needs a decision before continuing.</p>
          </div>
          {open.length > 0 && <span>{open.length} waiting</span>}
        </div>
      )}
      {selected && open.length > 1 && (
        <a
          className="manager-review-all"
          href={`?view=detail&job=${encodeURIComponent(jobId)}&tab=hitl`}
        >
          See all requests on this job
        </a>
      )}
      <dialog
        ref={evidenceDialog}
        className="approval-confirm review-evidence-dialog"
        aria-label="Supporting evidence"
        onClose={() => setSource(null)}
      >
        <header className="row">
          <h2>Supporting evidence</h2>
          <button
            autoFocus
            className="btn"
            onClick={() => evidenceDialog.current?.close()}
          >
            Back to request
          </button>
        </header>
        <CitationView citation={source} />
      </dialog>
      <dialog
        ref={confirmation}
        className="approval-confirm"
        aria-labelledby="confirm-title"
        onClose={() => setProposed(null)}
      >
        <h2 id="confirm-title">
          {proposed?.decision === "approve"
            ? "Confirm approval"
            : proposed?.decision === "edit"
              ? "Confirm updated information"
              : "Confirm rejection"}
        </h2>
        {proposed?.decision === "approve" && !proposed.option_id && (
          <ReviewBrief
            ticket={proposed.ticket}
            packet={packetFor(proposed.ticket)}
            citations={citations}
            compact
            onOpenCitation={openSource}
            context={context}
            job={job}
          />
        )}
        {proposed?.label && (
          <section className="confirmation-choice">
            <h3>{proposed.label}</h3>
            <p>{proposed.consequence}</p>
            {proposed.constraint_patch && (
              <dl>
                {Object.entries(proposed.constraint_patch).map(
                  ([field, value]) => (
                    <div key={field}>
                      <dt>{humanize(field)}</dt>
                      <dd>
                        {Array.isArray(value)
                          ? value.join(", ")
                          : String(value)}
                      </dd>
                    </div>
                  ),
                )}
              </dl>
            )}
          </section>
        )}
        {proposed?.option_id && packetFor(proposed.ticket)?.effects.length ? (
          <EffectPackets packet={packetFor(proposed.ticket)} />
        ) : null}
        {proposed?.decision === "reject" && (
          <p>
            {decisionLabels(proposed.ticket, packetFor(proposed.ticket)).reject}{" "}
            Review the job’s instructions before starting any follow-up work.
          </p>
        )}
        {proposed && (
          <label className="field review-note">
            <span>Note for the job record (optional)</span>
            <textarea
              className="glass-field"
              rows={2}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Explain your decision or what needs to change…"
            />
          </label>
        )}
        {proposed &&
          !tickets.some(
            (t) =>
              t.hitl_id === proposed.ticket.hitl_id &&
              t.decision_nonce === proposed.ticket.decision_nonce &&
              t.actionable,
          ) && (
            <p className="banner banner-stale" role="alert">
              This request changed or is no longer actionable. Close this review
              and open the current request.
            </p>
          )}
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
                void decide(p);
              }
            }}
          >
            {proposed?.decision === "approve"
              ? "Confirm approval"
              : proposed?.decision === "edit"
                ? "Confirm updated information"
                : "Confirm rejection"}
          </button>
        </div>
      </dialog>
      {offline && (
        <p className="banner banner-stale" role="status">
          Reconnect to Amber before making a decision.
        </p>
      )}
      {packets.loading && open.length > 0 && (
        <p role="status">Checking the request details…</p>
      )}
      {packets.error && (
        <div className="banner banner-err" role="alert">
          <p>Request details could not be loaded. Try again before deciding.</p>
          <button className="btn" onClick={packets.reload}>
            Try again
          </button>
        </div>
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
      {outcome?.env.status === "OK" && job && <WorkResult job={job} />}
      {displayed.length ? (
        <ul className="tickets">{displayed.map(renderTicket)}</ul>
      ) : (
        <p className="muted">No decision is waiting for you.</p>
      )}
      {history.length > 0 && (
        <details className="inspect">
          <summary>Previous decisions on this job ({history.length})</summary>
          <ul className="plain review-history">
            {history.map((t) => (
              <li key={t.hitl_id}>
                <details>
                  <summary>
                    {t.title}{" "}
                    <span className="muted">
                      {t.superseded
                        ? "Replaced by a newer request"
                        : humanize(t.status)}
                    </span>
                  </summary>
                  <p>{t.question}</p>
                  <p className="review-history-meta">
                    {t.resolved_at
                      ? new Date(t.resolved_at).toLocaleString()
                      : "Resolution time not recorded"}
                    {t.resolved_by ? ` · ${t.resolved_by}` : ""}
                  </p>
                  {typeof t.resolution?.option_id === "string" && (
                    <p>
                      Selected option:{" "}
                      {t.options.find(
                        (o) =>
                          (o.option_id ?? o.id) === t.resolution?.option_id,
                      )?.label ?? t.resolution.option_id}
                    </p>
                  )}
                  {typeof t.resolution?.comment === "string" &&
                    t.resolution.comment && (
                      <p>Review note: {t.resolution.comment}</p>
                    )}
                </details>
              </li>
            ))}
          </ul>
        </details>
      )}
      <details className="inspect">
        <summary>Review settings</summary>
        <label className="field inline">
          <span>Name used in the review record</span>
          <input
            className="glass-field"
            value={who}
            onChange={(e) => setWho(e.target.value)}
          />
        </label>
      </details>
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
    </section>
  );
}
