# Tern final live verification

Base commit `6860d55d2cad03f5aa662efa2ffbc3bc2bc11e15` on `design/assistant-redesign`. The live region fix is `268bbb8`. The scroll and review spacing fix is `81425d67235d4f230ea204a13601737fa944b6ad`. The frontend fixes leave the backend and its evals unchanged.

Each live verifier started a fresh local demo. The specialist workflows used deterministic replay and the assistant used the live Codex provider with local faster-whisper tiny.en transcription. The stale-only verifier started a completed replay with `--finish`. All other demos started with `--manual-rev-b`.

The demo command template below uses an absolute data path under the isolated worktree. Each `AMBER_TOKEN` came from a private file with mode `0600`. The runner exported `AMBER_ASSISTANT_PROVIDER=codex`, `AMBER_TRANSCRIPTION_PROVIDER=local`, and `HF_HUB_OFFLINE=1`. `AMBER_ASSISTANT_DIAGNOSTICS_DIR` pointed to the demo data path's private diagnostics directory.

```bash
uv run --no-sync --all-packages --extra voice python "$PWD/scripts/demo.py" --dir "$run_dir" --manual-rev-b --ui dev --amberd-port 9340 --demo-port 9350 --ui-port 5823
```

The independent UI checks used Playwright Chromium 159.0.8154.6 via `PATH="$PWD/var/bundled-bin:$PATH"`. The symlink named `chromium` pointed to Playwright's installed Chromium binary.

## Results

| Check | Exact verifier command | Result |
|---|---|---|
| Production build | `npm run build --prefix apps/mission_control` | PASS at the base and after both product fixes. |
| Focused evals | `uv run --all-packages pytest -q evals/test_assistant_providers.py evals/test_assistant_disconnect.py evals/test_e1_enterprise_auth.py evals/test_assistant_agentic.py evals/test_assistant_claim_guard.py` | PASS. 107 passed. |
| Full eval suite | `uv run --all-packages pytest -q evals` | FAIL. 1 failed, 728 passed, 6 skipped. The only failure was the known baseline `test_inbound_mcp_end_to_end`. The quote-amend tests passed. |
| Assistant UI capture at base | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/capture_assistant_ui.py --url http://127.0.0.1:5823 --audio var/brief.wav --out var/results/capture` | FAIL. The live region announced Synthetic for a visible Sample supplier tag. |
| Assistant UI capture after live region fix | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/capture_assistant_ui.py --url http://127.0.0.1:5823 --audio var/asr/en-us+f3-154.wav --out var/results/capture-fixed` | FAIL at the 390 px newest reply alignment assertion. The live region and desktop viewport assertions passed. Observed 0 live and 1 simulated chat 503 responses. |
| Conversation | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_conversation.py --url http://127.0.0.1:5823 --audio var/confirm.wav --out var/results/conversation-fixed` | PASS. Real voice transcription returned Confirm. Voice approval created zero drafts. Typed confirmation and stale replay left exactly one draft. |
| Agentic HTTP | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_assistant_agentic.py --base http://127.0.0.1:9340 --demo-log var/results/agentic/private.env --expect-expiry --expect-outcome --out var/results/agentic` | PASS. All 9 steps passed, including expiry, outcome, and stale replay. |
| Navigation | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_navigation.py --url http://127.0.0.1:5823 --out var/results/navigation` | PASS. Activity worked by hover, click, keyboard, and touch. |
| Brand | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_brand.py --url http://127.0.0.1:5823 --out var/results/brand` | PASS. Tern navigation, icon, and live chat avatar rendered. |
| Voice pill motion | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_voice_pill_motion.py --url http://127.0.0.1:5823 --audio var/motion.wav --out var/results/voice-motion` | FAIL. The capture collected two pre-speech silence frames. The script requires four. |
| Voice session | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_voice_session.py --url http://127.0.0.1:5823 --audio var/brief.wav --out var/results/voice-session` | PASS. All 11 checks passed. Tiny.en misheard part of the synthesized briefing sentence. |
| Independent UI | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_independent_ui.py --url http://127.0.0.1:5823 --out var/results/independent` | PASS. Bundled Chromium rendered the PDF citation highlight and the revised approval created one draft. |
| Independent UI stale replay | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_independent_ui.py --url http://127.0.0.1:5823 --stale-only --out var/results/independent-stale` | PASS. The previous decision returned STALE_NONCE. The draft count stayed at one. |
| Manager requests | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_manager_requests.py --url http://127.0.0.1:5823 --db /home/manya/wt/amber-final2/var/f2.X3Hh/harness.db --out var/results/manager` | PASS. Intake and choice persisted with zero external effects. |
| Mobile mid-speech evidence | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/capture_pill_mobile.py --url http://127.0.0.1:5823 --audio var/motion.wav --out var/results/mobile-pill` | PASS. The home view showed the listening pill and active microphone meter. |
| Voice pill motion, longer speech | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_voice_pill_motion.py --url http://127.0.0.1:5823 --audio var/motion-long.wav --out var/results/voice-motion-long` | FAIL. The capture again collected two pre-speech silence frames. |
| Voice pill motion, extended clip | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_voice_pill_motion.py --url http://127.0.0.1:5823 --audio var/motion-extended.wav --out var/results/voice-motion-extended` | FAIL. The capture passed the silence and speech frame assertions. The state was still transcribing at the pending-send deadline. |
| Confirm sheet and outcome evidence | `uv run --no-sync --all-packages --extra voice --with playwright python var/supplemental.py --url http://127.0.0.1:5823 --out var/results/sheet-capture` | PASS. Both footer buttons fit without scrolling at both sizes. The approval created a draft. |
| Review viewport before scroll fix | `uv run --no-sync --all-packages --extra voice --with playwright python var/verify-money-viewport.py --url http://127.0.0.1:5823 --out var/results/viewport-retry` | FAIL at 390 px. Confirm started below the chat viewport, and Jump to latest appeared without a user scroll. Desktop passed. The typed confirmation still produced an unissued draft receipt. |
| Voice pill motion after the full evals | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_voice_pill_motion.py --url http://127.0.0.1:5823 --audio var/motion-quiet.wav --out var/results/voice-motion-quiet` | FAIL. Six speech frames met the threshold. The verifier requires eight. |
| Final assistant UI capture | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/capture_assistant_ui.py --url http://127.0.0.1:5823 --audio var/asr/en-us+f3-154.wav --out var/results/capture-final` | PASS. The latest reply and Confirm fit at 1440 px and 390 px. Manual scrolling preserved the reader's position. Observed 0 live and 1 simulated chat 503 responses. |
| First conversation launch after scroll fix | `bash var/run-verifier.sh conversation-final scripts/verify_conversation.py --url http://127.0.0.1:5823 --audio var/confirm.wav` | INCONCLUSIVE. The local demo timed out while seeding the quote, before Playwright ran. |
| Conversation after scroll fix | `uv run --no-sync --all-packages --extra voice --with playwright python scripts/verify_conversation.py --url http://127.0.0.1:5823 --audio var/confirm.wav --out var/results/conversation-release` | PASS. The spoken Confirm turn left the ledger unchanged. Typed confirmation created one draft, and stale replay added no effects. |

