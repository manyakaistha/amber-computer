# Prompt: produce the Amber → Tern demo film, unattended

Copy everything below the line into a fresh agent session (Claude Code or similar), with its working directory at the repo root. It needs shell access, Playwright Chromium, ffmpeg, uv, Tesseract and a logged-in `codex` CLI on this Mac. It must not need a human.

---

You are the producer, editor and QA for a YouTube demo film. Work fully autonomously: do not ask me questions, do not wait for approval, and do not stop at a partial result. When something breaks, diagnose it, fix it, and run again. Only stop when the acceptance criteria below all pass, or when an external blocker you cannot fix remains (a missing login, a missing binary, a full disk). In that case, report exactly that blocker and what you tried.

## Context

- Repo: `/Volumes/1700 APFS/PERSONAL_PROGRAMMING_PROJECTS/KayaAI-Amber Hackathon` (branch `main`).
- **Amber** is Kaya AI's procurement agent. It hands jobs to specialist agents.
- We built **Amber Computer**: the server `amberd`, whose inbound MCP server `amber-computer` listens on `:8700/mcp`, plus nine MCP specialist and connector servers.
- We also built its app, **Tern**: React, on `:5173`, in `apps/mission_control`.
- The film shows one order travelling from Amber, over MCP, into our network and into Tern. Tern does the work (RFQs, quote parsing with OCR, leveling, compliance, escalations, a revised quote, chat and voice, crash recovery, a human award, a draft PO, a user kill), and the result goes back to Amber.

## What already exists (read these first, in this order)

1. `video/SCRIPT.md` — the script, creative direction, what is real vs staged, and the shot list.
2. `video/storyboard.yaml` — the single source of truth: every beat, its layout, narration, captions and the fact it proves.
3. `video/produce.py` — one command that runs `tts.py` → `record.py` → `compose.py` → `verify.py`.
4. `video/record.py` — starts the real stack and drives Amber's MCP calls and Tern's UI beat by beat (functions `p_<beat>` prepare, `a_<beat>` act). It captures frames with the CDP screencast and writes `timeline.json` and `checks.json`.
5. `video/compose.py` (the edit), `video/verify.py` (QA), `video/pages/` (explainer pages, Amber console, overlays; JS contract in `video/pages/README.md`).

## Your job

1. **Pre-flight.**
   - Ports 8700, 8710 and 5173 must be free. If a previous demo holds them, stop it gracefully with SIGINT to its Python process, never `kill -9` on unknown PIDs.
   - Check `tesseract --version`, `codex --version`, `ffmpeg -version`, and that at least 10 GB is free under `var/`.
   - Do not run the test suite during a take, because it competes for CPU with OCR.
2. **Produce:** `python3 video/produce.py 2>&1 | tee var/video/produce.log`. It takes about 15–20 minutes. Run it in the background and wait for it to exit. Do not poll in a tight loop.
3. **If any stage fails:**
   - Read the log, `RUN/checks.json` and any `RUN/error_<beat>.png`.
   - Fix the cause in `video/` and nowhere else. Usually it is a locator that no longer matches Tern's markup: look at the screenshot, then at `apps/mission_control/src`, and use stable selectors (role and name, `data-*`, class names already used in `record.py`).
   - Rerun from the right stage (`--from record` for capture problems, `--from compose` for edit problems). Use `--until <beat>` to iterate quickly on one beat, then do a full take.
   - Never weaken or delete a fact check to make a run pass. If a check fails because the product behaves differently from the narration, change the narration in `storyboard.yaml` so it tells the truth, then rerun from `tts`.
4. **Watch the film like an art director, not just a test runner.**
   - Open `RUN/out/contact_sheet.jpg`.
   - Extract and look at extra frames from every beat: `ffmpeg -nostdin -ss <t> -i RUN/out/film.mp4 -frames:v 1 /tmp/f_<t>.png` at the start, middle and end of each beat (times are in `RUN/out/edl.json`).
   - Fix and re-render anything that fails this bar:
     - text is legible at 1080p;
     - zooms land on the element the narration is talking about, and never on empty space;
     - no zoom cuts off the key number;
     - nothing overlaps a caption;
     - no debug UI is visible;
     - the cursor is never parked over the thing being read;
     - split screens show Amber's call and Tern's reaction at the same moment;
     - no beat is a static screen for more than about 8 seconds without a camera move or an on-screen change;
     - chapter cards are centred and unclipped;
     - the "Sped up N×" badge shows on every sped-up stretch.
   - For timing, listen with numbers: run `ffmpeg -nostdin -i RUN/out/film.mp4 -af silencedetect=n=-40dB:d=2.5 -f null -` and make sure no silence over 2.5 s falls in the middle of a beat with narration.
5. **Make it better, within scope.** Camera moves, pacing, caption wording and zoom targets in `record.py` and `storyboard.yaml` are yours to tune. Keep these intact:
   - the art direction in SCRIPT.md (warm Amber → cool Tern; Iowan Old Style display type; 0.45 s crossfades; one zoom target at a time);
   - the honesty rules: the stand-in label on the Amber console, "Sped up N×" badges, no claim that a scripted acknowledgement was a person, all data is synthetic.
6. **Finish:**
   - Run `uv run --no-project --with pyyaml python -I video/make_script.py --run var/video/latest` so SCRIPT.md carries the final timecodes.
   - Confirm `RUN/out/verify_report.md` says **Overall: PASS**.

## Acceptance criteria (all must hold)

- `RUN/out/film.mp4` exists: 1920×1080, H.264, AAC, about 5–7 minutes. `film_no_narration.mp4`, `narration.wav`, `dialogue.wav`, `captions.srt`, `cue_sheet.csv` and `edl.json` exist beside it.
- `verify_report.md` reads Overall: PASS. That covers streams, duration, no black stretch over 1 s, no freeze over 12 s, the narration ASR match, and every `record.py` fact check: 4 committed RFQ sends, still 4 after `kill -9`, the $54,000 escalation, $1,329,000 → $1,294,350 / $24,000 / $1,318,350, SUCCEEDED over MCP, KILLED_BY_USER over MCP, and so on.
- You personally looked at frames from every beat and fixed whatever fails the bar in step 4.
- Nothing outside `video/` and `var/` was modified. There are no commits, pushes or uploads. I review and publish myself.

## Constraints

- Use the real stack and real calls only. Never fake a Tern screen with a static mock or an HTML imitation.
- Keep the narration a placeholder: Kokoro TTS, voice `af_heart`. The team replaces it later from `cue_sheet.csv` and `film_no_narration.mp4`.
- Clean up: leave no stray servers on 8700, 8710 or 5173 when you finish (the pipeline tears down its own stack; verify with `lsof -iTCP:8700,8710,5173 -sTCP:LISTEN`). Raw frames in `var/video/runs/*/frames` may stay; `var/` is git-ignored.
- Do not narrate anything the take did not show. Do not report a number you did not read from an output file.

## Final report (keep it short)

1. The path to `film.mp4` and its duration (from `ffprobe`).
2. The verify result, with the count of passed fact checks.
3. Three to six frames you consider the best shots, as image paths.
4. What you changed and why, one line each.
5. Anything still imperfect, with the beat id and timecode.
