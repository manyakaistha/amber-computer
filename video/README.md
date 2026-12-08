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

## Models and cost

All data in the film is synthetic: all vendors, people, projects, prices and quotes in this demo are fictional. Any resemblance to real companies is coincidental. The film says so in an opening caption and narration line and on the end card.

| Part of the film | Model | Cost per run |
|---|---|---|
| Specialists (document parser and OCR, bid leveler, spec compliance, schedule risk) and the agent | Deterministic replay. 0 paid model calls. | $0.00 |
| Ask Tern chat and voice answers (default `--assistant claude`) | `claude-sonnet-5-5` (or `claude-haiku-5-5` with `--assistant-model`) through the Claude CLI bridge. The take's exact id and call count are filled into the "Models and cost" end card (`{{CHAT_MODEL}}`) and saved in `<run>/chat_usage.json`. | `{{CHAT_COST}}` on the card: list price from `config/pricing.yaml` imputed from the bridge's token counts. The CLI runs on a subscription, so it is not billed. INCONCLUSIVE with `--assistant codex` (the Codex model id is not recorded). |
| Narration | Kokoro `af_heart` (local) | $0 |
| Speech-to-text for the spoken question | faster-whisper `tiny.en` (local) | $0 |
| Tern's spoken reply | Tern's configured speech provider (ElevenLabs Flash v2.5 when keyed, otherwise a local voice) | not recorded |
| Live planning (not in the film) | Sonnet 5.5 (`claude-sonnet-5-5`), Haiku 5.5 (`claude-haiku-5-5`), Opus 5.5 (`claude-opus-5-5`) | ESTIMATE about $1.09 per flagship run at list prices (`config/pricing.yaml`, anthropic-2026-11-03; `python3 kaya-track01-blueprint/tools/estimate_cost.py`). Not measured. Live measured cost: INCONCLUSIVE, no production-key run is recorded. |

`record.py` fills `{{CHAT_MODEL}}` and `{{CHAT_COST}}` itself from `claude_bridge.usage_summary()` at the moment the end card is shown, and fails the take (`end card: every {{TOKEN}} filled`) if a token is left over. `verify.py` checks that the captions say "synthetic" or "fictional" and that the card was recorded.
