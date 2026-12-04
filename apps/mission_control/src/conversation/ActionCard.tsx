import { useRef, useState } from "react";
import { Icon } from "../shell/Icon";
import { AssistantError, isReview, post, type ChatAction, type Receipt, type Review } from "./assistant";

type ActionProgress = {
  state?: ChatAction["state"];
  review?: Review;
  receipt?: Receipt;
};

export function ReceiptView({ receipt }: { receipt: Receipt }) {
  const entries = Object.entries(receipt).filter(([, value]) => value != null);
  const status = typeof receipt.status === "string" ? receipt.status.toLowerCase().replaceAll("_", " ") : undefined;
  return (
    <details className="chat-receipt">
      <summary>Action receipt{status && <span className="receipt-status">{status}</span>}</summary>
      <dl>{entries.map(([key, value]) => (
        <div key={key}><dt>{key.replaceAll("_", " ")}</dt><dd>{typeof value === "object" ? JSON.stringify(value) : String(value)}</dd></div>
      ))}</dl>
    </details>
  );
}

export function ActionCard({ action, threadId, disabled, progress, review, onProgress, onOpen, onReopen }: {
  action: ChatAction;
  threadId?: string;
  disabled: boolean;
  progress?: ActionProgress;
  review?: Review;
  onProgress(value: ActionProgress): void;
  onOpen(action: ChatAction): void;
  onReopen(action: ChatAction): void;
}) {
  const [waiting, setWaiting] = useState(false);
  const active = useRef(false);
  const [error, setError] = useState("");
  const state = progress?.state ?? action.state ?? "available";
  const navigation = isReview(action) || action.kind === "open_job" || action.kind === "reject";
  const reviewed = progress?.review ?? review;
  const stage = Boolean(action.money && (state !== "staged" || !reviewed));
  const facts = reviewed?.facts.filter((fact) => fact !== action.label) ?? [];
  async function act() {
    if (active.current || disabled) return;
    if (navigation && (!threadId || action.kind === "reject")) {
      onOpen(action);
      return;
    }
    active.current = true;
    setWaiting(true);
    setError("");
    try {
      const path = `actions/${encodeURIComponent(action.id)}`;
      if (stage) {
        const result = await post<{ action: ChatAction; review: Review }>(`${path}/stage`, { thread_id: threadId });
        onProgress({ state: result.action.state, review: result.review });
      } else {
        const result = await post<{ receipt: Receipt }>(`${path}/execute`, { thread_id: threadId, confirm: true, input_mode: "text" });
        if (!result.receipt) throw new Error("Amber did not receive an action receipt.");
        if (navigation) onOpen(action);
        else onProgress({ ...progress, state: "done", review: reviewed, receipt: result.receipt });
      }
    } catch (e) {
      if (e instanceof AssistantError && e.status === 409 && (e.code === "STALE" || e.code === "STALE_NONCE")) onProgress({ state: "stale" });
      else setError((e as Error).message);
    } finally {
      active.current = false;
      setWaiting(false);
    }
  }

  const cardTitle = action.title ?? (action.money ? "Approve purchase order draft" : action.label);
  return (
    <section className={`assistant-card${action.money ? " money-card" : ""}`} aria-label={cardTitle}>
      <div className="assistant-card-heading">
        <span className="assistant-card-icon"><Icon name={action.money ? "lock" : isReview(action) ? "inbox" : "jobs"} /></span>
        <strong>{cardTitle}</strong>
        {action.money && <span className="review-badge">Voice can’t confirm</span>}
      </div>
      {!!facts.length && (
        <ul>{facts.map((fact, index) => {
          if (typeof fact !== "string") return <li key={index}>{fact.label} · {String(fact.value)}</li>;
          const [description, flags] = fact.split(" Flags: ", 2);
          return <li key={index}>{description}{flags && <details className="review-flags"><summary>Evaluation details</summary>{flags}</details>}</li>;
        })}</ul>
      )}
      {(reviewed?.consequence || action.consequence) && <p>{reviewed?.consequence || action.consequence}</p>}
      {state === "done" ? (
        progress?.receipt ? <ReceiptView receipt={progress.receipt} /> : <p className="action-done-note">Completed.</p>
      ) : state === "stale" || state === "expired" ? (
        <div className="assistant-card-footer">
          <span role="status">{state === "expired" ? "This review expired." : "Superseded by a newer review."}</span>
          {action.job_id && <button type="button" className="btn small" onClick={() => onReopen(action)}>{state === "expired" ? "Review again" : "Open current review"}</button>}
        </div>
      ) : (
        <div className="assistant-card-footer">
          <button type="button" className="btn primary small" disabled={waiting || disabled || (!threadId && !navigation) || (navigation && !action.job_id)} onClick={() => void act()}>
            {waiting ? (stage ? "Preparing review…" : "Working…") : action.money ? (stage ? "Review" : "Confirm") : action.kind === "reject" ? "Open full review" : navigation ? action.label : action.kind === "start_job" ? "Start" : "Do it"}
          </button>
          {action.money && action.job_id && (
            <button type="button" className="btn ghost small" onClick={() => onOpen(action)}>Open full review <Icon name="arrow" /></button>
          )}
        </div>
      )}
      {error && <p role="alert" className="chat-error">{error}</p>}
    </section>
  );
}
