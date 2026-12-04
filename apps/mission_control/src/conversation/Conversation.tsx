import { useEffect, useRef, useState } from "react";
import { authHeaders } from "../api";
import { Icon } from "../shell/Icon";
import { VoiceBead } from "./VoiceBead";

export type ChatAction = {
  id: string;
  kind: "review_request" | "open_job";
  label: string;
  title: string;
  job_id: string;
  request_id?: string;
};
type Context = {
  job_id: string | null;
  view: string;
  request_id?: string | null;
};
type JobBrief = {
  job_id: string;
  goal_text: string;
  status: string;
  open_requests: number;
};
type RequestBrief = {
  hitl_id: string;
  job_id: string;
  title: string;
  display_title?: string;
  question: string;
  severity: string;
};
type Status = {
  chat: { available: boolean; provider: string | null };
  voice: { available: boolean; provider: string | null };
};
type Brief = {
  jobs: JobBrief[];
  requests: RequestBrief[];
  actions: ChatAction[];
  as_of: string;
  total_requests: number;
  total_jobs: number;
  status: Status;
};
type Reply = {
  text: string;
  sections: { heading: string; body: string; bullets: string[] }[];
  actions: ChatAction[];
  follow_ups: string[];
  as_of: string;
  provider: string;
  model?: string;
};
type Turn = {
  id: string;
  question: string;
  context: Context;
  answer?: Reply;
  error?: string;
};
type Session = { draft: string; turns: Turn[] };
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: authHeaders({ ...(init?.headers as Record<string, string>) }),
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error(
      body?.error?.message || "Amber couldn’t connect. Try again.",
    );
  return body;
}
const time = (s: string) =>
  new Date(s).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

