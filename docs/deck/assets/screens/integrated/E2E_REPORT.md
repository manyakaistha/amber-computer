# End-to-End Integration Verification Report

- **Branch / Commit**: `feat/kaya-live` @ `d55c76e`
- **Worktree**: `/Volumes/1700 APFS/PERSONAL_PROGRAMMING_PROJECTS/KayaAI-Amber Hackathon/var/wt-kaya-live`
- **Date**: 2026-12-06
- **Playwright**: `1.57.0` (Chromium revision 1200)
- **Viewport**: `1600x1000` for all 8 pitch-deck screenshots

---

## Summary

| Feature | Result | Notes |
| --- | --- | --- |
| 1. Activity page (`/api/activity`, `/api/activity/stream`, Right now, tree, timeline) | **PASS** | All checks passed; 0 console/HTTP errors. |
| 2. Kill (UI Stop button, `"E2E test kill"`, REST, SSE/UI, events, Tern chat, MCP `get_job_state`, 409) | **PASS** | All checks (a)–(f) passed; 0 console/HTTP errors. |
| 3. Voice talkback (`AMBER_VOICE_SIMULATE=1`, ElevenLabs, `voice_sim.py`, `verify_talkback.py`, Settings → Voice) | **PARTIAL / FAIL (2 UI defects found)** | `voice_sim.py` passed 3/3 turns with ElevenLabs (`ttfb` 248–305 ms). `verify_talkback.py` failed at step 2 without STT configured (`.voice-gem-button` disabled while speaking), and with STT configured passed **16/17** checks (failed `no_console_errors` due to duplicate React suggestion chip keys). |

---

## 1. Activity Page

**Command**:
```bash
uv run --all-packages --with "playwright==1.57.0" python /tmp/amber-e2e.deE3lk/verify_activity_kill.py
```
(Internally starts `scripts/demo.py --fresh --dir /tmp/amber-e2e.deE3lk/demo-data --token <token> --ui dev --manual-rev-b --amberd-port 19700 --demo-port 19710 --ui-port 16173` and drives `http://127.0.0.1:16173/?view=activity`.)

| Check | Status | Observed Output (trimmed) |
| --- | --- | --- |
| `GET /api/activity` + SSE `/api/activity/stream` | **PASS** | `GET /api/activity` returned `200` (`jobs_count: 1` while seeding); UI `.act-live.is-live` visible (`Live`). |
| "Right now" card live running step + advancing timer | **PASS** | Step `"Document reader: parse document"` observed running; `.act-clock .num` samples advanced: `["1.9 s", "2.3 s", ..., "710 ms", "1.5 s", "2.5 s", "3.5 s", "4.5 s"]`. |
| Step tree expands to show nested tool calls | **PASS** | `Collapse all` → `0` expanded rows; `Expand all` → `75` expanded rows; `21` nested `.kind-tool_call` rows (e.g., `ERP: list vendors`, `Schedule: need date`, `Document reader: parse xlsx`). |
| Timeline / swimlane view | **PASS** | Switched to `Timeline`; `.act-timeline svg` visible with `42` `.act-bar` bars across `start`, `+5.0 s`, `+10 s`, `+15 s`. |
| Browser console / HTTP errors | **PASS** | `console_errors: []`, `http_errors: []`. |

**Screenshots (`1600x1000`)**:
- `docs/deck/assets/screens/integrated/activity-running.png`
- `docs/deck/assets/screens/integrated/activity-expanded.png`
- `docs/deck/assets/screens/integrated/activity-timeline.png`

---

## 2. Kill Flow

Executed in the same Playwright session against waiting Job #1 (`job_01M95K4GSN3TM9E0V3N2NFPQ3P`) via the real UI **Stop** button → confirm dialog → reason `"E2E test kill"` → **Stop job**.

