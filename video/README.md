# video/ — the Amber → Tern demo film

One command records the film against the real stack and edits it. No human input is needed.

```bash
python3 video/produce.py          # -> var/video/runs/<stamp>/out/film.mp4  (var/video/latest points at it)
```

| File | Role |
|---|---|
| `SCRIPT.md` | The script: creative direction, what is real vs staged, the shot list with narration and timecodes, re-recording notes. Generated; edit `storyboard.yaml`, `script_head.md` and `script_tail.md` instead. |
| `AGENT_PROMPT.md` | A prompt for an unattended agent to produce, review and polish the film end to end. |
| `storyboard.yaml` | The single source of truth: beats, layouts, narration, captions, and the facts each beat proves. |
| `produce.py` | Orchestrator: `tts` → `record` → `compose` → `verify`, each in its own uv environment. |
| `tts.py` | Placeholder narration (Kokoro, local) and the project manager's spoken question. |
| `record.py` | Starts the stack (no seeded jobs), drives Amber's MCP calls and Tern's UI per beat, CDP screencast capture, fact checks. |
| `compose.py` | The edit: split screen, eased zooms, crossfades, overlays, speed-up badges, the audio mix. |
| `verify.py` | QA: streams, duration, black and frozen frames, narration ASR, fact checks, contact sheet. |
| `make_script.py` | Renders `SCRIPT.md` (`--run var/video/latest` adds the real timecodes). |
| `pages/` | Explainer pages (`stage.html`), the stand-in Amber console (`amber.html`), and overlays (`overlay.html`). |

Outputs, all in `var/video/runs/<stamp>/out/`, git-ignored:
- `film.mp4`
- `film_no_narration.mp4`
- `narration.wav`
- `dialogue.wav`
- `captions.srt`
- `cue_sheet.csv`
- `edl.json`
- `verify_report.md`
- `contact_sheet.jpg`
