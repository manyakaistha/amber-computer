# Chat and voice workspace

Amber now opens in **Ask Amber**. A recessed composer, live review card and collapsed work list replace the dashboard as the first contact. Inbox, Jobs, Connections, search and the floating activity control remain available. Contextual chat opens over a job without losing the underlying review. The current page, selected job and request travel with each question. Conversation history stays separate for each job and the workspace, in memory for the current tab.

A response starts with a short summary, puts its current review action nearby, then groups the supporting detail. Review actions open the existing proposal, evidence and confirmation path. Chat never calls an approval, orders a package, sends mail or changes a constraint. Action identifiers come from the server and are checked again after generation; the existing review still validates current state and nonce when a decision is submitted. Draft, issued and delivered remain separate business states.

The dictation bead uses a small WebGL gradient surface with actual microphone RMS input and a static CSS fallback. Click toggles recording; holding starts recording and release stops it. Recording, transcribing, cancel and error states remain visible. The transcript is inserted into the editable composer, with light spacing/capitalization/punctuation cleanup. Sending remains a separate action. Native textarea input also accepts ordinary keyboard, paste and system dictation; Wispr Flow itself was not available for a product-specific test.

## References and ownership

[Reference dossier](CHAT-REFERENCES.md) records pinned T3 Code and LearnHarness source paths and licenses. We adapted interaction patterns, not LearnHarness AGPL implementation code. The supplied Adaption and product-design references, Anthropic frontend-design skill and original glass/shader repository snapshots remain under [bundled resources](../2026-12-03/references/).

A Terra agent researched those references, implemented the bounded provider module and voice control in disjoint files, and reviewed the integration. The coordinator implemented context/authorization, the chat surface and navigation, then exercised the real path. Terra's second screenshot critique produced the compact phone header, action placement near the summary, and clearer listening/cancel treatment. Screenshot opinions are distinct from runtime verification.

## Local setup

The existing demo still replays procurement specialists deterministically. Assistant opt-in is independent of `--live`; starting chat does not turn procurement into a live paid run.

```bash
codex login status
AMBER_ASSISTANT_PROVIDER=codex AMBER_TRANSCRIPTION_PROVIDER=local \
  uv run --all-packages --extra voice python scripts/demo.py \
  --manual-rev-b --ui dev --dir var/my-chat-demo \
  --amberd-port 8800 --demo-port 8810 --ui-port 5273
```

Use a fresh directory for a clean review fixture. `codex` must already be installed and authenticated; `/usr/bin/chatgpt` on this host launches the desktop app and is not a headless completion API. The configured local assistant runs `gpt-6.1-terra` by default (`AMBER_ASSISTANT_MODEL` overrides it). Its temporary working directory is outside the repository, sandbox is read-only, user config is ignored and known shell/browser/app features are disabled. This is an explicitly enabled local testing adapter, not a claim of a universally tool-free production sandbox. A request disconnect cancels/reaps the owned CLI process; generation has a bounded timeout and concurrency. No ChatGPT subscription/CLI latency or quality comparison with Groq has been measured.

Hosted chat uses `AMBER_ASSISTANT_PROVIDER=router` and the existing configured OpenAI/Anthropic API settings. The assistant excludes the existing general-purpose CLI router adapters. Without a configured provider, the UI says chat is unavailable and retains the real review/job controls. Credentials remain server-side.

For hosted transcription, choose one:

| Setting | Credential | Service |
| --- | --- | --- |
| `AMBER_TRANSCRIPTION_PROVIDER=xai` | `XAI_API_KEY` | Grok speech-to-text, formatted English transcription |
| `AMBER_TRANSCRIPTION_PROVIDER=groq` | `GROQ_API_KEY` | Groq Whisper transcription |
| `AMBER_TRANSCRIPTION_PROVIDER=local` | None | Optional faster-whisper, CPU int8, `tiny.en` default |

Grok/xAI and Groq are different services. Their adapters were checked against official protocols and exercised with mocked HTTP responses; no keys were configured for live API calls. Local transcription was exercised with actual audio. Install the `voice` extra only where local ASR is desired. It pins PyAV below 17 because the current PyAV 18 API rejects the `metadata_errors` argument used by faster-whisper 1.2.1. Model weights download on first local use. The UI caps capture at 90 seconds and 8 MB; the server caps bytes, and local ASR rejects decoded audio beyond 90 seconds. No recording is added to a job or persistent chat store. Cancelling transcription discards its result and stops capture; already-running CPU/HTTP work in a worker thread can finish in the background.

## Context and authorization

`GET /api/assistant/brief` reads live workspace priorities without calling a model. `POST /api/assistant/chat` builds a new read-only snapshot for every question. `POST /api/assistant/transcribe` accepts a bounded multipart audio file. They share the existing bearer/identity boundary.

Tenant/project filtering happens before model input. Middleware supplies visible job identifiers; explicit job context is checked against them. The projection includes job goals/status, current requests, relevant successful outputs, recent action receipts and per-order completion evidence. A named subject in the question can bring matching visible job details into context. It contains no decision nonces. Model output is structured text and server-issued action IDs, never executable commands or arbitrary action URLs. React renders response content as text. Past history is bounded and oldest entries are dropped before current facts. An oversized job context fails honestly rather than inventing a summary.

## Verification and remaining work

[Conversation evidence](conversation-evidence/README.md) records the exact capture SHA, commands, fixture sources and screenshots. `scripts/verify_conversation.py` requires explicit live assistant/local-ASR configuration and real audio input; it is not a canned chat demonstration. Existing connected navigation, source/upload, quote revision, confirmation and persisted-draft paths remain in their existing verification scripts, which now open Inbox explicitly because home is chat.

The local replay is not production ERP/email, and the speech-file microphone test is not a human microphone session. A manager usability study is still needed; no 80% proficiency claim is made. Conversation persistence across refresh, cross-device history, granular per-sentence citation rendering, streaming responses, multilingual dictation quality, hosted-provider credentialed tests and wider-workspace retrieval remain follow-up work. Workspace projection currently lists the latest 100 visible jobs, up to 12 request records and detailed context for up to four relevant jobs; totals and truncation are explicit. The app should not be described as an unlimited enterprise search service. Production service metering and abuse limits should be aligned with the integration branch before deployment.

The branch remains an independent draft for comparison. Its backend base is `70b0f33`; fetched integration head `19412bf` was inspected but not merged. New assistant REST/auth edits must be reconciled with that newer branch during a separately verified integration. Claude's branch is not stopped or changed. Do not merge or deploy until the owner selects a direction.

GitHub status after publishing this revision: PR #61 reports **conflicting** against `integration/54-followup` (`19412bf`). This is a locally verified comparison branch, not a merge-ready integration. Resolve those overlaps in separate integration work and rerun the connected paths before requesting a merge. No merge or rebase was performed in this pass.
