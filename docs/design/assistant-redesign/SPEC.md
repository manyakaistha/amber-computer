# Amber assistant redesign: owner spec and shared contract (iteration of 4 Dec 2026)

Branch `design/assistant-redesign`, based on `design/independent-workspace@34e511b` (PR #61). This file is the single source of truth for the workers in this iteration. Only the coordinator edits it.

## Owner direction (latest; overrides older docs where they conflict)

1. **A ChatGPT-like assistant.** A user talks or types and gets answers. Each answer ends with suggested next tasks or CTAs for what was asked. It should feel conversational and interactive, not like a dashboard.
2. **Professional, coherent and consistent.** The current UI reads as a student project. Use one type scale, one spacing scale, one radius scale, one elevation/material system and one button family everywhere. Keep the established palette (cool ivory/teal glass, deep teal primary) and premium materials. Buttons are **recessed, not embossed**. Avoid generic AI-app styling, decorative metrics and clutter.
3. **Voice pill.** No "Dictate" label. Show a pill-shaped gradient bead at the centre of the home page (think of ChatGPT's voice mode). It reacts to real microphone RMS. When the user starts speaking, the chat page eases open (a shared-element transition from the centre pill into the thread). The mode is hands-free: a pause of about 1.2 s of silence ends the turn. A visible 2 s "Sending… · Cancel / Edit" window follows, then the message is sent automatically. Amber **speaks a short summary of the reply** with browser `speechSynthesis`, behind a mute toggle. **The microphone is gated (not listening) while Amber speaks.** Typed input still works the same way.
4. **Agentic.** Amber can start jobs, answer the information requests that jobs need, and stage drafts directly from chat. If the user explicitly says "handle it" or "do it end to end", Amber carries out the non-money steps without further prompts. **Money actions** (approve award, create a PO draft, anything committing spend) always show a review card in the thread with the facts and the consequence. The final confirmation for a money action must be **typed** (`confirm` / `yes, approve`) or **tapped**, never spoken. Voice can request and stage money actions but cannot confirm them.
5. **History.** There is no permanent empty sidebar. A slim rail expands only once conversations exist and shows at most 3–4 recent chats. A "Your routines" area lists frequent or recent workflows that can be rerun with one tap, so repetitive work doesn't need to be spoken again.
6. **Routines (minimal real slice).** Durable conversation storage is required. A detector runs every 2 days (and a weekly audit) to find repeated requests. It turns them into saved workflows: a parameterised request plus an action plan, reused when a similar request arrives. Anything that isn't actually working is labelled design-only in the docs and never presented as complete.
7. Keep: the top navigation (Ask Amber, Inbox, Jobs, Connections), search, the tiny floating Activity control, "Explain it to me" with visible job, page and request context, concise summaries, progressive detail, and contextual action cards. Do not spoon-feed navigation instructions.

## Invariants (must hold in every change)

- Chat uses only authorized, current backend facts. Never invent supplier names, prices, dates, owners, completion states or successful actions.
- Tenant/project filtering happens before any model input. **Decision nonces never enter model context.**
- The model never executes anything. It may only reference **server-issued action IDs** from the current snapshot. Suggested CTAs and follow-up chips are either server-issued action IDs or plain prompt text that the user sends as a new message.
- Executing an action goes through `POST /api/assistant/actions/{action_id}/execute`. The server re-reads state, binds to the **current** HITL nonce and evidence state, and calls the same internal path as `/api/hitl/{id}/resolve`. A stale nonce or changed evidence is rejected (`409 STALE`), and the UI must show that.
- A money action is first **staged** as a pending confirmation record that is bound to request ID, nonce and evidence hash. It executes only when (a) the user taps Confirm on that card, or (b) the user's next **typed** message matches the confirmation grammar *and* exactly one pending money confirmation exists in that thread. The server matches this deterministically and never asks the model. A voice-originated message (`input_mode: "voice"`) can never confirm money. *(As shipped: a spoken "confirm" leaves the stage live, and Amber replies that a typed or tapped confirmation is needed. Any other next turn expires the stage, which the UI shows as `"expired"` with "Review again".)*
- A draft is not an issued PO. Workflow completion is not proof of external delivery. Pending feedback comes before server-confirmed success, and every success shows the actual receipt.
- Recording never approves anything. Track cleanup, cancel and permission-denied states stay intact.

## API contract (new and changed; all under `/api`, same bearer/identity boundary)

> **As shipped (differences from the plan below):**
> - Chat replies carry `text` (the summary), `sections[].heading`, `provider` and `model`. They also carry the optional `review {facts[], details[], consequence, citation_ids[]}`, `routine_id`, `outcome {kind, text, receipt_ids}` and `guard {removed}` fields.
> - `actions[].state` adds `"confirming"` and `"expired"`.
> - `actions[].receipt` persists and replays through `GET /assistant/threads/{id}`.
> - Assistant-side `reject` is not implemented; rejecting stays in the existing review flow.
> - Routines replay a saved prompt; they do not generate multi-step plans.

```
POST /assistant/chat
  req:  { message, page_context, thread_id?, input_mode: "text"|"voice", history? }
  resp: { thread_id, message_id, summary, sections:[{title, body|bullets}], spoken_summary,
          actions:[Action], suggestions:[{label, prompt}], as_of, page_context,
          executed:[Receipt]? }
  # The server persists both turns when thread_id is given or created.

Action = { id, kind: "open_review"|"start_job"|"answer_request"|"approve"|"reject"|"run_routine",
           label, consequence, money: bool, state: "available"|"staged"|"done"|"stale",
           job_id?, request_id? }

POST /assistant/actions/{id}/stage    -> { action (state:"staged"), review:{facts[], consequence} }
POST /assistant/actions/{id}/execute  { thread_id, confirm: true, input_mode }
                                      -> 200 { receipt } | 409 { error:{code:"STALE"} } | 403
GET  /assistant/threads?limit=4       -> [{ id, title, updated_at, job_id?, preview }]
GET  /assistant/threads/{id}          -> { id, title, messages:[...] }
DELETE /assistant/threads/{id}
GET  /assistant/routines              -> [{ id, title, prompt, uses, last_used, source:"detected"|"saved" }]
POST /assistant/routines/{id}/run     -> same shape as /assistant/chat
POST /assistant/routines/detect       # also run by the scheduler: every 2 days detect, weekly audit
```

Storage uses the existing harness SQLite (a new tenant- and actor-scoped table) or a sibling DB under the demo `--dir`. Never use browser storage for history.

## Verification standard

Every claim is backed by a real run against the demo app (`scripts/demo.py --manual-rev-b --ui dev`, with `AMBER_ASSISTANT_PROVIDER=codex`, `AMBER_TRANSCRIPTION_PROVIDER=local`). Use Playwright screenshots at 1440×1000, 820×960 and 390×844. `scripts/verify_conversation.py` and the other `verify_*` scripts must be updated deliberately to the new rules. Add assertions for:

- hands-free auto-send with a cancel window;
- the mic gated during TTS;
- a voice message never confirming money;
- a typed confirmation executing exactly once;
- a stale nonce through the chat path → 409 with no ledger write;
- history persisting across a reload.

## Frontend voice interface (owned by the voice slice, consumed by the chat slice)

`apps/mission_control/src/conversation/useVoiceSession.ts`:

```ts
type VoiceState = 'idle'|'listening'|'transcribing'|'pending-send'|'speaking'|'error'|'denied';
useVoiceSession(opts: { transcribe(blob: Blob): Promise<string>; onSend(text: string): void;
  silenceMs?: number /*1200*/; autoSendDelayMs?: number /*2000*/; maxMs?: number /*90000*/ })
 => { state: VoiceState; level: number /*0..1 live RMS*/; pendingText: string; error?: string;
      start(): void; stop(): void; cancelPending(): void; takePendingForEdit(): string;
      speak(text: string): void; stopSpeaking(): void; muted: boolean; setMuted(m: boolean): void }
```

Rules:
- `speak()` stops capture first and resumes listening only if the session was hands-free, once speech ends. The mic is never open while speaking.
- `onSend` is always called with `input_mode: "voice"` semantics.
- `<VoicePill state level size="hero"|"compact" onActivate>` in `VoicePill.tsx` / `VoicePill.css` renders the gradient bead pill. It reuses the WebGL surface from `VoiceBead.tsx`, falls back to static CSS, and honours reduced motion.

## Slices and file ownership (disjoint)

| Slice | Owner | Files |
| --- | --- | --- |
| BE: threads, actions, confirmation, routines | Codex @ omarchyhost | `apps/amberd/**`, `evals/test_assistant_*.py`, new `evals/test_assistant_agentic.py` |
| FE-voice: hands-free session, TTS, pill | Hydrogen @ Mac | `src/conversation/useVoiceSession.ts`, `VoicePill.tsx`, `VoicePill.css`, `VoiceBead.*` |
| FE-chat: design system, shell, chat thread, rail, routines UI, open-on-speech transition | Codex @ omarchyhost | everything else under `apps/mission_control/src/**` |
| FE-pages (after FE-chat merges): Inbox, Jobs, job detail, Connections restyled on the new tokens | later | the page/panel files |
| Verify scripts and docs | coordinator | `scripts/verify_*.py`, `docs/design/**` |
