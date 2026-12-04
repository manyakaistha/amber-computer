# VoicePill Motion Verification (`pill2`) at `e2b2391`

Verified on `design/assistant-redesign--pill2` at code commit `e2b2391` (base `29f82d3`) against a live Mission Control + `amberd` demo (`AMBER_ASSISTANT_PROVIDER=codex`, `AMBER_TRANSCRIPTION_PROVIDER=local`).

## Root Causes Fixed After Review

1. **Corner & rim artifacts:** `VoicePill.css` previously used `--voice-rim: var(--amber)` (`#745025` dark bronze in `design.css`) and an outside `box-shadow` spread (`--voice-halo`), which drew a brown ring outside the rounded cradle that clipped at the `148x64` / `44x44` bounding-box corners. Moved the listening level ring inside `.voice-pill-bezel::before` and `.voice-pill-bead::after`, added `border-radius: inherit` to `canvas`, and captured padded live-app crops over the real page background.
2. **CSS fallback saturation:** Tightened `.voice-pill--css-fallback` gradients to warm pastel-lavender / apricot-peach stops with clamped hue shift (`±11deg`) and `saturate(0.90..1.04)` to match the WebGL bead look.

## Commands Run

1. Typecheck & bundle build:
   ```sh
   npm --prefix apps/mission_control run build
   ```
2. Real-microphone motion & live-app sheet capture (150ms intervals, macOS `say -v Samantha` + `ffmpeg` padded WAV):
   ```sh
   uv run --no-project --with playwright --with pillow --with numpy python scripts/verify_voice_pill_motion.py \
     --url http://127.0.0.1:5703 \
     --out docs/design/assistant-redesign/evidence/pill2 \
     --audio var/voice_pill_motion.wav
   ```
3. Voice session regression check:
   ```sh
   uv run --no-project --with playwright python scripts/verify_voice_session.py \
     --url http://127.0.0.1:5703 \
     --out var/pill2-voice-check \
     --audio var/voice_pill_motion.wav
   ```
4. Full assistant UI & live chat regression capture:
   ```sh
   uv run --no-project --with playwright python scripts/capture_assistant_ui.py \
     --url http://127.0.0.1:5703 \
     --audio var/voice_pill_motion.wav \
     --out var/pill2-cap
   ```

## Consecutive Frame Mean Pixel Diffs (150ms interval, RGB 0–255)

From [motion-verification.json](motion-verification.json):

| Surface / Condition | Idle | Listening (Silence) | Listening (Speech) | Speech / Silence |
| --- | --- | --- | --- | --- |
| Hero (`148x64`, WebGL) | `0.0` | `0.8945` (11 frames) | `10.0918` (22 frames) | `11.28x` |
| Compact (`44x44`, WebGL) | `0.0` | `0.6193` | `6.2789` | `10.14x` |
| Hero CSS Fallback | `0.0` | `0.8898` | `7.8482` | `8.82x` |
| Live App Hero / Compact | `0.0` | `0.4563` | `4.3717` | `9.58x` |

Additional state & accessibility metrics:

- **Pending-send shimmer mean diff:** `1.5051`
- **Speaking (Amber TTS cadence) mean diff:** `2.3438`
- **Reduced motion (`prefers-reduced-motion: reduce`):**
  - Steady loud consecutive max diff: `0.0` (zero travelling motion)
  - Steady silent consecutive max diff: `0.0`
  - Live silence consecutive max diff: `0.0`
  - Level ring + brightness diff (loud vs silent): `14.4905` (steady), `20.6873` (live WAV peak vs silence)
- **`verify_voice_session.py`:** 11/11 checks passed, 0 browser errors.
- **`capture_assistant_ui.py`:** PASS (`live_chat: "ok"`, `chat_status: 200`, `voice_confirm_rejected_status: 403`, 0 live 503s, 0 page errors/overflow).

## Artifacts

- Live-app motion sheet: [pill-motion-sheet.png](pill-motion-sheet.png)
- 1440 Home mid-speech: [home-mid-speech-1440.png](home-mid-speech-1440.png)
- Flow GIF: [hero-listening-flow.gif](hero-listening-flow.gif)
- Key frames: [hero-idle.png](hero-idle.png), [hero-silence.png](hero-silence.png), [hero-speech.png](hero-speech.png), [hero-speaking.png](hero-speaking.png), [hero-pending-send.png](hero-pending-send.png), [hero-reduced-silence.png](hero-reduced-silence.png), [hero-reduced-speech.png](hero-reduced-speech.png), [compact-idle.png](compact-idle.png), [compact-silence.png](compact-silence.png), [compact-speech.png](compact-speech.png), [compact-pending-send.png](compact-pending-send.png), [css-fallback-speech.png](css-fallback-speech.png)