| Check | Status | Observed Output (trimmed) |
| --- | --- | --- |
| (a) `POST /api/jobs/<id>/kill` returns 200 with `killed_by: "user"` | **PASS** | Network listener captured `POST http://127.0.0.1:16173/api/jobs/job_01M95K4GSN3TM9E0V3N2NFPQ3P/kill` → `200`, `{"job_id":"job_01M95K4GSN3TM9E0V3N2NFPQ3P","status":"CANCELLED","killed_by":"user","reason":"E2E test kill","interrupted":[{"node_id":"hitl_award",...}],...}`. |
| (b) Activity page shows `"Stopped by you"`, reason, and cancelled steps | **PASS** | Under `Finished and stopped`, job showed `"Stopped by you · 5:22:11 PM\n\n“E2E test kill”\n\nInterrupted: Review award"` and `3` `.act-step.act-cancelled` rows. |
| (c) Job events include `JOB_CANCELLED` with `killed_by: "user"` | **PASS** | `GET /api/jobs/job_01M95K4GSN3TM9E0V3N2NFPQ3P/events` returned `seq: 290`, `event_type: "JOB_CANCELLED"`, `payload.killed_by == "user"`, `payload.reason == "E2E test kill"`. |
| (d) Tern conversation shows `"Okay, this was killed by the user."` | **PASS** | Navigated to `Ask Tern` (`chat`), opened the created thread: `"Okay, this was killed by the user. I stopped job job_01M95K4GSN3TM9E0V3N2NFPQ3P (“Procure the Alpha 480V main switchgear package”). Nothing further will run or be sent for it. Reason given: E2E test kill."` |
| (e) Inbound MCP `get_job_state` returns `CANCELLED` + `KILLED_BY_USER` warning | **PASS** | Called `get_job_state` over `http://127.0.0.1:19700/mcp`: `result.status == "CANCELLED"`, `warnings` contained `code: "KILLED_BY_USER"`. |
| (f) Second kill returns `409` | **PASS** | `POST /api/jobs/job_01M95K4GSN3TM9E0V3N2NFPQ3P/kill` returned `409` `{"error":"already_terminal","status":"CANCELLED"}`. |

**Screenshots (`1600x1000`)**:
- `docs/deck/assets/screens/integrated/kill-confirm.png`
- `docs/deck/assets/screens/integrated/activity-stopped-by-you.png`
- `docs/deck/assets/screens/integrated/chat-killed-report.png`

Note on `chat-killed-report.png`: because `scripts/demo.py` was started without an assistant chat provider, the composer footer displays `"Tern can’t answer right now"` below the deterministic kill report.

---

## 3. Voice Talkback

### Setup & Provider Environment Notes
- `amberd` was started with `set -a; . ~/.config/amber/elevenlabs.env; set +a` and `AMBER_VOICE_SIMULATE=1` on port `19720`, paired with Vite dev on port `16183`.
- Because `codex` CLI returned a ChatGPT usage-limit error (`You’ve hit your usage limit`) and `api.groq.com` rejected `OpenAICompatibleStructuredLLM`'s default `Python-urllib` `User-Agent` with HTTP `403`, `amberd` used the local OpenAI-compatible Ollama endpoint (`AMBER_LLM_PROVIDERS=openai`, `AMBER_OPENAI_BASE_URL=http://127.0.0.1:11434/v1`, `AMBER_OPENAI_MODEL=qwen2.5vl:3b`).
- `GET /api/assistant/speak/status` returned:
  `{"engine":"elevenlabs","voice":"EXAVITQu4vr4xnSDxMaL","model":"eleven_flash_v2_5","available":true,"engines":["elevenlabs","say"],"fallback":"browser","simulate":true}`

### 3a. `scripts/voice_sim.py` (3 utterances) — **PASS**

**Command**:
```bash
AMBER_TOKEN=e2e-voice-token-19720 uv run --all-packages python scripts/voice_sim.py \
  --url http://127.0.0.1:19720 --out /tmp/amber-e2e.deE3lk/voice-sim-fresh \
  "Brief me on what needs attention." "What evidence supports the current requests?" "Confirm."
```

**Observed Output**:

| Utterance | Engine | Voice | TTFB | Total | `ffprobe` Duration | Bytes |
| --- | --- | --- | --- | --- | --- | --- |
| 1. `"Brief me on what needs attention."` | `elevenlabs` | `EXAVITQu4vr4xnSDxMaL` | `305 ms` | `429 ms` | `6.82 s` | `54587` |
| 2. `"What evidence supports the current requests?"` | `elevenlabs` | `EXAVITQu4vr4xnSDxMaL` | `248 ms` | `413 ms` | `8.62 s` | `69007` |
| 3. `"Confirm."` | `elevenlabs` | `EXAVITQu4vr4xnSDxMaL` | `254 ms` | `282 ms` | `2.53 s` | `20315` |

### 3b. `scripts/verify_talkback.py` — **FAIL (2 defects observed)**

