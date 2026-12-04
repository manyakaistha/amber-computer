import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../shell/Icon";
import { workspaceTime } from "../ui";
import { ActionCard, ReceiptView } from "./ActionCard";
import {
  AssistantError, call, isReview, post, summaryOf, transcribe,
  type Brief, type ChatAction, type Context, type InputMode, type Reply,
  type Routine, type StoredMessage, type Suggestion, type Thread,
} from "./assistant";
import { useVoiceSession } from "./useVoiceSession";
import { VoicePill } from "./VoicePill";

type Turn = {
  id: string;
  question: string;
  context: Context;
  inputMode: InputMode;
  answer?: Reply;
  error?: string;
  routine?: Routine;
};
type Session = { draft: string; draftMode?: InputMode; turns: Turn[]; threadId?: string };
const emptySession: Session = { draft: "", turns: [] };
const homeSuggestions: Suggestion[] = [
  { label: "Brief me", prompt: "Brief me on what needs attention" },
  { label: "What has Amber done?", prompt: "What has Amber done?" },
];
const jobSuggestions: Suggestion[] = [
  { label: "Explain it to me", prompt: "Explain this job and its current request to me." },
  { label: "What’s changed?", prompt: "What has changed on this job?" },
];
const motion = { duration: 420, easing: "cubic-bezier(.2,.8,.2,1)" };
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function restore(messages: StoredMessage[]): Turn[] {
  const turns: Turn[] = [];
  for (const message of messages) {
    if (message.role === "user") {
      turns.push({
        id: message.id ?? message.message_id ?? crypto.randomUUID(),
        question: (typeof message.content === "string" ? message.content : message.message) ?? "",
        context: message.page_context ?? { view: "chat", job_id: null },
        inputMode: message.input_mode ?? "text",
      });
    } else if (message.role === "assistant") {
      const reply = message.reply ?? (typeof message.content === "object" ? message.content : message);
      const answer = typeof message.content === "string" && !summaryOf(reply) ? { ...reply, summary: message.content } : reply;
      const turn = turns.at(-1);
      if (turn && !turn.answer) {
        turn.answer = answer;
        turn.context = answer.page_context ?? turn.context;
      }
      else turns.push({
        id: message.id ?? message.message_id ?? crypto.randomUUID(),
        question: "",
        context: answer.page_context ?? { view: "chat", job_id: null },
        inputMode: "text",
        answer,
      });
    }
  }
  return turns.map((turn) => turn.answer ? turn : { ...turn, error: "No response was recorded." });
}

function Chips({ items, disabled, onSend }: { items: Suggestion[]; disabled: boolean; onSend(prompt: string): void }) {
  return <div className="chat-chips">{items.map(({ label, prompt }) => (
    <button type="button" key={prompt} className="btn small chat-chip" disabled={disabled} onClick={() => onSend(prompt)}>
      {label}<Icon name="arrow" />
    </button>
  ))}</div>;
}

