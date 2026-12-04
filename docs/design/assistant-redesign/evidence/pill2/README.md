# VoicePill Motion Verification (`pill2`) at `075c872`

Verified on `design/assistant-redesign--pill2` at code commit `075c872` (base `29f82d3`) against a live Mission Control + `amberd` demo (`AMBER_ASSISTANT_PROVIDER=codex`, `AMBER_TRANSCRIPTION_PROVIDER=local`).

## Commands Run

1. Typecheck & bundle build:
   ```sh
   npm --prefix apps/mission_control run build
   ```
2. Real-microphone motion & reduced-motion verification (150ms frame intervals, macOS `say -v Samantha` + `ffmpeg` padded WAV):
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
| Hero (`148x64`, WebGL) | `0.0007` (max `0.0028`) | `0.9539` (11 frames) | `11.1232` (22 frames) | `11.66x` |
| Compact (`44x44`, WebGL) | `0.0` | `0.6951` | `9.6297` | `13.85x` |
| Hero CSS Fallback | `0.0` | `1.005` | `12.2744` | `12.21x` |
| Live App Hero / Compact | `0.0` | `0.6152` | `6.655` | `10.82x` |

Additional state & accessibility metrics:

- **Pending-send shimmer mean diff:** `1.5212`
- **Speaking (Amber TTS cadence) mean diff:** `2.273`
- **Reduced motion (`prefers-reduced-motion: reduce`):**
  - Steady loud consecutive max diff: `0.0` (zero travelling motion)
  - Steady silent consecutive max diff: `0.0`
  - Live silence consecutive max diff: `0.0`
  - Level ring + brightness diff (loud vs silent): `19.0384` (steady), `28.4344` (live WAV peak vs silence)
- **`verify_voice_session.py`:** 11/11 checks passed, 0 browser errors.
- **`capture_assistant_ui.py`:** PASS (`live_chat: "ok"`, `chat_status: 200`, `voice_confirm_rejected_status: 403`, 0 live 503s, 0 page errors/overflow).

## Artifacts

- Sprite sheet: [pill-motion-sheet.png](pill-motion-sheet.png)
- Flow GIF: [hero-listening-flow.gif](hero-listening-flow.gif)
- Key frames: [hero-idle.png](hero-idle.png), [hero-silence.png](hero-silence.png), [hero-speech.png](hero-speech.png), [hero-speaking.png](hero-speaking.png), [hero-pending-send.png](hero-pending-send.png), [hero-reduced-silence.png](hero-reduced-silence.png), [hero-reduced-speech.png](hero-reduced-speech.png), [compact-idle.png](compact-idle.png), [compact-silence.png](compact-silence.png), [compact-speech.png](compact-speech.png), [css-fallback-speech.png](css-fallback-speech.png)