The voice motion verifier failed in each run above. The separate mid-speech evidence and voice session checks passed.

## Defects and reruns

- At the base commit the reply's supplier tag read **Sample** while the corresponding live announcement read **Synthetic**. `Conversation.tsx` now uses the reply's `WorkspaceText` renderer for announcements. The fresh capture passed the announcement check before it reached the mobile scroll assertion.
- At 390 px an automatic scroll left **Jump to latest** visible and placed **Confirm** below the chat viewport. `Conversation.tsx` now retains follow mode when layout updates move older messages and preserves reader scroll when the reader moves up. `chat.css` compacts the mobile review card while keeping 44 px targets. The final capture passed at both sizes.
- The first full eval invocation ended with SIGTERM. The full-suite result above is from a detached rerun of the same command. The first conversation launch did not reach Playwright because the local runner was edited while active. The conversation runs in the table used fresh demos.
- Chromium serializes the shell's squircle as `superellipse(2)`. The supplemental check accepts both spellings. A subsequent seed timed out while the Cobalt quote parser was still running. The fresh confirm sheet run passed.

## Screenshots

| View | 1440 × 1000 | 390 × 844 |
|---|---|---|
| Home | [1440](home-1440.png) | [390](home-390.png) |
| Thread | [1440](thread-1440.png) | [390](thread-390.png) |
| Money review | [1440](money-review-1440.png) | [390](money-review-390.png) |
| Confirmation outcome in the job | [1440](outcome-1440.png) | [390](outcome-390.png) |
| Tern receipt | [1440](receipt-1440.png) | [390](receipt-390.png) |
| Inbox | [1440](inbox-1440.png) | [390](inbox-390.png) |
| Job | [1440](job-1440.png) | [390](job-390.png) |
| Confirm sheet | [1440](confirm-sheet-1440.png) | [390](confirm-sheet-390.png) |
| Activity | [1440](activity-1440.png) | [390](activity-390.png) |
| Connections | [1440](connections-1440.png) | [390](connections-390.png) |
| Mid-speech voice pill | [1440](home-mid-speech-1440.png) | [390](home-mid-speech-390.png) |

The Tern mark and labels rendered at both sizes. The shell used squircle corners with equal insets of 28 px on desktop and 16 px on mobile. The Activity and Sandbox demo controls had separate bounds. The three Suggested next chips were fully visible at 390 px above the composer.

The confirmation sheet showed **Cancel** and **Confirm approval** without scrolling. The job displayed **Decision recorded** and an unissued purchase order draft. The Tern receipt describes the drafting outcome and keeps raw receipt fields collapsed under **Technical details**. The desktop and mobile mid-speech frames show the listening cue and active microphone meter.

The evidence files passed a byte scan and an OCR scan for the demo tokens.