**Run 1 (without `AMBER_TRANSCRIPTION_PROVIDER` set — standard `?voiceSim=1` setup)** — **FAIL (7/7 step-1 checks passed, crashed in step 2)**:
- **Command**:
  ```bash
  uv run --with "playwright==1.57.0" python scripts/verify_talkback.py --url http://127.0.0.1:16183 --out /tmp/amber-e2e.deE3lk/talkback-out
  ```
- **Observed Output**:
  - `PASS speaks_with_streamed_engine elevenlabs`
  - `PASS audio_element_playing {'paused': False, 't': 1.845986, 'src': True, 'ended': False}`
  - `PASS pill_level_follows_audio 0.9941`
  - `PASS mic_gated_while_speaking`
  - `PASS speaking_ends_by_itself`
  - `PASS speak_request_ok {'status': 200, 'engine': 'elevenlabs', 'ttfb': 259.9}`
  - `PASS no_browser_speech_used`
  - **FAIL** at `scripts/verify_talkback.py:124` (`page.locator(".voice-gem-button").click()`): `TimeoutError: Locator.click: Timeout 30000ms exceeded — element is not enabled` (`<button disabled ... title="Tern is speaking — tap to stop">`).
- **Root Cause & Suspected File**:
  - `apps/mission_control/src/conversation/Conversation.tsx:477` (`if (brief?.status?.voice.available === false) return;`) and `apps/mission_control/src/conversation/Conversation.tsx:724` (`disabled={brief?.status?.voice.available === false}`) gate the voice pill on STT availability (`voice.available`) even when `voice.state === "speaking"`. Thus in TTS-only / `?voiceSim=1` mode, tapping the speaking pill to stop talkback is blocked because the button is `disabled`.

**Run 2 (with `AMBER_TRANSCRIPTION_PROVIDER=groq` configured so STT reports available)** — **FAIL (`16/17` checks passed)**:
- **Command**:
  ```bash
  uv run --with "playwright==1.57.0" python scripts/verify_talkback.py --url http://127.0.0.1:16183 --out /tmp/amber-e2e.deE3lk/talkback-out-stt
  ```
- **Observed Output**:
  - **16/17 PASS**: `speaks_with_streamed_engine` (`elevenlabs`), `audio_element_playing`, `pill_level_follows_audio` (`0.9969`), `mic_gated_while_speaking`, `speaking_ends_by_itself`, `speak_request_ok` (`200`, `elevenlabs`, `ttfb: 310.3 ms`), `no_browser_speech_used`, `tap_stops_instantly` (`37 ms`), `stays_stopped`, `escape_stops`, `typing_barge_in_stops`, `new_turn_replaces_old_audio`, `falls_back_to_browser_speech`, `settings_shows_engine` (`ElevenLabs.`), `mute_persisted`, `muted_makes_no_speak_request`.
  - **1/17 FAIL (`no_console_errors`)**: React console error: `Encountered two children with the same key, %s. ... What evidence supports the current requests?`
- **Root Cause & Suspected File**:
  - `apps/mission_control/src/conversation/Conversation.tsx:83-84`: `Chips` uses `key={prompt}` on suggestion buttons. When the chat model returns two suggestions with the same `prompt` string, React emits a duplicate-key console error.

### 3c. Voice & Settings Screenshots (`1600x1000`) — **PASS**
- **Command**:
  ```bash
  uv run --with "playwright==1.57.0" python /tmp/amber-e2e.deE3lk/capture_voice_1600.py
  ```
- **Screenshots**:
  - `docs/deck/assets/screens/integrated/voice-speaking.png` (captured while `.voice-pill[data-state="speaking"]` and audio element playing)
  - `docs/deck/assets/screens/integrated/settings-voice.png` (`/?view=settings&section=voice`, showing `Talkback` enabled and `Voice: ElevenLabs.`)

---

## Cleanup & Security Verification

- Stopped all processes started for this test run (`demo.py` tree on `19700`/`19710`/`16173`, `amberd` on `19720`, `vite` on `16183`).
- Verified via `lsof -i -P -n | grep -E "19700|19710|16173|19720|16183"` that **all test ports are free**.
- Verified `git status -sb` shows only untracked files under `docs/deck/assets/screens/integrated/` (`0` source edits).
- Verified none of the secret values from `~/.config/amber/elevenlabs.env` or `.env` appear in any file under `docs/deck/assets/screens/integrated/` (`SECRET_CHECK: CLEAN`).
