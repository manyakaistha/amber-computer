# Frontend Redesign Verification Evidence

- **Capture SHA:** `4348514ba085b303b01ff1b25e219b610ba50187`
- **Branch:** `design/assistant-redesign--fe`
- **Viewports verified:** `1440x1000`, `820x960`, `390x844` (zero page errors, zero horizontal overflow, single-row mobile topbar nav, Activity dock non-overlapping)

## Commands Run

```bash
npm run build --prefix apps/mission_control

AMBER_ASSISTANT_PROVIDER=codex AMBER_TRANSCRIPTION_PROVIDER=local \
  uv run --all-packages --extra voice python scripts/demo.py \
  --manual-rev-b --ui dev --dir $(mktemp -d var/fe.XXXX) \
  --amberd-port 8860 --demo-port 8870 --ui-port 5323

uv run --no-project --with playwright python scripts/capture_assistant_ui.py \
  --url http://127.0.0.1:5323 --out docs/design/assistant-redesign/evidence/fe
```

## Live vs. Simulated Coverage

### Ran live against `demo.py` (`codex` chat + `local` faster-whisper)
- **Home stage** (`home-{1440,820,390}.png`): single hero voice pill above composer, quiet `"Sandbox demo"` data-source label, `"Needs you"` card, suggestion chips, absent history rail when no threads exist.
- **Open-on-speech transition** (`transition-{1440,820,390}.png`): 420ms `cubic-bezier(.2,.8,.2,1)` FLIP transition docking the hero pill into the composer (`Listening…`).
- **Voice pending-send** (`voice-pending-1440.png`): Chromium fake mic with `var/voice_sample.wav` → local `faster-whisper` transcription → `"Sending…"` window with `Cancel` and `Edit`.
- **Assistant thread** (`thread-{1440,820,390}.png`): 760px centered transcript, right-aligned user bubble, Amber summary, action card, collapsed `Details` & `Context & sources`, `Suggested next` chips.
- **Money review, typed confirmation, voice guard, and stale replay**:
  - `money-review-{1440,820,390}.png`: staged money review card with facts, consequence, `"Voice can’t confirm"`, `Confirm`, and `Open full review`.
  - Voice `input_mode: "voice"` confirmation rejected with HTTP `403`.
  - `receipt-{1440,820,390}.png`: typed `"confirm"` executed once (`APPROVED` receipt, PO draft count `+1`); repeated `"confirm"` executed `0` actions.
  - `stale-{1440,820,390}.png`: stale action replay returned `409 STALE`, rendered `"Superseded by a newer review."` with `"Open current review"` linking back to `Review requests`.
- **History rail persistence** (`history-{1440,820,390}.png`): persisted 2 threads across `page.reload()` and reopened via `GET /api/assistant/threads/{id}`.
- **Workspace coherence** (`jobs-*`, `job-*`, `inbox-*`, `connections-*`): consistent tokens, single recessed `.btn` family, unified card/header system, aligned page left edges, local `workspaceTime`/`workspaceDate` timestamps, raw codes behind `Details`, single-row mobile nav, mobile `Next action` column, and contextual `Explain it to me` `Stop`/`Retry`.

### Simulated or not triggered in live run
- **503 unavailable state** (`unavailable-1440.png`): verified via Playwright route intercept returning HTTP `503` → `"Amber can’t answer right now."` + `Retry` (live `codex` was healthy and returning `200`).
- **Routines & `expired` card state**: backend `assistant_routines` detector runs on a 2-day cadence so `GET /api/assistant/routines` returned `[]` on the fresh demo DB (UI `"Routines"` + `"Run again"` + `"Use your routine"` verified in code/build, not populated in screenshot). `expired` action state shares the `ActionCard` stale/expired footer branch (`"This review expired."` + `"Review again"`).