export function Conversation({
  visible,
  drawer,
  context,
  onClose,
  onAction,
}: {
  visible: boolean;
  drawer: boolean;
  context: Context;
  onClose: () => void;
  onAction: (a: ChatAction) => void;
}) {
  const key = context.job_id || "workspace";
  const [sessions, setSessions] = useState<Record<string, Session>>({});
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loadError, setLoadError] = useState("");
  const [voiceActive, setVoiceActive] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const result = useRef<HTMLDivElement>(null);
  const session = sessions[key] || { draft: "", turns: [] };
  const patch = (fn: (s: Session) => Session, target = key) =>
    setSessions((old) => ({
      ...old,
      [target]: fn(old[target] || { draft: "", turns: [] }),
    }));
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    let version = 0;
    const load = () => {
      const current = ++version;
      return call<Brief>(
        `/api/assistant/brief?view=${encodeURIComponent(context.view)}${context.job_id ? `&job=${encodeURIComponent(context.job_id)}` : ""}`,
      )
        .then((data) => {
          if (alive && current === version) {
            setBrief(data);
            setLoadError("");
          }
        })
        .catch((e: Error) => {
          if (alive && current === version) setLoadError(e.message);
        });
    };
    setBrief(null);
    void load();
    const interval = window.setInterval(load, 8000);
    return () => {
      alive = false;
      window.clearInterval(interval);
    };
  }, [visible, key, context.view, context.job_id]);
  useEffect(() => {
    if (visible && drawer && !dialog.current?.open) dialog.current?.showModal();
    else if (dialog.current?.open) dialog.current.close();
  }, [visible, drawer]);
  useEffect(() => () => controller.current?.abort(), []);
  const focusJob =
    brief?.jobs.find((j) => j.job_id === context.job_id) ||
    brief?.jobs.find((j) => j.open_requests > 0) ||
    brief?.jobs[0];
  const request =
    brief?.requests.find((r) => r.hitl_id === context.request_id) ||
    brief?.requests.find((r) => !context.job_id || r.job_id === context.job_id);
  const currentActions = brief?.actions || [];
  const review = currentActions.find((a) => a.request_id === request?.hitl_id);
  const stopped = () => {
    controller.current?.abort();
    controller.current = null;
    setBusy(null);
  };
  const send = async (text = session.draft) => {
    const message = text.trim();
    if (!message || busy || voiceActive || !brief?.status.chat.available)
      return;
    const turn: Turn = {
      id: crypto.randomUUID(),
      question: message,
      context: { ...context },
    };
    const target = key;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(target);
    patch((s) => ({ draft: "", turns: [...s.turns, turn] }), target);
    try {
      const history = session.turns.flatMap((t) => [
        { role: "user", content: t.question },
        ...(t.answer
          ? [
              {
                role: "assistant",
                content: [
                  t.answer.text,
                  ...t.answer.sections.map(
                    (s) =>
                      s.heading + "\n" + s.body + "\n" + s.bullets.join("\n"),
                  ),
                ].join("\n"),
              },
            ]
          : []),
      ]);
      const answer = await call<Reply>("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history, page_context: turn.context }),
        signal: abort.signal,
      });
      patch(
        (s) => ({
          ...s,
          turns: s.turns.map((t) => (t.id === turn.id ? { ...t, answer } : t)),
        }),
        target,
      );
    } catch (e) {
      const error = abort.signal.aborted
        ? "Response stopped. Your question is saved."
        : (e as Error).message;
      patch(
        (s) => ({
          ...s,
          turns: s.turns.map((t) => (t.id === turn.id ? { ...t, error } : t)),
        }),
        target,
      );
    } finally {
      if (controller.current === abort) {
        controller.current = null;
        setBusy(null);
      }
      requestAnimationFrame(() =>
        result.current?.scrollIntoView({
          block: "nearest",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        }),
      );
    }
  };
  const content = (
    <div className={`conversation ${drawer ? "conversation-compact" : ""}`}>
      <div className="conversation-toolbar">
        <span className="conversation-identity">
          <span className="amber-seal">a</span>
          <strong>Ask Amber</strong>
          <span className="conversation-scope">
            {context.job_id ? "This job" : "Workspace"}
          </span>
        </span>
        <div>
          {session.turns.length > 0 && (
            <button
              className="quiet-button"
              disabled={Boolean(busy)}
              onClick={() => patch(() => ({ draft: "", turns: [] }))}
            >
              New conversation
            </button>
          )}
          {drawer && (
            <button
              className="btn icon-only"
              aria-label="Close chat"
              onClick={onClose}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
      </div>
      <div className="conversation-heading">
        <div>
          <span className="overline">
            {context.job_id ? "In context" : "Your working day"}
          </span>
          <h1>
            {context.job_id
              ? focusJob?.goal_text || "This job"
              : "What needs your attention?"}
          </h1>
          <p>
            {context.job_id
              ? request
                ? request.display_title || request.title
                : "No decision waiting on this job."
              : brief
                ? `${brief.total_requests || 0} ${brief.total_requests === 1 ? "request needs" : "requests need"} your review. Everything else is one question away.`
                : "Getting the latest from your workspace…"}
          </p>
        </div>
        <span className="conversation-live">
          <i />
          {loadError ? "Refresh paused" : "Live workspace"}
        </span>
      </div>
      {loadError && (
        <p className="conversation-error" role="alert">
          {loadError}
        </p>
      )}
      <form
        className="chat-composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <textarea
          ref={input}
          aria-label="Message Amber"
          placeholder={
            context.job_id
              ? "Ask about this job…"
              : "Ask Amber, or tell me what’s on your mind…"
          }
          rows={2}
          maxLength={8000}
          value={session.draft}
          onChange={(e) => patch((s) => ({ ...s, draft: e.target.value }))}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <div className="composer-bottom">
          <VoiceBead
            onActiveChange={setVoiceActive}
            available={Boolean(brief?.status.voice.available)}
            provider={brief?.status.voice.provider}
            disabled={Boolean(busy) || !visible}
            onTranscript={(text) => {
              patch((s) => ({
                ...s,
                draft: [s.draft.trim(), text].filter(Boolean).join(" "),
              }));
              input.current?.focus();
            }}
          />
          <span className="composer-hint">
            {brief && !brief.status.chat.available
              ? "Chat is not connected"
              : ""}
          </span>
          {busy ? (
            <button type="button" className="btn chat-stop" onClick={stopped}>
              Stop response
            </button>
          ) : (
            <button
              type="submit"
              className="btn primary chat-send"
              disabled={
                voiceActive ||
                !session.draft.trim() ||
                !brief?.status.chat.available
              }
              aria-label="Send message"
            >
              <span>Send</span>
              <Icon name="arrow" />
            </button>
          )}
        </div>
      </form>
      {brief && !brief.status.chat.available && (
        <p className="conversation-unavailable" role="status">
          Chat is unavailable in this workspace. Your live requests and job
          records are still available below.
        </p>
      )}
      {!session.turns.length && (
        <div className="conversation-prompts" aria-label="Suggested questions">
          {(context.job_id
            ? ["Explain it to me", "What’s changed?", "What is still in draft?"]
            : [
                "Brief me on what needs attention",
                "What has Amber done?",
                "What’s waiting on me?",
              ]
          ).map((q) => (
            <button
              className="question-chip"
              key={q}
              disabled={!brief?.status.chat.available || Boolean(busy)}
              onClick={() => void send(q)}
            >
              {q}
              <Icon name="arrow" />
            </button>
          ))}
        </div>
      )}
      <div className="conversation-transcript" aria-label="Conversation">
        {session.turns.map((turn, index) => (
          <article className="conversation-turn" key={turn.id}>
            <div className="user-message">
              <span>You</span>
              <p>{turn.question}</p>
            </div>
            {turn.answer ? (
              <div className="amber-message">
                <div className="answer-meta">
                  <span className="amber-seal small">a</span>
                  <strong>Amber</strong>
                  <time>Workspace as of {time(turn.answer.as_of)}</time>
                </div>
                <div className="answer-prose">
                  <p>{turn.answer.text}</p>
                </div>
                {turn.answer.actions.length > 0 && (
                  <div className="answer-actions">
                    {turn.answer.actions.map((action) => {
                      const live = currentActions.find(
                        (a) => a.id === action.id,
                      );
                      return (
                        <button
                          key={action.id}
                          className={`chat-action ${action.kind === "review_request" ? "review-action" : ""}`}
                          disabled={!live || Boolean(loadError)}
                          onClick={() => live && onAction(live)}
                        >
                          <span className="action-symbol">
                            <Icon
                              name={
                                action.kind === "review_request"
                                  ? "inbox"
                                  : "jobs"
                              }
                            />
                          </span>
                          <span>
                            <small>
                              {!live ? "No longer current" : action.label}
                            </small>
                            <strong>{action.title}</strong>
                          </span>
                          <Icon name="arrow" />
                        </button>
                      );
                    })}
                  </div>
                )}
                <div className="answer-prose answer-details">
                  {turn.answer.sections.map((s, i) => (
                    <section key={i}>
                      <h3>{s.heading}</h3>
                      {s.body && <p>{s.body}</p>}
                      {s.bullets.length > 0 && (
                        <ul>
                          {s.bullets.map((b, j) => (
                            <li key={j}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </section>
                  ))}
                </div>
                {index === session.turns.length - 1 &&
                  turn.answer.follow_ups.length > 0 && (
                    <div className="follow-up-questions">
                      {turn.answer.follow_ups.slice(0, 3).map((q) => (
                        <button
                          className="quiet-button"
                          key={q}
                          disabled={Boolean(busy)}
                          onClick={() => void send(q)}
                        >
                          {q}
                          <Icon name="arrow" />
                        </button>
                      ))}
                    </div>
                  )}
                <details className="answer-source">
                  <summary>Context & sources</summary>
                  <p>
                    {turn.context.job_id
                      ? focusJob?.goal_text || turn.context.job_id
                      : "Visible workspace jobs"}{" "}
                    · {turn.context.view}
                  </p>
                  <p>
                    Current job records, review requests, workflow outputs and
                    action receipts. This reply is a summary; the review shows
                    the exact proposal.
                  </p>
                  {currentActions
                    .filter(
                      (a) =>
                        a.kind === "open_job" &&
                        (!turn.context.job_id ||
                          a.job_id === turn.context.job_id),
                    )
                    .slice(0, 4)
                    .map((a) => (
                      <button
                        className="quiet-button"
                        key={a.id}
                        onClick={() => onAction(a)}
                      >
                        {a.title}
                        <Icon name="arrow" />
                      </button>
                    ))}
                </details>
              </div>
            ) : turn.error ? (
              <div className="conversation-error" role="alert">
                <p>{turn.error}</p>
                <button
                  className="btn small"
                  disabled={Boolean(busy)}
                  onClick={() => void send(turn.question)}
                >
                  Try again
                </button>
              </div>
            ) : (
              <div className="assistant-working" role="status">
                <span className="working-dot" />
                Reading the latest job records…
              </div>
            )}
          </article>
        ))}
        <div ref={result} />
      </div>
      {!session.turns.length && brief && (
        <section className="workspace-brief">
          <div className="brief-section-heading">
            <h2>{context.job_id ? "On this job" : "In focus"}</h2>
            <time>Updated {time(brief.as_of)}</time>
          </div>
          {request && focusJob ? (
            <div className="focus-request">
              <div className="focus-request-icon">
                <Icon name="inbox" />
              </div>
              <div className="focus-request-body">
                <span className="focus-eyebrow">For your review</span>
                <h3>{request.display_title || request.title}</h3>
                <p>
                  {
                    brief.jobs.find((j) => j.job_id === request.job_id)
                      ?.goal_text
                  }
                </p>
              </div>
              {review && (
                <button
                  className="btn primary"
                  disabled={Boolean(loadError)}
                  onClick={() => onAction(review)}
                >
                  Review request
                  <Icon name="arrow" />
                </button>
              )}
            </div>
          ) : (
            <div className="caught-up">
              <Icon name="check" />
              <div>
                <h3>
                  No decisions waiting{context.job_id ? " on this job" : ""}.
                </h3>
                <p>
                  {brief.jobs.length
                    ? "Amber’s latest work is available in your jobs."
                    : "Your workspace is ready for its first job."}
                </p>
              </div>
            </div>
          )}
          {brief.jobs.filter(
            (j) => !context.job_id || j.job_id === context.job_id,
          ).length > 0 && (
            <details className="workspace-details">
              <summary>
                <span>Latest work</span>
                <span>
                  {brief.total_jobs} jobs
                  <Icon name="chevron" />
                </span>
              </summary>
              <div>
                {brief.jobs
                  .filter((j) => !context.job_id || j.job_id === context.job_id)
                  .slice(0, 6)
                  .map((j) => (
                    <button
                      className="brief-job"
                      key={j.job_id}
                      onClick={() => {
                        const a = currentActions.find(
                          (a) => a.id === `job:${j.job_id}`,
                        );
                        if (a) onAction(a);
                      }}
                    >
                      <span
                        className={`job-state-dot ${j.status === "SUCCEEDED" ? "complete" : ""}`}
                      />
                      <strong>{j.goal_text}</strong>
                      <small>
                        {j.open_requests
                          ? `${j.open_requests} for review`
                          : j.status === "SUCCEEDED"
                            ? "Workflow finished"
                            : j.status.toLowerCase().replaceAll("_", " ")}
                      </small>
                      <Icon name="chevron" />
                    </button>
                  ))}
              </div>
            </details>
          )}
        </section>
      )}
    </div>
  );
  return (
    <>
      <section hidden={!visible || drawer} className="conversation-home">
        {!drawer && content}
      </section>
      <dialog
        ref={dialog}
        className="conversation-dialog"
        onCancel={(e) => {
          e.preventDefault();
          onClose();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {drawer && visible && content}
      </dialog>
    </>
  );
}
