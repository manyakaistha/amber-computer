> **Final live capture (9750174, 4 Dec 2026 ~14:10 IST):** `uv run --no-project --with playwright python scripts/capture_assistant_ui.py --out <dir> --url http://127.0.0.1:5273 --audio var/voice_sample.wav` against a fresh `scripts/demo.py --manual-rev-b --ui dev` with `AMBER_ASSISTANT_PROVIDER=codex` (gpt-6.1-terra) and `AMBER_TRANSCRIPTION_PROVIDER=local`. All steps ran live, including the chat thread, staged money card, typed confirm, receipt after reload, stale state and history rail, and the script exited 0. The voice audio is a `say`-generated speech file played through Chromium's fake microphone, not a human session. The PNGs and `capture-summary.json` in this folder come from that run.

# Frontend Redesign Verification Evidence

- **Capture SHA:** `6e9c4baeebc092a94d5790bbbc074701f45d2b85`
- **Branch:** `design/assistant-redesign--polish-fe`
- **Viewports verified:** `1440x1000`, `820x960`, `390x844` (zero page errors, zero horizontal overflow, >=44x44px interactive touch targets at `390px`, single-row mobile topbar nav, non-overlapping Activity modal sheet with backdrop)

## Commands Run

```bash
npm run build --prefix apps/mission_control

AMBER_ASSISTANT_PROVIDER=codex AMBER_TRANSCRIPTION_PROVIDER=local \
  uv run --all-packages --extra voice python scripts/demo.py \
  --manual-rev-b --ui dev --dir $(mktemp -d var/pfe.XXXX) \
  --amberd-port 8940 --demo-port 8950 --ui-port 5403

uv run --no-project --with playwright python scripts/capture_assistant_ui.py \
  --url http://127.0.0.1:5403 --out docs/design/assistant-redesign/evidence/fe \
  --skip-live-chat

uv run --no-project --with playwright python scripts/verify_voice_session.py \
  --url http://127.0.0.1:5403 --out var/voice-check --audio var/voice_sample.wav
```

## Live vs. Simulated / Pending Coverage

### Ran live against `demo.py` at `6e9c4ba`
- **Home stage** (`home-{1440,820,390}.png`): `"Talk to Amber"` hero pill label, `"Needs your decision"` card with `"Synthetic"` tag, suggestion chips, quiet `"Sandbox demo"` data-source label, absent history rail when no threads exist.
- **Open-on-speech transition** (`transition-{1440,820,390}.png`): 420ms `cubic-bezier(.2,.8,.2,1)` FLIP transition docking the hero pill into the composer on speech onset while keeping keyboard focus off `BODY` and on the compact voice button.
- **Voice pending-send** (`voice-pending-{1440,390}.png`): Chromium fake mic with `var/voice_sample.wav` → local `faster-whisper` transcription → `"Sending…"` `aria-live="polite"` window with keyboard-reachable `Cancel` and `Edit`, hover/focus timer pause, `Edit` handoff into the composer, and `Escape` cancel returning focus to the compact pill.
- **Voice session suite** (`scripts/verify_voice_session.py`): 11/11 checks passed, including speech-onset transition, live RMS reactivity, mic gating while speaking, `muted` handling, track cleanup, and permission-denied state.
- **Workspace pages & mobile controls** (`jobs-{1440,820,390}.png`, `job-{1440,820,390}.png`, `inbox-{1440,820,390}.png`, `connections-{1440,820,390}.png`, `activity-390.png`): single-line `Updated` timestamps with `IST` short zone labels, unified `"Needs your decision"` and `"Revision A"` wording, `"Plan"`, `"What Amber did"`, `"Details"`, plain-language `JobFiles` names (`Evidence` & `Decisions` tabs verified at 390px), visible `"Decisions 1"` badge without crowding `···`, high-contrast Connections empty states with sample addresses behind `Details`, labeled mobile `Search` and `New job` buttons, and modal `Activity` bottom sheet with backdrop.

### Simulated
- **503 unavailable state** (`unavailable-{1440,390}.png`): verified via Playwright route intercept returning HTTP `503` → `"Amber can’t answer right now."` + `Retry`, speaker/speaker-off mute icon toggle (`aria-pressed`), and presence of persistent `[data-answer-announcement][aria-live="polite"]` region.

### Pending live-chat re-capture (`UNAVAILABLE (provider quota)`)
- **Live chat steps** (`thread-*`, `money-review-*`, `history-*`, `receipt-*`, `stale-*`): skipped with `--skip-live-chat` because the `codex` CLI assistant provider hit its ChatGPT plan usage limit until ~13:56 IST. Existing PNGs for those five views remain from baseline capture `4348514` and should be re-captured live (without `--skip-live-chat`) once the provider quota resets.
