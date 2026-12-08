#!/usr/bin/env python
"""One command, no human input: narration -> live recording -> edit -> verification.

    python3 video/produce.py                 # full film into var/video/runs/<stamp>/out/film.mp4
    python3 video/produce.py --until rfq_approve --no-verify     # development: stop after a beat
    python3 video/produce.py --run var/video/runs/<stamp> --from compose   # re-edit an existing take

Stages (each in its own uv environment, so nothing is installed into the project):
  tts      video/tts.py      Kokoro narration + the spoken question       (kokoro-onnx, soundfile)
  record   video/record.py   real stack + Playwright + CDP screencast     (workspace, playwright, faster-whisper)
  compose  video/compose.py  layouts, zooms, crossfades, overlays, audio  (opencv, numpy)
  verify   video/verify.py   streams, black/frozen, ASR, fact checks      (faster-whisper, opencv)
On success var/video/latest points at the run. Exit code is non-zero if any stage or check fails.
"""
from __future__ import annotations

import argparse
import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PW = "playwright==1.57.0"
STAGES = ("tts", "record", "compose", "verify")


def run(stage: str, cmd: list[str]) -> None:
    print(f"\n=== {stage}: {' '.join(cmd[:8])} ...", flush=True)
    t = time.time()
    env = {**os.environ, "_ZO_DOCTOR": "0", "PYTHONUNBUFFERED": "1"}
    rc = subprocess.run(cmd, cwd=ROOT, env=env, stdin=subprocess.DEVNULL).returncode
    print(f"=== {stage} finished in {time.time() - t:.0f}s (exit {rc})", flush=True)
    if rc != 0:
        raise SystemExit(f"{stage} failed with exit code {rc}")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--run", help="existing run dir (default: a new var/video/runs/<stamp>)")
    ap.add_argument("--from", dest="start", choices=STAGES, default="tts")
    ap.add_argument("--until", help="record only up to this beat id")
    ap.add_argument("--no-verify", action="store_true")
    ap.add_argument("--assistant", default="claude", choices=("claude", "codex"),
                    help="Tern chat: claude (Claude CLI via the Claude Pool, Sonnet) or codex")
    ap.add_argument("--assistant-model", default="claude-sonnet-5-5", choices=("claude-sonnet-5-5", "claude-haiku-5-5"))
    args = ap.parse_args()

    rd = Path(args.run) if args.run else ROOT / "var/video/runs" / time.strftime("%Y%m%d-%H%M%S")
    rd = rd.resolve()
    rd.mkdir(parents=True, exist_ok=True)
    print(f"run dir: {rd}", flush=True)
    todo = STAGES[STAGES.index(args.start):]
    if args.no_verify:
        todo = tuple(s for s in todo if s != "verify")
    uvr = ["uv", "run", "--no-project"]
    if "tts" in todo:
        run("tts", uvr + ["--with", "kokoro-onnx", "--with", "soundfile", "--with", "pyyaml", "python", "-I",
                          "video/tts.py", "--run", str(rd)])
    if "record" in todo:
        cmd = ["uv", "run", "--all-packages", "--with", PW, "--with", "faster-whisper", "python", "video/record.py",
               "--run", str(rd), "--assistant", args.assistant,
               "--assistant-model", args.assistant_model]
        if args.until:
            cmd += ["--until", args.until]
        run("record", cmd)
    if "compose" in todo:
        run("compose", uvr + ["--with", "opencv-python-headless", "--with", "numpy", "--with", "pyyaml", "python",
                              "-I", "video/compose.py", "--run", str(rd)])
    if "verify" in todo:
        # faster-whisper 1.2.1 passes metadata_errors to av.open, which PyAV 19 removed.
        run("verify", uvr + ["--with", "faster-whisper", "--with", "av==15.1.0", "--with", "opencv-python-headless", "--with", "numpy",
                             "python", "-I", "video/verify.py", "--run", str(rd)])
    latest = ROOT / "var/video/latest"
    if latest.is_symlink():
        latest.unlink()
    if not latest.exists():
        latest.symlink_to(rd)
    print(f"\nfilm: {rd / 'out/film.mp4'}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
