# Assistant redesign (PR #66, stacked on #61)

This branch follows the owner's 4 Dec direction; see [SPEC.md](SPEC.md). Where the two disagree, it overrides [CHAT-AND-VOICE.md](../independent-workspace/CHAT-AND-VOICE.md) on three points: hands-free auto-send, spoken replies, and chat-executed actions.

## What changed

- **One design system.** Six overlapping stylesheets were replaced by tokens in `design.css`, plus `shell.css`, `chat.css` and `pages.css`. The new system has one type scale, a 4px grid, one radius set, one card style, one section header, and one recessed button family. Page titles are serif; everything else is sans. Every page shares one left edge.
- **ChatGPT-style assistant.**
  - Home is a calm, centred stage: greeting, live status, the voice pill, the composer, and up to three "Needs your decision" cards.
  - Each answer gives a concise summary, then inline action cards, collapsed Details, a Context & sources disclosure, and Suggested next chips.
  - The user can Stop or Retry, and screen readers hear each new answer through a live region.
- **Voice.**
  - The pill sits in the centre and carries no "Dictate" label.
  - The chat eases open when the user starts speaking.
  - A pause sends the message, after a 2-second window where the user can Cancel or Edit. The window pauses on focus or hover, and Esc cancels.
  - Amber speaks a short summary of its reply, and the microphone is closed while it speaks. A mute control sits beside the composer.
- **Agentic actions.**
  - Chat can start jobs, answer intake questions, and stage reviews. An explicit, un-negated "handle it" runs non-money steps end to end.
  - Money actions show a review card with plain-language facts and the consequence "Approval creates an unissued draft. No supplier notification." They run only after a typed `confirm` (the user's very next typed turn) or a tap.
  - A spoken "confirm" never approves; Amber asks for a typed or tapped confirmation instead.
  - The existing nonce, evidence and stale checks still apply (409 STALE). Receipts are persisted and shown again after a reload.
  - A server-built `outcome` and an evidence-checked claim guard stop the model asserting success, or calling a draft "issued".
- **History and routines.**
  - Conversations are stored durably, scoped by tenant and actor.
  - A rail appears only once conversations exist and shows up to four.
  - A routines slice detects repeated requests every 2 days and runs a weekly audit. Each routine is offered as a "Run again" saved prompt.
- **Copy and consistency.**
  - A pending decision is always called "Needs your decision", and revisions are always called "Revision A".
  - Vendor codes are replaced by names, and fixture names carry a "Synthetic" tag.
  - Times show local time with a short zone label.
  - Raw system codes appear only behind Details, and document names are in plain language.

## Verification

All of this ran on the Mac Mini against `scripts/demo.py --manual-rev-b --ui dev` with `AMBER_ASSISTANT_PROVIDER=codex` (gpt-6.1-terra) and `AMBER_TRANSCRIPTION_PROVIDER=local`.

- **Backend:** `uv run --all-packages pytest -q evals/test_assistant_providers.py evals/test_assistant_disconnect.py evals/test_e1_enterprise_auth.py evals/test_assistant_agentic.py evals/test_assistant_claim_guard.py` gives 97 passed (the provider is mocked at the model boundary).
- **Live agentic HTTP path:** `python3 scripts/verify_assistant_agentic.py --base … --demo-log … --expect-expiry --expect-outcome` → 9/9 PASS on the final head `c5a98c1` ([evidence/verify/final-c5a98c1](evidence/verify/final-c5a98c1/)) and earlier on `fe12c81`.
- **Voice:** `scripts/verify_voice_session.py` passes 11 checks. It uses a speech file played through Chromium's fake microphone and a labelled `speechSynthesis` shim. See [evidence/voice/](evidence/voice/).
- **UI:** `scripts/capture_assistant_ui.py` runs at 1440, 820 and 390 widths. It asserts:
  - no page errors and no horizontal overflow;
  - every target is at least 44px at 390;
  - focus is never lost to BODY after voice activation;
  - an aria-live region exists;
  - no raw codes (`V-X`, `GMT±`, `P80`, `engine clock`) appear outside Details.
  See [evidence/fe/](evidence/fe/).
- **Independent reviews:** a Terra UX/accessibility review, a Terra contract/safety review, and Haiku usability probes before and after. They are in [probes/](probes/), and their findings were applied in later commits.

## Limitations (not complete; do not present as such)

- **Routines** replay saved prompts. They do not generate parameterised multi-step plans or new tools automatically.
- **Assistant-side reject** is not implemented; reject stays in the existing review flow.
- **Spoken replies** use browser `speechSynthesis`, whose quality varies by OS. Audible output and automatic resumption of listening after speech were not observed in headless Chromium.
- **Transcription quality** was not tested with real speakers. A fixture phrase was misheard once ("Brief" became "Breathe"), which is why Edit stays easy to reach. No human-microphone session or screen-reader session has been run.
- **Hosted transcription** (Grok/Groq) still needs credentialed testing.
- **The Codex CLI provider** depends on the owner's ChatGPT plan quota. When the quota is exhausted, chat honestly returns "Amber can't answer right now".
- **Integration:** not reconciled with `integration/54-followup`. #61 already conflicts there, and this branch inherits those conflicts. Nothing is merged or deployed.
