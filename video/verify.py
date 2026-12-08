#!/usr/bin/env python
"""Prove the film is right before anyone uploads it.

    uv run --no-project --with faster-whisper --with opencv-python-headless --with numpy python -I video/verify.py --run RUN_DIR

Checks (any FAIL exits 1) and writes RUN_DIR/out/verify_report.md plus RUN_DIR/out/contact_sheet.jpg:
  * film.mp4 and film_no_narration.mp4: H.264 1920x1080, AAC, same duration as edl.json (+-0.5 s)
  * no black stretch longer than 1.0 s (ffmpeg blackdetect) and no frozen picture longer than 12 s (freezedetect)
  * every narration clip transcribes (local faster-whisper) to >= 85% word overlap with its storyboard text
  * the narration track is audible at every cue in cue_sheet.csv
  * every fact check record.py made on the take passed (checks.json)
  * contact sheet: one frame from the middle of every beat, for a human/agent visual pass
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np


def probe(path: Path) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries",
                          "stream=codec_type,codec_name,width,height,sample_rate:format=duration", "-of", "json",
                          str(path)], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def words(s: str) -> list[str]:
    s = s.lower().replace("-", " ")
    return re.findall(r"[a-z0-9']+", s)


_ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen " \
        "seventeen eighteen nineteen".split()
_TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()


def _say(n: int) -> str:
    """Integer -> English words, the way the storyboard spells numbers ("one million two hundred ninety four ...")."""
    if n < 20:
        return _ONES[n]
    if n < 100:
        return _TENS[n // 10] + ("" if n % 10 == 0 else " " + _ONES[n % 10])
    if n < 1000:
        return _ONES[n // 100] + " hundred" + ("" if n % 100 == 0 else " " + _say(n % 100))
    for size, name in ((10**9, "billion"), (10**6, "million"), (1000, "thousand")):
        if n >= size:
            return _say(n // size) + " " + name + ("" if n % size == 0 else " " + _say(n % size))
    return str(n)


# Whisper consistently mishears the two invented names; the check is about the words, not the spelling.
_NAME_FIXES = [(r"\bturn('s)?\b", r"tern\1"), (r"\btarn[\s-]*(hollow|hello|halo|ellow|ellows|allow|hallow)s?\b", "tarnhollow"),
               (r"\btarn(hollow|hello|halo|ellow|ellows|allow|hallow)s?\b", "tarnhollow"), (r"\bkiloamps?\b", "ka")]


def normalise_hyp(hyp: str) -> str:
    """Spell out digits ($1,294,350 -> one million ... dollars) and undo known name mishearings."""
    def num(m: re.Match) -> str:
        n = int(m.group(2).replace(",", ""))
        return _say(n) + (" dollars" if m.group(1) else "")
    out = re.sub(r"(\$)?(\d{1,3}(?:,\d{3})+|\d+)(?![\d.])", num, hyp)
    out = out.lower()
    for pat, rep in _NAME_FIXES:
        out = re.sub(pat, rep, out)
    return out


def overlap(ref: str, hyp: str) -> float:
    r, h = words(normalise_hyp(ref)), words(normalise_hyp(hyp))
    if not r:
        return 1.0
    hs = {}
    for w in h:
        hs[w] = hs.get(w, 0) + 1
    hit = 0
    for w in r:
        if hs.get(w, 0) > 0:
            hs[w] -= 1
            hit += 1
    return hit / len(r)


def detect(path: Path, filt: str, key: str) -> list[tuple[float, float]]:
    err = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-i", str(path), "-vf", filt, "-an", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    spans = []
    if key == "black":
        for m in re.finditer(r"black_start:([\d.]+) black_end:([\d.]+)", err):
            spans.append((float(m.group(1)), float(m.group(2))))
    else:
        starts = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", err)]
        ends = [float(x) for x in re.findall(r"freeze_end: ([\d.]+)", err)]
        spans = list(zip(starts, ends + [float("inf")] * (len(starts) - len(ends))))
    return spans


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--run", required=True)
    ap.add_argument("--no-asr", action="store_true", help="skip the whisper transcription check")
    args = ap.parse_args()
    run = Path(args.run).resolve()
    out = run / "out"
    edl = json.loads((out / "edl.json").read_text())
    results: list[tuple[str, bool, str]] = []

    def check(name, ok, detail=""):
        results.append((name, bool(ok), str(detail)))
        print(f"{'PASS' if ok else 'FAIL'}  {name}  {detail}", flush=True)

    # 1. container and streams
    for name in ("film.mp4", "film_no_narration.mp4"):
        p = out / name
        if not p.exists():
            check(f"{name} exists", False)
            continue
        info = probe(p)
        v = [s for s in info["streams"] if s["codec_type"] == "video"]
        a = [s for s in info["streams"] if s["codec_type"] == "audio"]
        dur = float(info["format"]["duration"])
        check(f"{name} video is h264 1920x1080", v and v[0]["codec_name"] == "h264" and v[0]["width"] == 1920
              and v[0]["height"] == 1080, v[0] if v else "no video")
        check(f"{name} has AAC audio", a and a[0]["codec_name"] == "aac", a[0] if a else "no audio")
        check(f"{name} duration matches the edit", abs(dur - edl["total"]) < 0.6, f"{dur:.1f}s vs {edl['total']:.1f}s")

    film = out / "film.mp4"
    # 2. black and frozen stretches
    black = [s for s in detect(film, "blackdetect=d=0.5:pix_th=0.08", "black") if s[1] - s[0] > 1.0]
    check("no black stretch > 1 s", not black, black)
    frozen = [s for s in detect(film, "freezedetect=n=0.002:d=12", "freeze") if s[1] - s[0] > 12]
    check("no frozen picture > 12 s", not frozen, frozen)

    # 3. narration audible at every cue
    cues = list(csv.DictReader(open(out / "cue_sheet.csv")))
    quiet = []
    for c in cues:
        st, en = float(c["start"]), float(c["end"])
        err = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-ss", f"{st:.2f}", "-t", f"{max(0.5, en - st):.2f}", "-i",
                              str(out / "narration.wav"), "-af", "volumedetect", "-f", "null", "-"],
                             capture_output=True, text=True).stderr
        m = re.search(r"mean_volume: (-?[\d.]+) dB", err)
        if not m or float(m.group(1)) < -45:
            quiet.append(c["beat"])
    check("narration audible at every cue", not quiet, quiet)

    # 4. narration transcribes to the script
    if not args.no_asr:
        from faster_whisper import WhisperModel
        model = WhisperModel("base.en", device="cpu", compute_type="int8")
        vo = json.loads((run / "vo/manifest.json").read_text())
        bad = []
        for bid, info in vo.items():
            if bid.startswith("_"):
                continue
            segs, _ = model.transcribe(info["path"], beam_size=1)
            hyp = " ".join(s.text for s in segs)
            score = overlap(info["text"], hyp)
            if score < 0.85:
                bad.append(f"{bid} {score:.2f}: {hyp[:90]}")
        check("every narration clip says its storyboard line (>=85% words)", not bad, "; ".join(bad))

    # 5. fact checks from the take
    checks = json.loads((run / "checks.json").read_text())
    failed = [f"[{c['beat']}] {c['check']}: {c['detail']}" for c in checks if not c["ok"]]
    check(f"record.py fact checks ({len(checks)})", not failed, "; ".join(failed))
    # 5b. honesty: the film says its data is fictional and names its models and cost (hackathon rules)
    srt = (out / "captions.srt").read_text().lower() if (out / "captions.srt").exists() else ""
    check("captions say the scenario is synthetic/fictional", "synthetic" in srt or "fictional" in srt)
    cu = run / "chat_usage.json"
    card = json.loads(cu.read_text())["end_card_lines"] if cu.exists() else []
    check("Models & cost end card was recorded, no unfilled {{TOKEN}}",
          bool(card) and not any("{{" in t for t in card), card)
    errs = [b["id"] for b in json.loads((run / "timeline.json").read_text())["beats"] if b.get("error")]
    check("every beat ran without error", not errs, errs)

    # 6. contact sheet
    cap = cv2.VideoCapture(str(film))
    tiles = []
    for b in edl["beats"]:
        t = b["out_start"] + b["out_duration"] * 0.6
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, fr = cap.read()
        if not ok:
            continue
        fr = cv2.resize(fr, (480, 270), interpolation=cv2.INTER_AREA)
        cv2.rectangle(fr, (0, 0), (480, 26), (20, 30, 30), -1)
        cv2.putText(fr, f"{b['out_start']:6.1f}s  {b['beat']}", (8, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.5,
                    (240, 240, 240), 1, cv2.LINE_AA)
        tiles.append(fr)
    cols = 5
    while len(tiles) % cols:
        tiles.append(np.zeros_like(tiles[0]))
    rows = [np.hstack(tiles[i:i + cols]) for i in range(0, len(tiles), cols)]
    cv2.imwrite(str(out / "contact_sheet.jpg"), np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 88])

    ok = all(r[1] for r in results)
    lines = ["# Film verification", "", f"Run: `{run}`", f"Film: `{film}` ({edl['total']:.1f} s)", "",
             "| Check | Result | Detail |", "|---|---|---|"]
    lines += [f"| {n} | {'PASS' if o else 'FAIL'} | {d[:300].replace('|', '/')} |" for n, o, d in results]
    lines += ["", f"Overall: **{'PASS' if ok else 'FAIL'}**", "", "Contact sheet: `out/contact_sheet.jpg`"]
    (out / "verify_report.md").write_text("\n".join(lines) + "\n")
    print(f"\nOVERALL: {'PASS' if ok else 'FAIL'}  ({out / 'verify_report.md'})")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
