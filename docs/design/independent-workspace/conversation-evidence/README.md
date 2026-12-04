# Chat and voice: observed app evidence

App capture: `fd2a35ddd9ddba26ee59e4d314725082c6c69cc4` on `design/independent-workspace`. Captured on 4 December 2026 from the real Mission Control app and amberd, using the explicitly synthetic Alpha replay. These are browser captures, not generated design mockups. The evidence commit also corrects the verification harness to test microphone denial in a second browser without Chromium's auto-allow microphone flag; app code is unchanged from the capture SHA.

![Chat-first home](chat-home.png)

![Contextual answer with a review action](contextual-dialog.png)

[Full workspace briefing](chat-briefing.png) · [Phone](chat-mobile.png) · [Recording](voice-listening.png) · [Editable transcript](voice-transcript.png) · [Permission denial](microphone-denied.png) · [Persisted draft receipt](draft-receipt.png)

## Reproduce

Start the app using [the local setup](../CHAT-AND-VOICE.md#local-setup). This capture used `var/chat-final.tn3AaX` and ports 8800/8810/5273, with Codex CLI 0.173.0 authenticated through ChatGPT, `gpt-6.1-terra` and local faster-whisper `tiny.en` CPU int8. Procurement/ERP/email specialists use the existing deterministic replay and mock services. No real purchase order or vendor mail is sent.

The audio source was [Whisper's JFK fixture](https://github.com/openai/whisper/blob/main/tests/jfk.flac). Convert it once with `ffmpeg -i <jfk.flac> -ar 48000 -ac 1 -c:a pcm_s16le <jfk.wav>`. Its transcript and measured level samples are in the JSON. This tests wiring, not recognition accuracy or performance against another provider. It is a speech-file microphone session, not a human microphone session.

```bash
uv run --no-project --with playwright python scripts/verify_conversation.py \
  --out var/chat-final-evidence --audio var/assistant-probe/jfk.wav
uv run --no-project --with playwright python scripts/verify_navigation.py \
  --out var/chat-final-navigation
uv run --no-project --with playwright python scripts/verify_independent_ui.py \
  --out var/chat-final-review
uv run --no-project --with playwright python scripts/verify_independent_ui.py \
  --stale-only --out var/chat-final-stale
uv run --all-packages --with playwright python scripts/verify_manager_requests.py \
  --db var/chat-final.tn3AaX/harness.db --out var/chat-final-requests
npm run build --prefix apps/mission_control
uv run --all-packages pytest -q evals/test_assistant_providers.py \
  evals/test_assistant_disconnect.py evals/test_e1_enterprise_auth.py
```

Run the conversation and read-only navigation checks before the approval test, which intentionally revises and resolves the award. Run stale-only before the intake/option test adds jobs. Focused pytest checks can run before starting the voice-enabled server; retain the `voice` extra when synchronizing that environment while it is running.

## Observed results

- [Conversation proof](conversation-verification.json): real Terra replies, selected-job/page context, review cards without ledger writes, workspace/job history separation, actual MediaRecorder and analyser levels, local ASR inserted into editable text, no auto-send, track cleanup, pending-hold cancellation, Stop response, phone/reduced-motion layout, simulated service outage and actual browser permission denial. No browser exceptions.
- [Navigation proof](navigation-verification.json): desktop/tablet/phone, hover/click/keyboard/touch activity, Escape/focus return, top search, real links and no review reflow. No browser exceptions.
- [Connected review proof](review-verification.json): source inspection/return, upload/download byte equality, highlighted PDF, optional read failure/recovery, revised evidence, confirmation and exactly one persisted local draft. No browser exceptions.
- [Stale approval proof](stale-approval-verification.json): `STALE_NONCE`, committed PO effects stayed at one.
- [Intake/option proof](request-verification.json): actual new-job budget edit and note persisted. Multi-option persistence uses an explicitly inert seeded contract fixture, with no external effects; it is not represented as an autonomous provider workflow.
- Build passed. All 26 focused provider, disconnect and enterprise-auth tests passed. HTTP provider protocol tests are mocked; real chat/local-ASR proof comes from the browser replay. The disconnect test owns and reaps an actual child process. Tenant tests prove unauthorized jobs do not enter model input and slow responses cannot resurrect resolved action cards.

Existing bundle-size and dependency-directive warnings remain. Grok/Groq hosted transcription needs configured keys and was not called live. Conversation is in-memory for this tab; human mic quality, durable threads, per-sentence citations and manager proficiency still need further work. [Implementation and limits](../CHAT-AND-VOICE.md).
