# UX Chat P1 Fixes Verification Evidence (`design/assistant-redesign--ux-chat`)

Fixes verified in this branch:
- **P1-4 (Thread follow):** Scroll newest reply to start at top of `.chat-scroll`, keep `Confirm` visible above composer, hold reader scroll position with a `Jump to latest` pill, honor `prefers-reduced-motion`.
- **P1-2 (Manager-facing outcome & receipt):** Server-built PO draft outcome in `apps/amberd/src/amberd/assistant_outcomes.py` and `assistant_actions.py` (`Purchase order draft PO-… for Cobalt Switchgear Co. at $1,329,000 — drafted, unissued, supplier not notified.`), suggestion chips, receipt card leading with manager summary + recorded timestamp, `hitl_id`/nodes/`request_hash`/raw JSON moved behind `Technical details` disclosure with 390px wrapping, `job_status` omitted from receipt details.
- **P1-3 (Voice listening):** Home heading and `Needs your decision` cards remain visible while listening before speech onset (`heardSpeech`), accompanied by `Listening — speak now`, microphone level `<meter>`, and `Stop` button; fixed stale hover state pausing auto-send after Cancel/Edit.
- **P1-6 (Explanations open):** Non-technical answer `sections` render open by default; only technical/raw sections stay behind a disclosure.
- **P1-5 (Chat copy):** Renamed `Voice can’t confirm` badge to `Type or tap to confirm` (shown while staged) and neutralized `"No services are reporting"` in chat copy.

## Verification Matrix

| Check | Status | Scope & Observations |
| --- | --- | --- |
| `npm --prefix apps/mission_control run build` | **PASS** | `tsc --noEmit && vite build` succeeded after merging `origin/design/assistant-redesign` (`✓ built in 254ms`). |
| `uv run --all-packages pytest -q evals/test_assistant_providers.py evals/test_assistant_disconnect.py evals/test_e1_enterprise_auth.py evals/test_assistant_agentic.py evals/test_assistant_claim_guard.py` | **PASS** | `107 passed in 14.34s` after merge (includes `test_approval_outcome_uses_observed_draft_facts`). |
| `scripts/verify_voice_session.py` (fresh demo, ports `9300`/`9310`/`5783`) | **PASS** | 11/11 checks passed after merge, `browser_errors: []`, using `var/ux-chat-confirm.wav` (`say -v Samantha -r 140 "Confirm."`, 750ms lead-in, 2.2s pad, 48k mono). |
| Voice Cancel -> Edit -> Auto-send on `Conversation.tsx` (fresh demo, port `5783`) | **PASS** | Targeted Playwright check after merge confirmed single `useLayoutEffect` hover-latch reset unblocks auto-send (`POST /api/assistant/chat`, `input_mode: "voice"`). |
| 390px Suggested-next chip wrapping (`home-390.png`, `thread-390.png`) | **PASS** | Removed mobile horizontal-scroll clip in `chat.css` (`flex-wrap: wrap`); verified wrapped chips (`wrapped: true`, `clipped: false`, `scrollOverflow: false`, `docOverflow: false`) at `390×844` (with `/api/assistant/chat` fulfilled in Playwright for `thread-390.png` due to Codex quota). |
| Home heading & listening cue at `1440×1000`, `820×960`, `390×844` (`scripts/capture_assistant_ui.py`) | **PASS** | `Listening — speak now`, `How can I help?`, `Needs your decision`, `Microphone level` meter, and `Stop` verified in viewport before speech onset. |
| `scripts/capture_assistant_ui.py --confirm-by tap --chat-only` (fresh demo, live chat portion) | **INCONCLUSIVE (quota)** | Pre-chat stages (`home`, `home-listening`, `transition`, `unavailable`, `voice-pending`) passed; live chat step failed with `503 Assistant provider failed`. |
| `scripts/verify_conversation.py` (fresh demo, ports `9300`/`9310`/`5783`) | **INCONCLUSIVE (quota)** | Failed on first live chat turn (`BRIEF_PROMPT`) with `503 Assistant provider failed`. |
| Newest reply & `Confirm` viewport assertions at `1440×1000` and `390×844` (live) | **INCONCLUSIVE (quota)** | Blocked in fresh demo by Codex 503 quota; `1440×1000` `assert_latest_confirm` + `explanation-open` + scroll-hold `Jump to latest` passed in `var/uxc.BOkL.capture` against the same final code immediately prior to quota exhaustion. |
| `scripts/verify_assistant_agentic.py --expect-expiry --expect-outcome` | **INCONCLUSIVE (quota)** | Not re-run after quota exhaustion; Codex CLI quota confirmed via direct `codex exec` probe. |

### Direct `codex exec` Quota Probe

```text
$ codex exec --ignore-user-config --ephemeral --skip-git-repo-check --sandbox read-only -m gpt-6.1-terra "Reply with OK"
EXIT: 1
ERROR: You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/settings/usage to purchase more credits or try again at Dec 5th, 2026 12:00 AM.
```

## Before / After Screenshots

- `before/` (from `origin/design/assistant-redesign--probe-tern:docs/design/assistant-redesign/probes/usability-tern-25a28c2/`):
  - `d-03-explain-details.png`, `d-06a-confirm-reply.png`, `d-13a-voice-pending-home.png`, `d-15-three-message-thread.png`
  - `m-09-voice-listening.png`, `m-15-explain-details.png`, `m-16-stage-reply-hidden.png`, `m-17-receipt-expanded.png`
- `after/` (fresh demo `var/uxc.BOkL.capture` / current session `var/ux-chat-verify-demo`):
  - Current session fresh demo: `home-1440.png`, `home-390.png` (re-captured after wrap fix), `home-listening-1440.png`, `home-listening-390.png`, `transition-1440.png`, `transition-390.png`, `voice-pending-1440.png`, `voice-pending-390.png`, `unavailable-1440.png`, `unavailable-390.png`
  - Post-merge 390px wrapped-chip re-capture (Playwright `/api/assistant/chat` fulfilled due to Codex quota): `thread-390.png`
  - Pre-quota capture (`var/uxc.BOkL.capture`, 19:59–20:00): `explanation-open-1440.png`, `money-review-1440.png`, `thread-1440.png`
