# Voice Gem Redesign Evidence (`design/assistant-redesign--gem`)

- **Base SHA:** `6860d55`
- **Implementation SHA:** `e7fe2b8`

## Summary of Changes

- Replaced the separate hero voice pill + caption and compact in-composer voice pill with a unified `48×48` circular neo-skeuomorphic **gem** (`VoicePill` + `VoiceBead`) horizontally centered on the `.chat-composer` top edge (`dy = 0px, dx = 0px`), with a raised porcelain/sage cradle and recessed bezel.
- On voice activation (`listening` / `transcribing`), the gem morphs via a 560ms damped spring WAAPI animation (`ζ = 0.70, ω_n = 19.6`, ~4.55% overshoot) to cover the entire composer box, displaying the live mic-amplitude-reactive WebGL `VoiceBead` shader, frosted high-contrast `"Listening — speak now"` status pill, and `"Stop"` (`Esc`) control.
- On stop, cancel, or `pending-send` (and staying small for `speaking`, `error`, `denied`), the surface shrinks back via a 500ms gentler reverse spring (`ζ = 0.78, ω_n = 21.0`) into the top-edge gem, revealing the composer textarea and `"Sending…"` `Cancel`/`Edit` controls.
- Upgraded `.chat-composer` to a `30px` continuous-corner (`squircle`) recessed well and `.chat-send` to a full `44×44` circular button tucked concentrically inside the bottom-right corner.
- Preserved `prefers-reduced-motion: reduce` (140ms cross-fade without travel/bounce, level shown as brightness and perimeter ring), focus handoff (`Stop` on cover, returning to gem on shrink/stop), `aria-live` state announcements, and immediate post-voice typing.

## Verification Commands & Results

Each browser verifier ran against a fresh local `scripts/demo.py --manual-rev-b --ui dev` instance (`AMBER_ASSISTANT_PROVIDER=codex AMBER_TRANSCRIPTION_PROVIDER=local`).

| Check | Command | Result |
| --- | --- | --- |
| Frontend build | `npm --prefix apps/mission_control run build` | **PASS** (`tsc --noEmit && vite build`, `✓ built in 231ms`) |
| Static invariant lint | `uv run --no-sync python scripts/lint_invariants.py` | **PASS** (`243 runtime files; no oracle refs, no stdout prints, no bare tool decorators`) |
| Gem geometry, spring overshoot, settle, shrink, focus & collisions | `uv run --no-project --with 'playwright==1.57.0' --with pillow python scripts/verify_voice_gem.py --url http://127.0.0.1:5843 --out docs/design/assistant-redesign/evidence/gem` | **PASS** (1440, 820, 390 + reduced motion + frame strips + GIFs) |
| Voice session contract & 7 states | `uv run --no-project --with 'playwright==1.57.0' python scripts/verify_voice_session.py --url http://127.0.0.1:5843 --out var/gem-voice-session` | **PASS** (`11/11` checks, `browser_errors: []`) |
| Voice shader & CSS fallback motion | `uv run --no-project --with 'playwright==1.57.0' --with pillow --with numpy python scripts/verify_voice_pill_motion.py --url http://127.0.0.1:5843 --out var/gem-voice-motion` | **PASS** (`covered_speech_to_silence_ratio = 5.51×`, CSS fallback `3.22×`, live app `18.76×`) |
| UI layout, transition & pending-send capture | `uv run --no-project --with 'playwright==1.57.0' python scripts/capture_assistant_ui.py --url http://127.0.0.1:5843 --out var/gem-capture --skip-live-chat` | **PASS** (`voice_focus_cancel_edit_escape_and_pause`, `mobile_44px_targets`, zero overflow) |
| End-to-end live chat conversation | `uv run --no-project --with 'playwright==1.57.0' python scripts/verify_conversation.py --url http://127.0.0.1:5843 --out var/gem-conv --audio var/voice_sample.wav` | **INCONCLUSIVE (quota)** — failed on first live chat turn (`503 {'error': {'message': 'Assistant provider failed'}}`) |

### Codex Quota Probe

```text
$ codex exec --ignore-user-config --ephemeral --skip-git-repo-check --sandbox read-only -m gpt-6.1-terra "Reply with OK"
ERROR: You’ve hit your usage limit. Upgrade to Pro (https://chatgpt.com/explore/pro), visit https://chatgpt.com/settings/usage to purchase more credits or try again at Dec 5th, 2026 12:00 AM.
```

## Measured Numbers (`gem-verification.json` & `verify_voice_pill_motion.py`)

| Metric | 1440×1000 | 820×960 | 390×844 |
| --- | --- | --- | --- |
| Gem size (`w × h`) | `48 × 48 px` | `48 × 48 px` | `48 × 48 px` |
| Gem center offset vs composer top-edge center (`dx, dy`) | `0.00, 0.00 px` | `0.00, 0.00 px` | `0.00, 0.00 px` |
| Composer size / radius | `640 × 132 px` / `30 px` | `640 × 132 px` / `30 px` | `326 × 132 px` / `30 px` |
| Send button size | `44 × 44 px` | `44 × 44 px` | `44 × 44 px` |
| Grow peak overshoot (`wRatio, hRatio`) | `1.0455, 1.0455` (`+4.55%`) | `1.0455, 1.0455` (`+4.55%`) | `1.0458, 1.0458` (`+4.58%`) |
| Settled covered delta (`dx, dy, dw, dh`) | `0.44, -0.02, -0.86, -0.12 px` | `0, 0, 0, 0 px` | `0, 0, 0, 0 px` |
| Shrunk gem center offset after Stop (`dx, dy`) | `0.00, 0.00 px` | `0.00, 0.00 px` | `0.00, 0.00 px` |
| Thread `Suggested next` clearance above gem | `32.91 px` | `244.26 px` | `13.23 px` |
| `Activity` pill clearance below composer | `346.17 px` | `331.38 px` | `300.36 px` |

- **Reduced motion:** `max_overshoot_dw_px = 0`, `max_overshoot_dh_px = 0`, `focus_moved_to_stop_and_returned_to_gem = true`.
- **Audio reactivity (`verify_voice_pill_motion.py`):**
  - Idle gem mean pixel diff: `0.0` (harness and live app)
  - Covered WebGL speech/silence diff ratio: `5.51×` (`silence = 2.1226`, `speech = 11.7029`)
  - Covered CSS-fallback speech/silence diff ratio: `3.22×` (`silence = 2.7151`, `speech = 8.7300`)
  - Live app covered speech/silence diff ratio: `18.76×` (`silence = 0.6602`, `speech = 12.3833`)
  - Reduced motion steady loud/silent max diff: `0.0` / `0.0`; level ring diff: `20.6947`

## Evidence Artifacts

- Frame strips: `strip-1440.png`, `strip-390.png` (`Idle → Grow 90ms → Overshoot 225ms → Settling 380ms → Covered listening → Shrink 120ms → Shrink 280ms → Shrunk gem`)
- Morph GIFs: `gem-morph-1440.gif`, `gem-morph-390.gif`
- Screen captures: `home-1440.png`, `home-390.png`, `covered-1440.png`, `covered-390.png`, `pending-1440.png`, `thread-1440.png`, `thread-390.png`, `voice-pill-gallery.png`
- Raw metrics: `gem-verification.json`
