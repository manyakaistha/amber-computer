## Tern features the film shows

| Feature | Beat |
|---|---|
| A job created over MCP appears live on Activity (server-sent events, about 1 s) | `order_send` |
| Plain-language progress stepper ("Waiting on you…") | `order_context`, `replies`, `rev_b` |
| Review inbox: the exact outbound packet and the approve/confirm dialog | `rfq_review`, `rfq_approve` |
| Action history: the idempotency ledger (four Committed sends) and the event timeline | `rfq_ledger`, `crash` |
| Escalations raised by specialists (arithmetic delta of $54,000) | `escalations` |
| Purchase-order draft with quote comparison and reasons for ineligibility | `recommend` |
| Evidence viewer: a citation opens the source page with the cited region boxed | `citation` |
| Compliance matrix (R-02: 100 kA required, 65 kA offered) | `compliance` |
| Revision handling: only dependent steps re-run, and the old approval is superseded | `rev_b`, `rev_b_result` |
| Ask Tern: brief me | `chat_brief` |
| Voice: talk to Tern, transcription, spoken answer (talkback) | `voice` |
| Crash safety: `kill -9`, restart, ledger reconciliation, zero duplicates | `crash` |
| Human award, then a DRAFT PO at the vendor's quoted price | `award` |
| Results back to Amber (`get_job_state`, `get_verified_report`) | `amber_result` |
| User kill, reported to the user and to Amber (`KILLED_BY_USER`) | `kill` |
| Activity history and the ⌘K search palette | `tour` |

## Production pipeline

```bash
python3 video/produce.py                    # tts -> record -> compose -> verify, about 15-20 min, no input needed
python3 video/produce.py --run var/video/runs/<stamp> --from compose    # re-edit an existing take
python3 video/produce.py --until rfq_ledger --no-verify                 # development: a partial take
uv run --no-project --with pyyaml python -I video/make_script.py --run var/video/latest   # refresh this script's timecodes
```

| Stage | Script | What it does | Output (in the run dir) |
|---|---|---|---|
| tts | `video/tts.py` | Kokoro narration per beat, plus the spoken question (48 kHz). `say` is the fallback. | `vo/*.wav`, `vo/manifest.json` |
| record | `video/record.py` | Starts the real stack with no seeded job, opens 3 headless Chromium surfaces, captures them with the CDP screencast, runs every beat paced to its narration, records camera keys, waits, overlays, audio and fact checks | `frames/{tern,amber,stage}/`, `overlays/`, `audio/`, `timeline.json`, `checks.json` |
| compose | `video/compose.py` | Layouts, eased zooms, split windows, crossfades, captions, "Sped up N×" badges, narration and dialogue mix, loudness to −16 LUFS | `out/film.mp4`, `out/film_no_narration.mp4`, `out/*.wav`, `out/captions.srt`, `out/cue_sheet.csv`, `out/edl.json` |
| verify | `video/verify.py` | H.264/AAC 1920×1080, duration equals the edit, no black stretch over 1 s, no freeze over 12 s, every narration clip transcribes (faster-whisper) to its line, every fact check passed, contact sheet | `out/verify_report.md`, `out/contact_sheet.jpg` |

## Pre-flight (the pipeline checks these itself; listed for humans)

- [ ] Ports 8700, 8710 and 5173 are free. `record.py` refuses to start otherwise; stop any `scripts/demo.py` first.
- [ ] `tesseract --version` works. Cobalt's scanned quote needs OCR.
- [ ] The `claude` CLI is installed and logged in (default `--assistant claude`), for Tern's chat and voice answers. Without it those two beats fail their checks. Pass `--assistant codex` to use the Codex CLI instead; its model id is then not recorded and the end card says INCONCLUSIVE.
- [ ] About 10 GB is free under `var/video/`. The frames are 2× JPEGs.
- [ ] Nothing CPU-heavy is running. OCR and the screencast share the machine.

## Re-recording the voiceover

The placeholder narration is meant to be replaced.

1. Open `out/cue_sheet.csv`. Each row is one line, with its start time in the film, its length and its text.
2. Record each line, matching its length to within ±10 %. A slightly shorter line is fine; a much longer one overruns the picture.
3. Either drop the lines on a timeline over `film_no_narration.mp4` in any editor, or place the files with ffmpeg:

```bash
# your_narration.wav: one file, already placed on the film's timeline (same length as the film)
ffmpeg -i out/film_no_narration.mp4 -i your_narration.wav \
  -filter_complex "[0:a][1:a]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k final_with_our_voice.mp4
```

4. To re-time the picture to a new read instead, put your WAVs in `vo/` under the same names, update `vo/manifest.json` durations, and rerun `produce.py --from record`. Every beat is paced to its narration.

Keep the dialogue beat (`voice`) as is: the question and Tern's spoken answer are in `dialogue.wav`, not in the narration.

## If a take fails

`produce.py` stops at the failing stage. `record.py` writes `error_<beat>.png` and exits 1 if any fact check failed.

| Symptom | Fix |
|---|---|
| `port 8700 is busy` | Another demo is running. Stop it (Ctrl+C in its terminal) and rerun. |
| `chat_brief` / `voice` check fails "provider" | `codex login`, or run with `--assistant router` and an API key. |
| `replies` times out waiting for the V-A escalation | OCR is slow or Tesseract is missing. Check `tesseract --version` and that the CPU is idle, then rerun. |
| A zoom lands on the wrong element | Tern's markup changed. Fix the locator in `video/record.py` (beat functions are named `a_<beat>`). |
| `verify` fails the narration ASR check | A line is mispronounced. Reword it in `storyboard.yaml` (for example, spell out numbers) and rerun from `tts`. |
| A black or frozen stretch | Look at `out/contact_sheet.jpg` and `edl.json`. Usually a beat ran long; check its `error_*.png`. |
