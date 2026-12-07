#!/usr/bin/env python
"""Synthesise the placeholder narration (and the project manager's spoken line) for every beat in storyboard.yaml.

    uv run --no-project --with kokoro-onnx --with soundfile --with pyyaml python -I video/tts.py --run RUN_DIR

Writes RUN_DIR/vo/<beat>.wav (narration), RUN_DIR/vo/user_line.wav (the spoken question, 48 kHz mono),
RUN_DIR/vo/user_mic.wav (the same line padded with silence, fed to Chromium's fake microphone) and
RUN_DIR/vo/manifest.json ({beat: {path, duration, text}}). record.py paces each beat to its narration length.

Engine: Kokoro (local ONNX, models in var/video/models; fetched on first use) and macOS `say` as the fallback.
The narration is a placeholder: the team re-records it later (see SCRIPT.md). Lines are cached by text+voice.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "var/video/models"
CACHE = ROOT / "var/video/tts-cache"
MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
SR_OUT = 48000


def fetch_models() -> bool:
    MODELS.mkdir(parents=True, exist_ok=True)
    for name in ("kokoro-v1.0.onnx", "voices-v1.0.bin"):
        dest = MODELS / name
        if not dest.exists() or dest.stat().st_size < 1_000_000:
            print(f"downloading {name} ...", flush=True)
            try:
                urllib.request.urlretrieve(MODEL_URL + name, dest)
            except OSError as exc:
                print(f"  kokoro model download failed: {exc}", flush=True)
                return False
    return True


class Engine:
    def __init__(self, prefer: str = "kokoro"):
        self.kokoro = None
        if prefer == "kokoro":
            try:
                from kokoro_onnx import Kokoro
                if fetch_models():
                    self.kokoro = Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))
            except ImportError:
                print("kokoro-onnx not installed; falling back to macOS say", flush=True)
        self.name = "kokoro" if self.kokoro else "say"
        if self.kokoro is None and not shutil.which("say"):
            raise SystemExit("no TTS engine: install kokoro-onnx or run on macOS (say)")

    def synth(self, text: str, voice: str, out: Path, speed: float = 1.0) -> None:
        """Write a 48 kHz mono 16-bit WAV."""
        key = hashlib.sha256(f"{self.name}|{voice}|{speed}|{text}".encode()).hexdigest()[:20]
        cached = CACHE / f"{key}.wav"
        if not cached.exists():
            CACHE.mkdir(parents=True, exist_ok=True)
            raw = cached.with_suffix(".raw.wav")
            if self.kokoro is not None:
                import soundfile as sf
                samples, sr = self.kokoro.create(text, voice=voice, speed=speed, lang="en-us")
                sf.write(raw, samples, sr)
            else:
                aiff = cached.with_suffix(".aiff")
                subprocess.run(["say", "-v", "Samantha", "-o", str(aiff), text], check=True)
                raw = aiff
            subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(raw), "-ac", "1", "-ar", str(SR_OUT),
                            "-sample_fmt", "s16", str(cached)], check=True)
            raw.unlink()
        shutil.copy(cached, out)


def duration(path: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
                         check=True, capture_output=True, text=True).stdout
    return float(out.strip())


def pad(src: Path, dest: Path, before: float, after: float) -> None:
    subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(src), "-af",
                    f"adelay={int(before * 1000)},apad=pad_dur={after}", "-ac", "1", "-ar", str(SR_OUT),
                    "-sample_fmt", "s16", str(dest)], check=True)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--run", required=True, help="run directory (var/video/runs/<stamp>)")
    ap.add_argument("--storyboard", default=str(ROOT / "video/storyboard.yaml"))
    ap.add_argument("--engine", choices=("kokoro", "say"), default="kokoro")
    ap.add_argument("--speed", type=float, default=1.0, help="narration speed (Kokoro)")
    args = ap.parse_args()

    sb = yaml.safe_load(Path(args.storyboard).read_text())
    meta = sb["meta"]
    vo_dir = Path(args.run) / "vo"
    vo_dir.mkdir(parents=True, exist_ok=True)
    eng = Engine(args.engine)
    manifest: dict[str, dict] = {"_engine": {"name": eng.name, "narrator": meta["narrator_voice"],
                                             "user": meta["user_voice"]}}
    total = 0.0
    for beat in sb["beats"]:
        text = " ".join((beat.get("vo") or "").split())
        if not text:
            continue
        out = vo_dir / f"{beat['id']}.wav"
        eng.synth(text, meta["narrator_voice"], out, args.speed)
        d = duration(out)
        total += d
        manifest[beat["id"]] = {"path": str(out), "duration": round(d, 3), "text": text}
        print(f"  {beat['id']:18s} {d:5.1f}s  {len(text.split())} words", flush=True)

    user = vo_dir / "user_line.wav"
    eng.synth(meta["user_line"], meta["user_voice"], user, 1.0)
    pad(user, vo_dir / "user_mic.wav", before=0.6, after=4.0)
    manifest["_user_line"] = {"path": str(user), "duration": round(duration(user), 3), "text": meta["user_line"],
                              "mic_path": str(vo_dir / "user_mic.wav"), "mic_lead_in": 0.6}
    (vo_dir / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print(f"narration: {total:.1f}s across {len(manifest) - 2} beats (engine {eng.name})", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
