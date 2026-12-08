# Assistant redesign (PR #66, stacked on #61)

The product is now called **Tern**. The latest verification, with screenshots at 1440 and 390 px, is in [evidence/tern-final/](evidence/tern-final/README.md).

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
  - Tern speaks a short summary of its reply, and the microphone is closed while it speaks. A mute control sits beside the composer.
- **Agentic actions.**
  - Chat can start jobs, answer intake questions, and stage reviews. An explicit, un-negated "handle it" runs non-money steps end to end.
  - Money actions show a review card with plain-language facts and the consequence "Approval creates an unissued draft. No supplier notification." They run only after a typed `confirm` (the user's very next typed turn) or a tap.
  - A spoken "confirm" never approves; Tern asks for a typed or tapped confirmation instead.
  - The existing nonce, evidence and stale checks still apply (409 STALE). Receipts are persisted and shown again after a reload.
  - A server-built `outcome` and an evidence-checked claim guard stop the model asserting success, or calling a draft "issued".
- **History and routines.**
  - Conversations are stored durably, scoped by tenant and actor.
  - A rail appears only once conversations exist and shows up to four.
  - A routines slice detects repeated requests every 2 days and runs a weekly audit. Each routine is offered as a "Run again" saved prompt.
- **Neo-skeuomorphic depth (stronger than the pre-redesign UI).**
  - The app sits on a raised, beveled sheet over a grey-green canvas.
  - The composer, nav track and review facts sit in deep teal-tinted recessed wells; cards and chips are raised and sink when pressed.
  - The voice pill sits in a cradle with a raised rim. The drawer, Activity panel and dialogs use frosted glass with a raised edge.
  - Text contrast is AA or better (lowest measured 5.54:1) and focus rings are at least 3.50:1. See [evidence/neo2](evidence/neo2/).
- **Chat reliability.** The occasional "can't answer" (503) was a Codex CLI call that ran past amberd's 90-second limit. Codex now gets 50 s, then one 40 s retry after a timeout, inside the same 95-second API deadline. The stalled process is reaped first. See [evidence/final-503](evidence/final-503/).
- **Tern rename.** The UI, voice label, chat avatar, favicon and HITL ticket text say Tern, using one shared name (`brand.ts`, `amber_harness/brand.py`, `scripts/brand.py`). The mark is the new swept-wing icon ([evidence/brand/](evidence/brand/)). Internal identifiers (`amberd`, `AMBER_*`, `X-Amber-Project`, `amber_*` packages) are unchanged on purpose.
- **Shell polish.** The app sheet keeps an even edge margin with squircle corners, and Activity is a floating control that opens as a card (desktop) or sheet (390 px) over the content instead of taking a column.
- **Flowing voice pill.** The pill's gradient flows and reacts to the microphone level, stays static at rest, and has a reduced-motion fallback ([evidence/pill2/](evidence/pill2/)).
- **Copy and consistency.**
  - A pending decision is always called "Needs your decision", and revisions are always called "Revision A".
  - Vendor codes are replaced by names, and fixture names carry a "Synthetic" tag.
  - Times show local time with a short zone label.
  - Raw system codes appear only behind Details, and document names are in plain language.

## Verification

All of this ran on the Mac Mini against `scripts/demo.py --manual-rev-b --ui dev` with `AMBER_ASSISTANT_PROVIDER=codex` (gpt-6.1-terra) and `AMBER_TRANSCRIPTION_PROVIDER=local`.

- **Backend:** `uv run --all-packages pytest -q evals/test_assistant_providers.py evals/test_assistant_disconnect.py evals/test_e1_enterprise_auth.py evals/test_assistant_agentic.py evals/test_assistant_claim_guard.py` gives 97 passed (the provider is mocked at the model boundary).
- **Live agentic HTTP path:** `python3 scripts/verify_assistant_agentic.py --base … --demo-log … --expect-expiry --expect-outcome` → 9/9 PASS on omarchy after the timeout fix ([evidence/final-503](evidence/final-503/)), and earlier on the Mac at `5be36d1`, `c5a98c1` and `fe12c81`.
- **Voice:** `scripts/verify_voice_session.py` passes 11 checks. It uses a speech file played through Chromium's fake microphone and a labelled `speechSynthesis` shim. See [evidence/voice/](evidence/voice/).
- **UI:** `scripts/capture_assistant_ui.py` runs at 1440, 820 and 390 widths. It asserts:
  - no page errors and no horizontal overflow;
  - every target is at least 44px at 390;
  - focus is never lost to BODY after voice activation;
  - an aria-live region exists;
  - no raw codes (`V-X`, `GMT±`, `P80`, `engine clock`) appear outside Details.
  See [evidence/fe/](evidence/fe/).
- **Final merged head `15c979c` (Mac):** build, the 98 focused tests, the live UI capture (0 live 503s) and `verify_conversation.py` all passed. In that run a voice confirm left 0 effects, a typed confirm created exactly 1 draft, and a stale replay returned 409. See [evidence/mac-15c979c](evidence/mac-15c979c/).
- **Full eval suite (omarchy, with the fix):** 719 passed, 1 failed, 6 skipped. The failure is `test_inbound_mcp_end_to_end`, which also fails on the `34e511b` base. `test_54_quote_amend` failed twice in earlier full runs under heavy load and passed in the final full run and in isolation; its cause is not established.
- **Legacy scripts (omarchy, with the fix):** `verify_navigation`, `verify_manager_requests` and `verify_independent_ui` (normal and stale) passed.
- **Independent reviews:** a Terra UX/accessibility review, a Terra contract/safety review, and Haiku usability probes before and after. They are in [probes/](probes/), and their findings were applied in later commits.

- **Tern final (`87a1b70`):** build, the 5 focused eval files (106 passed), the full suite (727 passed, 1 known baseline failure) and all live verifiers passed on fresh demos. `verify_conversation` failed on the base head until a voice auto-send bug was fixed. See [evidence/tern-final/](evidence/tern-final/README.md) for the per-check table and the 1440/390 screenshots.

## Limitations (not complete; do not present as such)

- **Routines** replay saved prompts. They do not generate parameterised multi-step plans or new tools automatically.
- **Assistant-side reject** is not implemented; reject stays in the existing review flow.
- **Spoken replies** use browser `speechSynthesis`, whose quality varies by OS. One headed Chromium run with real speech observed the reply ending, the mic tracks closing and listening resuming. Headless runs use a labelled shim.
- **Transcription quality** was not tested with real speakers. A fixture phrase was misheard once ("Brief" became "Breathe"), which is why Edit stays easy to reach. No human-microphone session or screen-reader session has been run.
- **Hosted transcription** (Grok/Groq) still needs credentialed testing.
- **The Codex CLI provider** depends on the owner's ChatGPT plan quota. When the quota is exhausted, chat honestly returns "Tern can’t answer right now". The timeout retry has had 4 clean runs after the fix, a small sample for an intermittent fault.
- **The history rail** repeats a chat's preview as its title.
- **Routine timers** (2-day detection and weekly audit) have not been observed firing on schedule; detection was triggered manually.
- **Integration:** not reconciled with `integration/54-followup`. #61 already conflicts there, and this branch inherits those conflicts. Nothing is merged or deployed.
- **PDF citations need a recent browser.** pdf.js uses `Map.prototype.getOrInsertComputed`, which Chromium 143 (Playwright 1.57's bundled browser) lacks, so `verify_independent_ui.py` only passes on Chrome 158. Older browsers would show a broken PDF viewer.
- **Tern rename scope.** Outbound email and tracker markers (`Amber reference:`, `Amber transition:`) and the MCP server instructions still say Amber, because reconcile matches the marker and the server name is frozen.
- **Not re-checked in this pass:** human-microphone and screen-reader sessions, hosted transcription, and routine timers firing on schedule.