export function Conversation({ visible, drawer, context, jobTitle, onClose, onAction, onReopen }: {
  visible: boolean;
  drawer: boolean;
  context: Context;
  jobTitle?: string;
  onClose(): void;
  onAction(action: ChatAction): void;
  onReopen(action: ChatAction): void;
}) {
  const key = context.job_id || "workspace";
  const [sessions, setSessions] = useState<Record<string, Session>>({});
  const [brief, setBrief] = useState<Brief | null>(null);
  const [briefError, setBriefError] = useState("");
  const [historyError, setHistoryError] = useState("");
  const [threads, setThreads] = useState<Thread[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [railOpen, setRailOpen] = useState(false);
  const [voiceThread, setVoiceThread] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [actions, setActions] = useState<Record<string, Parameters<typeof ActionCard>[0]["progress"]>>({});
  const controller = useRef<AbortController | null>(null);
  const historyLoad = useRef<AbortController | null>(null);
  const railRef = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const hero = useRef<HTMLDivElement>(null);
  const compact = useRef<HTMLDivElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const origin = useRef<{ composer: DOMRect; voice?: DOMRect } | null>(null);
  const sendVoice = useRef<(text: string) => void>(() => {});
  const voice = useVoiceSession({ transcribe, onSend: (text) => sendVoice.current(text) });
  const session = sessions[key] ?? emptySession;
  const inThread = session.turns.length > 0 || voiceThread;
  const available = brief?.status?.chat.available !== false;
  const pending = busy || !available;

  const patch = (update: (old: Session) => Session, target = key) =>
    setSessions((old) => ({ ...old, [target]: update(old[target] ?? emptySession) }));

  useEffect(() => {
    if (!visible) return;
    let active = true;
    let request = 0;
    const load = () => {
      const current = ++request;
      const query = new URLSearchParams({ view: context.view });
      if (context.job_id) query.set("job", context.job_id);
      void call<Brief>(`brief?${query}`).then((data) => {
        if (active && current === request) {
          setBrief(data);
          setBriefError("");
        }
      }).catch((error: Error) => {
        if (active && current === request) setBriefError(error.message);
      });
    };
    setBrief(null);
    setBriefError("");
    load();
    const timer = window.setInterval(load, 8000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [visible, context.job_id, context.view, revision]);

  useEffect(() => {
    if (!visible || drawer) return;
    const abort = new AbortController();
    const load = async () => {
      const list = await call<Thread[]>("threads?limit=4", { signal: abort.signal });
      if (abort.signal.aborted) return;
      setThreads(list.slice(0, 4));
      setHistoryError("");
      if (list.length === 0) { setRoutines([]); return; }
      try {
        const saved = await call<Routine[]>("routines", { signal: abort.signal });
        if (!abort.signal.aborted) setRoutines(saved);
      } catch (error) {
        if (!abort.signal.aborted && error instanceof AssistantError && error.status === 404) setRoutines([]);
        else if (!abort.signal.aborted) setHistoryError((error as Error).message);
      }
    };
    void load().catch((error: Error) => {
      if (abort.signal.aborted) return;
      if (error instanceof AssistantError && error.status === 404) {
        setThreads([]);
        setRoutines([]);
      } else setHistoryError(error.message);
    });
    return () => abort.abort();
  }, [visible, drawer, revision]);

  useEffect(() => {
    const element = dialog.current;
    if (visible && drawer && !element?.open) element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, [visible, drawer]);

  useEffect(() => () => {
    controller.current?.abort();
    historyLoad.current?.abort();
  }, []);
  useEffect(() => {
    if (!railOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (railRef.current && !railRef.current.contains(event.target as Node)) {
        setRailOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [railOpen]);
  const voiceCleanup = useRef(voice);
  voiceCleanup.current = voice;
  useEffect(() => {
    if (visible) return () => {
      const current = voiceCleanup.current;
      current.cancelPending();
      current.stop();
      current.stopSpeaking();
      setVoiceThread(false);
    };
  }, [visible, key, drawer]);

  function rememberLayout() {
    if (!inThread && form.current && !reducedMotion()) {
      origin.current = { composer: form.current.getBoundingClientRect(), voice: hero.current?.getBoundingClientRect() };
    }
  }

  useLayoutEffect(() => {
    if (voice.state === "listening" && visible && !inThread) {
      rememberLayout();
      setVoiceThread(true);
    }
  }, [voice.state, visible, inThread]);

  useLayoutEffect(() => {
    const before = origin.current;
    origin.current = null;
    if (!inThread || !before || reducedMotion()) return;
    const animateFrom = (element: HTMLElement | null, from?: DOMRect, scale = false) => {
      if (!element || !from) return;
      const to = element.getBoundingClientRect();
      const transform = `translate(${from.x - to.x}px,${from.y - to.y}px)`;
      const size = scale ? ` scale(${from.width / to.width},${from.height / to.height})` : "";
      element.animate([{ transform: transform + size }, { transform: "none" }], motion);
    };
    // FLIP the pill independently of the form that contains its dock.
    const dock = compact.current?.getBoundingClientRect();
    const target = form.current?.getBoundingClientRect();
    animateFrom(form.current, before.composer);
    if (before.voice && dock && target && compact.current) {
      const uniformScale = before.voice.height / dock.height;
      const startX = before.voice.x + (before.voice.width - dock.width * uniformScale) / 2;
      const x = startX - dock.x - (before.composer.x - target.x);
      const y = before.voice.y - dock.y - (before.composer.y - target.y);
      compact.current.animate(
        [{ transform: `translate(${x}px,${y}px) scale(${uniformScale})` }, { transform: "none" }],
        motion,
      );
    }
  }, [inThread]);

  useLayoutEffect(() => {
    const element = input.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [session.draft, visible, drawer, inThread]);

  const lastTurn = session.turns.at(-1);
  useEffect(() => {
    if (visible && lastTurn) end.current?.scrollIntoView({ block: "end", behavior: reducedMotion() ? "instant" : "smooth" });
  }, [visible, lastTurn?.id]);

  async function openThread(thread: Thread) {
    if (controller.current) return;
    const abort = new AbortController();
    historyLoad.current?.abort();
    historyLoad.current = abort;
    setHistoryError("");
    try {
      const data = await call<{ id: string; messages: StoredMessage[] }>(`threads/${encodeURIComponent(thread.id)}`, { signal: abort.signal });
      if (abort.signal.aborted) return;
      rememberLayout();
      patch(() => ({ draft: "", threadId: data.id, turns: restore(data.messages) }));
      setRailOpen(false);
    } catch (error) {
      if (!abort.signal.aborted) setHistoryError((error as Error).message);
    } finally {
      if (historyLoad.current === abort) historyLoad.current = null;
    }
  }

  async function refreshActionStates(threadId: string) {
    try {
      const { messages } = await call<{ messages: StoredMessage[] }>(`threads/${encodeURIComponent(threadId)}`);
      const updates = restore(messages).flatMap((entry) => entry.answer?.actions ?? [])
        .filter((action) => action.state === "stale" || action.state === "expired");
      if (!updates.length) return;
      setActions((old) => {
        const next = { ...old };
        for (const action of updates) next[`${threadId}:${action.id}`] = { state: action.state };
        return next;
      });
    } catch {
      // A refresh failure cannot be used as proof that the review changed.
    }
  }

  async function send(text = session.draft, inputMode: InputMode = "text", retry?: Turn, routine?: Routine) {
    const message = text.trim();
    if (!message || controller.current || !available || !visible) return;
    historyLoad.current?.abort();
    if (inputMode === "text" && ["listening", "transcribing", "pending-send"].includes(voice.state)) {
      voice.stop();
    }
    const turn: Turn = {
      id: retry?.id ?? crypto.randomUUID(),
      question: message,
      context: retry?.context ?? { ...context },
      inputMode,
      routine,
    };
    const abort = new AbortController();
    controller.current = abort;
    rememberLayout();
    setBusy(true);
    patch((s) => ({
      ...s,
      ...(!retry && !routine && text === s.draft ? { draft: "", draftMode: undefined } : {}),
      turns: retry ? s.turns.map((t) => t.id === retry.id ? turn : t) : [...s.turns, turn],
    }));
    try {
      const answer = routine
        ? await post<Reply>(`routines/${encodeURIComponent(routine.id)}/run`, { thread_id: session.threadId, input_mode: "text" }, abort.signal)
        : await post<Reply>("chat", {
          message,
          page_context: turn.context,
          thread_id: session.threadId,
          input_mode: inputMode,
          ...(session.threadId ? {} : {
            history: session.turns.filter((t) => t.answer).slice(-8).flatMap((t) => [
              { role: "user", content: t.question },
              { role: "assistant", content: summaryOf(t.answer!) },
            ]),
          }),
        }, abort.signal);
      patch((s) => ({
        ...s,
        threadId: answer.thread_id ?? s.threadId,
        turns: s.turns.map((t) => t.id === turn.id ? { ...t, answer } : t),
      }));
      for (const receipt of answer.executed ?? []) {
        if (typeof receipt.action_id === "string") {
          const actionKey = `${answer.thread_id ?? session.threadId}:${receipt.action_id}`;
          setActions((old) => ({ ...old, [actionKey]: { ...old[actionKey], state: "done", receipt } }));
        }
      }
      setRevision((old) => old + 1);
      if (inputMode === "text" && session.threadId) void refreshActionStates(session.threadId);
      if (inputMode === "voice" && voiceVisible.current === key) {
        const currentVoice = voiceCleanup.current;
        // An empty summary keeps a muted hands-free session moving without synthesizing speech.
        currentVoice.speak(currentVoice.muted ? "" : answer.spoken_summary ?? "");
      }
    } catch (error) {
      const errorMessage = abort.signal.aborted
        ? "Response stopped."
        : error instanceof AssistantError && error.status === 503
          ? "Amber can’t answer right now."
          : (error as Error).message;
      patch((s) => ({ ...s, turns: s.turns.map((t) => t.id === turn.id ? { ...t, error: errorMessage } : t) }));
      if (!abort.signal.aborted && error instanceof AssistantError && error.code === "STALE") {
        setRevision((old) => old + 1);
        if (session.threadId) void refreshActionStates(session.threadId);
      }
    } finally {
      if (controller.current === abort) {
        controller.current = null;
        setBusy(false);
      }
    }
  }

  const voiceVisible = useRef<string | null>(null);
  voiceVisible.current = visible ? key : null;
  sendVoice.current = (text) => void send(text, "voice");
  const sendDraft = () => void send(session.draft, session.draftMode ?? "text");
  const activateVoice = () => {
    if (brief?.status?.voice.available === false) return;
    if (voice.state === "speaking") voice.stopSpeaking();
    else if (voice.state === "listening") voice.stop();
    else if (!busy && voice.state !== "transcribing" && voice.state !== "pending-send") voice.start();
  };
  const openReview = (action: ChatAction) => {
    if (action.job_id) onAction(action);
  };
  const request = brief?.requests.find((item) => item.hitl_id === context.request_id);
  const job = jobTitle || brief?.jobs.find((item) => item.job_id === context.job_id)?.goal_text;
  const status = briefError || (brief
    ? brief.total_requests > 0
      ? `${brief.total_requests} ${brief.total_requests === 1 ? "request needs" : "requests need"} your review`
      : "You’re caught up on reviews"
    : "Checking your workspace…");
  const home = !drawer && !inThread;
  const receiptsByAction = useMemo(() => {
    const map = new Map<string, NonNullable<Reply["executed"]>[number]>();
    for (const turn of session.turns) {
      for (const receipt of turn.answer?.executed ?? []) {
        if (typeof receipt.action_id === "string") map.set(receipt.action_id, receipt);
      }
    }
    return map;
  }, [session.turns]);
  const resetConversation = () => {
    historyLoad.current?.abort();
    patch(() => emptySession);
    voice.stop();
    setVoiceThread(false);
    setRailOpen(false);
  };

  if (!visible) return null;

  const content = (
    <div className={`conversation ${inThread ? "is-thread" : "is-stage"}${drawer ? " is-contextual" : ""}`}>
      {drawer && (
        <header className="context-chat-heading">
          <div><strong>{job || "Ask Amber"}</strong><p>{[context.view === "hitl" ? "Requests" : context.view === "summary" ? "Job overview" : context.view, request?.display_title || request?.title || (context.request_id ? "Review request" : "")].filter(Boolean).join(" · ")}</p></div>
          <button type="button" className="btn ghost icon-only" aria-label="Close chat" onClick={onClose}><Icon name="close" /></button>
        </header>
      )}
      {!drawer && threads.length > 0 && (
        <aside ref={railRef} className="history-rail" aria-label="Chat history" data-open={railOpen} onKeyDown={(event) => {
          if (event.key === "Escape" && railOpen) {
            setRailOpen(false);
            event.currentTarget.querySelector("button")?.focus();
          }
        }}>
          <div className="history-controls">
            <button type="button" className="btn ghost icon-only" aria-label="Recent chats" aria-expanded={railOpen} onClick={() => setRailOpen(!railOpen)}><Icon name="clock" /></button>
            {railOpen && <strong>Recent chats</strong>}
            <button type="button" className="btn ghost icon-only" aria-label="New conversation" disabled={busy} onClick={resetConversation}><Icon name="plus" /></button>
          </div>
          {railOpen && (
            <div className="history-drawer-body">
              <div className="history-items">
                {threads.map((thread) => (
                  <button key={thread.id} type="button" className="btn ghost" aria-current={thread.id === session.threadId ? "true" : undefined} disabled={busy} onClick={() => void openThread(thread)}>
                    <span>{thread.title}</span>{thread.preview && <small>{thread.preview}</small>}
                  </button>
                ))}
              </div>
              {routines.length > 0 && (
                <div className="routine-items">
                  <h2>Routines</h2>
                  {routines.map((routine) => (
                    <button key={routine.id} type="button" className="btn ghost routine-button" disabled={pending} onClick={() => {
                      setRailOpen(false);
                      void send(routine.prompt, "text", undefined, routine);
                    }}>
                      <span><strong>{routine.title}</strong><small>Saved prompt</small></span>
                      <span className="routine-run">Run again<Icon name="arrow" /></span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      )}
      {!drawer && historyError && <p className="history-error chat-error" role="alert">{historyError}</p>}
      {home && (
        <div className="home-intro">
          <h1>How can I help?</h1>
          <p role="status">{status}</p>
          <div className="hero-voice amber-voice-shell" ref={hero}>
            <VoicePill size="hero" state={voice.state} level={voice.level} onActivate={activateVoice} />
          </div>
        </div>
      )}
      {inThread && !drawer && !threads.length && session.turns.length > 0 && (
        <div className="thread-tools"><button type="button" className="btn ghost small" disabled={busy} onClick={resetConversation}><Icon name="plus" />New conversation</button></div>
      )}
      {inThread && (
        <div className="chat-scroll">
          <div className="chat-transcript" aria-label="Conversation">
            {session.turns.map((turn) => (
              <article className="chat-turn" key={turn.id}>
                {turn.question && <p className="user-message">{turn.question}</p>}
                {turn.answer ? (
                  <div className="amber-message">
                    <header className="answer-meta"><span className="amber-seal" aria-hidden="true">a</span><strong>Amber</strong></header>
                    {summaryOf(turn.answer) && <p className="answer-summary">{summaryOf(turn.answer)}</p>}
                    {turn.answer.actions?.map((action) => {
                      const actionKey = `${turn.answer?.thread_id ?? session.threadId}:${action.id}`;
                      const receipt = receiptsByAction.get(action.id);
                      const stagedActions = turn.answer?.actions?.filter((item) => item.money && item.state === "staged");
                      const review = stagedActions?.length === 1 && stagedActions[0].id === action.id ? turn.answer?.review : undefined;
                      return <ActionCard key={action.id} action={action} threadId={session.threadId} disabled={busy} review={review}
                        progress={actions[actionKey] ?? (receipt ? { state: "done", receipt } : undefined)}
                        onProgress={(value) => {
                          setActions((old) => ({ ...old, [actionKey]: value }));
                          setRevision((old) => old + 1);
                        }} onOpen={openReview} onReopen={onReopen} />;
                    })}
                    {turn.answer.executed?.filter((receipt) => !turn.answer?.actions?.some((action) => action.id === receipt.action_id))
                      .map((receipt, index) => <ReceiptView key={index} receipt={receipt} />)}
                    {turn.answer.outcome?.receipt_ids.length && !turn.answer.executed?.length
                      ? <ReceiptView receipt={{ receipt_ids: turn.answer.outcome.receipt_ids }} /> : null}
                    {!!turn.answer.sections?.length && (
                      <details className="chat-disclosure"><summary>Details</summary>
                        {turn.answer.sections.map((section, index) => (
                          <section key={index}>
                            <h3>{section.title ?? section.heading}</h3>
                            {section.body && <p>{section.body}</p>}
                            {!!section.bullets?.length && <ul>{section.bullets.map((item, index) => <li key={index}>{item}</li>)}</ul>}
                          </section>
                        ))}
                      </details>
                    )}
                    <details className="chat-disclosure">
                      <summary>Context &amp; sources</summary>
                      <p>{(turn.answer.page_context ?? turn.context).job_id ? brief?.jobs.find((item) => item.job_id === (turn.answer?.page_context ?? turn.context).job_id)?.goal_text || (turn.answer.page_context ?? turn.context).job_id : "Visible workspace jobs"}</p>
                      {turn.answer.as_of && <p>Workspace snapshot <time dateTime={turn.answer.as_of}>{workspaceTime(turn.answer.as_of)}</time></p>}
                      {(turn.answer.page_context ?? turn.context).request_id && <p>Request {(turn.answer.page_context ?? turn.context).request_id}</p>}
                    </details>
                    {(() => {
                      const suggestions = turn.answer.suggestions ?? turn.answer.follow_ups?.map((prompt) => ({ label: prompt, prompt }));
                      const routine = routines.find((item) => item.id === turn.answer?.routine_id);
                      if (!suggestions?.length && !routine) return null;
                      return <div className="chat-suggestions">
                        <h3>Suggested next</h3>
                        {routine && <button type="button" className="btn small" disabled={pending} onClick={() => void send(routine.prompt, "text", undefined, routine)}>Use your routine</button>}
                        {!!suggestions?.length && <Chips items={suggestions} disabled={pending} onSend={(prompt) => void send(prompt)} />}
                      </div>;
                    })()}
                  </div>
                ) : turn.error ? (
                  <div className="chat-error" role="alert">
                    <p>{turn.error}</p>
                    <button type="button" className="btn small" disabled={pending} onClick={() => void send(turn.question, turn.inputMode, turn, turn.routine)}>Retry</button>
                  </div>
                ) : <p className="assistant-working" role="status"><span className="working-dot" />Reading your workspace…</p>}
              </article>
            ))}
            <div ref={end} />
          </div>
        </div>
      )}
      {drawer && !inThread && <div className="context-suggestions"><Chips items={jobSuggestions} disabled={pending} onSend={(prompt) => void send(prompt)} /></div>}
      <form className="chat-composer" ref={form} onSubmit={(event) => { event.preventDefault(); sendDraft(); }}>
        <textarea ref={input} aria-label="Message Amber" placeholder={context.job_id ? "Ask about this job…" : "Message Amber…"} rows={1} maxLength={8000} value={session.draft}
          onChange={(event) => {
            const draft = event.currentTarget.value;
            patch((s) => ({ ...s, draft, draftMode: draft.trim() ? s.draftMode : undefined }));
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              sendDraft();
            }
          }}
        />
        {(voice.state === "pending-send" || voice.error || voice.state === "transcribing" || voice.state === "listening" || voice.state === "speaking") && (
          <div className="voice-status" role="status">
            {voice.state === "pending-send" ? <>
              <span>Sending… {voice.pendingText}</span>
              <button type="button" className="btn ghost small" onClick={voice.cancelPending}>Cancel</button>
              <button type="button" className="btn ghost small" onClick={() => {
                const text = voice.takePendingForEdit();
                patch((s) => ({ ...s, draftMode: "voice", draft: [s.draft.trim(), text].filter(Boolean).join(" ") }));
                input.current?.focus();
              }}>Edit</button>
            </> : <span>{voice.error || { listening: "Listening…", transcribing: "Transcribing…", speaking: "Amber is speaking…" }[voice.state as "listening" | "transcribing" | "speaking"]}</span>}
          </div>
        )}
        <div className="composer-controls">
          {(inThread || drawer) && <button type="button" className="btn ghost small chat-mute" aria-pressed={voice.muted} onClick={() => voice.setMuted(!voice.muted)}>{voice.muted ? "Voice muted" : "Mute voice"}</button>}
          {!available ? <span className="chat-error">Amber can’t answer right now</span>
            : brief?.status?.voice.available === false ? <span className="chat-error">Voice is unavailable</span> : null}
          {!home && (
            <div className="compact-voice amber-voice-shell" ref={compact}>
              <VoicePill size="compact" state={voice.state} level={voice.level} onActivate={activateVoice} />
            </div>
          )}
          {busy ? <button type="button" className="btn small chat-stop" onClick={() => {
            controller.current?.abort();
            voice.stop();
          }}>Stop</button>
            : <button type="submit" className="btn primary icon-only chat-send" disabled={!session.draft.trim() || !available} aria-label="Send message"><Icon name="send" /></button>}
        </div>
      </form>
      {home && (
        <div className="home-work">
          {!!brief?.requests.length && !briefError && (
            <section aria-labelledby="needs-heading">
              <h2 id="needs-heading">Needs you</h2>
              <div className="home-requests">
                {brief.requests.slice(0, 3).map((item) => {
                  const action = brief.actions.find((candidate) => candidate.request_id === item.hitl_id && isReview(candidate));
                  const label = item.display_title ?? item.title;
                  const jobGoal = brief.jobs.find((job) => job.job_id === item.job_id)?.goal_text;
                  return action ? (
                    <button type="button" className="home-request" key={item.hitl_id} aria-label={label} onClick={() => openReview(action)}>
                      <span className="assistant-card-icon"><Icon name="inbox" /></span>
                      <span><strong>{label}</strong>{jobGoal && <small>{jobGoal}</small>}</span>
                      <Icon name="arrow" />
                    </button>
                  ) : (
                    <article className="home-request" key={item.hitl_id}>
                      <span className="assistant-card-icon"><Icon name="inbox" /></span>
                      <div><h3>{label}</h3>{jobGoal && <p>{jobGoal}</p>}</div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}
          <Chips items={homeSuggestions} disabled={pending} onSend={(prompt) => void send(prompt)} />
        </div>
      )}
    </div>
  );

  return drawer ? <dialog ref={dialog} className="context-dialog" aria-label="Ask Amber in context" onCancel={onClose}>{content}</dialog> : content;
}
