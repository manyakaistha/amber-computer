#!/usr/bin/env python
"""Cut the recorded run into the film: layouts, camera moves, crossfades, overlays, narration and dialogue.

    uv run --no-project --with opencv-python-headless --with numpy --with pyyaml python -I video/compose.py --run RUN_DIR

Reads RUN_DIR/timeline.json (record.py), RUN_DIR/frames/<surface>/index.json, RUN_DIR/overlays/*.png and
RUN_DIR/vo/manifest.json (tts.py). Writes RUN_DIR/out/:
  film.mp4                 1920x1080 30 fps H.264 + AAC: narration + dialogue (the YouTube cut)
  film_no_narration.mp4    same picture, dialogue only (the project manager's question and Tern's talkback)
  narration.wav            the placeholder narration on the film's timeline (replace with the team's voice)
  dialogue.wav             the in-app audio on the film's timeline
  captions.srt             narration captions
  cue_sheet.csv            one row per narration line: start, end, text (record the team's voice against this)
  edl.json                 beat -> output start/duration, speed-ups applied
Waits that record.py marked (model latency, parsing, restarts) are sped up and carry a visible "Sped up N×" badge.
"""
from __future__ import annotations

import argparse
import bisect
import csv
import json
import re
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

W, H = 1920, 1080
XF = 0.45                 # crossfade between beats (s)
BADGES = (2, 3, 4, 6, 8, 12)
SPLIT_AMBER = (33, 128, 640, 900)     # x, y, w, h of the Amber window (matches record.py label positions)
SPLIT_TERN = (706, 128, 1180, 900)
RADIUS = 18


def ease(t: float) -> float:
    t = min(max(t, 0.0), 1.0)
    return 4 * t * t * t if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2


# ----------------------------------------------------------------------------------------------- sources
class Surface:
    def __init__(self, d: Path):
        idx = json.loads((d / "index.json").read_text())
        frames = sorted(idx["frames"], key=lambda f: f[0])
        self.dir = d
        self.ts = [f[0] for f in frames]
        self.names = [f[1] for f in frames]
        self.cache: dict[str, np.ndarray] = {}
        self.order: list[str] = []

    def at(self, t: float) -> np.ndarray | None:
        i = bisect.bisect_right(self.ts, t) - 1
        if i < 0:
            i = 0 if self.ts else -1
        if i < 0:
            return None
        name = self.names[i]
        img = self.cache.get(name)
        if img is None:
            img = cv2.imread(str(self.dir / name), cv2.IMREAD_COLOR)
            self.cache[name] = img
            self.order.append(name)
            if len(self.order) > 8:
                self.cache.pop(self.order.pop(0), None)
        return img


class Overlay:
    def __init__(self, path: str):
        rgba = cv2.imread(path, cv2.IMREAD_UNCHANGED)
        if rgba is None:
            raise FileNotFoundError(path)
        if rgba.shape[2] == 3:
            rgba = np.dstack([rgba, np.full(rgba.shape[:2], 255, np.uint8)])
        if rgba.shape[1] != W or rgba.shape[0] != H:
            rgba = cv2.resize(rgba, (W, H), interpolation=cv2.INTER_AREA)
        ys, xs = np.nonzero(rgba[:, :, 3])
        if len(xs) == 0:
            self.box = None
            return
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        self.box = (x0, y0, x1, y1)
        crop = rgba[y0:y1, x0:x1]
        self.rgb = crop[:, :, :3].astype(np.float32)
        self.a = crop[:, :, 3:4].astype(np.float32) / 255.0

    def draw(self, frame: np.ndarray, alpha: float) -> None:
        if self.box is None or alpha <= 0:
            return
        x0, y0, x1, y1 = self.box
        roi = frame[y0:y1, x0:x1].astype(np.float32)
        a = self.a * alpha
        frame[y0:y1, x0:x1] = (roi * (1 - a) + self.rgb * a).astype(np.uint8)


def rounded_mask(w: int, h: int, r: int) -> np.ndarray:
    m = np.zeros((h, w), np.uint8)
    cv2.rectangle(m, (r, 0), (w - r - 1, h - 1), 255, -1)
    cv2.rectangle(m, (0, r), (w - 1, h - r - 1), 255, -1)
    for cx, cy in ((r, r), (w - r - 1, r), (r, h - r - 1), (w - r - 1, h - r - 1)):
        cv2.circle(m, (cx, cy), r, 255, -1, lineType=cv2.LINE_AA)
    return m


def split_base(bg_path: Path) -> np.ndarray:
    bg = cv2.imread(str(bg_path), cv2.IMREAD_COLOR)
    if bg is None:
        bg = np.full((H, W, 3), (236, 240, 238), np.uint8)
    bg = cv2.resize(bg, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32)
    shadow = np.zeros((H, W), np.float32)
    for x, y, w, h in (SPLIT_AMBER, SPLIT_TERN):
        shadow[y + 14:y + h + 14, x:x + w] = rounded_mask(w, h, RADIUS) / 255.0
    shadow = cv2.GaussianBlur(shadow, (0, 0), 22) * 0.34
    out = bg * (1 - shadow[..., None]) + np.array([30, 40, 28], np.float32) * shadow[..., None]
    return out.astype(np.uint8)


# ----------------------------------------------------------------------------------------------- time maps
class BeatPlan:
    def __init__(self, b: dict, fps: int):
        self.b = b
        t0, t1 = b["t0"], b["t1"]
        waits = sorted([max(t0, s), min(t1, e or t1)] for s, e in b["waits"] if (e or t1) > t0 and s < t1)
        merged: list[list[float]] = []
        for s, e in waits:
            if merged and s <= merged[-1][1]:
                merged[-1][1] = max(merged[-1][1], e)
            elif e - s > 0.05:
                merged.append([s, e])
        self.pieces: list[tuple[float, float, float]] = []  # (src_a, src_b, speed)
        cur = t0
        for s, e in merged:
            if s > cur:
                self.pieces.append((cur, s, 1.0))
            length = e - s
            want = min(length, max(0.9, min(3.2, length / 5)))
            speed = length / want
            if speed >= 1.5:
                speed = min(BADGES, key=lambda f: abs(length / f - want))
                speed = max(speed, 1.0)
            else:
                speed = 1.0
            self.pieces.append((s, e, speed))
            cur = e
        if t1 > cur:
            self.pieces.append((cur, t1, 1.0))
        self.out_lens = [(bb - a) / sp for a, bb, sp in self.pieces]
        self.duration = sum(self.out_lens)

    def src(self, u: float) -> tuple[float, float]:
        """Output time within the beat -> (source time, speed)."""
        acc = 0.0
        for (a, b, sp), ln in zip(self.pieces, self.out_lens):
            if u <= acc + ln:
                return min(b, a + (u - acc) * sp), sp
            acc += ln
        a, b, sp = self.pieces[-1]
        return b, sp

    def out(self, s: float) -> float:
        """Source time -> output time within the beat."""
        acc = 0.0
        for (a, b, sp), ln in zip(self.pieces, self.out_lens):
            if s <= b:
                return acc + max(0.0, s - a) / sp
            acc += ln
        return self.duration


class Camera:
    def __init__(self, keys: list[dict], vp: dict):
        self.full = (0.0, 0.0, float(vp["width"]), float(vp["height"]))
        self.keys = sorted(keys, key=lambda k: k["t"])

    def at(self, s: float) -> tuple[float, float, float, float]:
        frm, to, t, dur = self.full, self.full, -1e18, 1.0
        for k in self.keys:
            if k["t"] > s:
                break
            cur = self._lerp(frm, to, (k["t"] - t) / dur)
            frm, to, t, dur = cur, tuple(k["rect"]) if k["rect"] else self.full, k["t"], max(0.05, k["dur"])
        return self._lerp(frm, to, (s - t) / dur)

    @staticmethod
    def _lerp(a, b, x):
        e = ease(x)
        return tuple(a[i] + (b[i] - a[i]) * e for i in range(4))


def render_view(img: np.ndarray, rect, vp: dict, ow: int, oh: int) -> np.ndarray:
    sx = img.shape[1] / vp["width"]
    sy = img.shape[0] / vp["height"]
    x, y, w, h = rect
    x0, y0 = int(round(x * sx)), int(round(y * sy))
    x1, y1 = int(round((x + w) * sx)), int(round((y + h) * sy))
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(img.shape[1], max(x0 + 2, x1)), min(img.shape[0], max(y0 + 2, y1))
    roi = img[y0:y1, x0:x1]
    interp = cv2.INTER_AREA if roi.shape[1] > ow else cv2.INTER_CUBIC
    return cv2.resize(roi, (ow, oh), interpolation=interp)


DRIFT = 0.03  # full-frame beats push in by 3% over their length, so long reading holds never sit as a frozen picture


def drift(rect, u: float, duration: float):
    """Slow, linear push-in toward the rect's centre (a gentle Ken Burns on top of the measured camera)."""
    x, y, w, h = rect
    k = 1.0 - DRIFT * max(0.0, min(1.0, u / max(duration, 1e-6)))
    cx, cy = x + w / 2, y + h / 2
    return (cx - w * k / 2, cy - h * k / 2, w * k, h * k)


# ----------------------------------------------------------------------------------------------- composer
class Composer:
    def __init__(self, run: Path):
        self.run = run
        self.tl = json.loads((run / "timeline.json").read_text())
        self.fps = int(self.tl["fps"])
        self.surf = {k: Surface(Path(v["dir"])) for k, v in self.tl["surfaces"].items()}
        self.base = split_base(run / "overlays/split_bg.png")
        self.labels = [Overlay(str(run / "overlays/label_amber.png")), Overlay(str(run / "overlays/label_tern.png"))]
        self.masks = {"amber": rounded_mask(SPLIT_AMBER[2], SPLIT_AMBER[3], RADIUS)[..., None] / 255.0,
                      "tern": rounded_mask(SPLIT_TERN[2], SPLIT_TERN[3], RADIUS)[..., None] / 255.0}
        self.badges = {f: Overlay(str(run / f"overlays/badge_{f}x.png")) for f in BADGES
                       if (run / f"overlays/badge_{f}x.png").exists()}
        self.ov_cache: dict[str, Overlay] = {}
        self.plans = [BeatPlan(b, self.fps) for b in self.tl["beats"] if b["t0"] and b["t1"]]
        self.starts: list[float] = []
        t = 0.0
        for i, p in enumerate(self.plans):
            self.starts.append(t)
            t += p.duration - (XF if i < len(self.plans) - 1 else 0.0)
        self.total = t
        self.cams = []
        carried: list[dict] = []
        for p in self.plans:
            b = p.b
            vp = {"width": 1920, "height": 1080} if b["layout"] == "stage" else (b.get("tern_viewport") or self.tl["tern_full"])
            carried = (carried if b.get("camera_continues") else []) + b["camera"]
            self.cams.append(Camera(carried, vp))

    def overlay(self, path: str) -> Overlay:
        if path not in self.ov_cache:
            self.ov_cache[path] = Overlay(path)
        return self.ov_cache[path]

    def beat_frame(self, i: int, u: float) -> np.ndarray:
        p = self.plans[i]
        b = p.b
        s, speed = p.src(u)
        layout = b["layout"]
        vp = b.get("tern_viewport") or self.tl["tern_full"]
        if layout == "stage":
            frame = render_view(self.surf["stage"].at(s), drift(self.cams[i].at(s), u, p.duration), {"width": 1920, "height": 1080}, W, H)
        elif layout == "tern":
            frame = render_view(self.surf["tern"].at(s), drift(self.cams[i].at(s), u, p.duration), vp, W, H)
        else:  # split
            frame = self.base.copy()
            for key, (x, y, w, h), vpk in (("amber", SPLIT_AMBER, self.tl["amber_vp"]), ("tern", SPLIT_TERN, vp)):
                img = self.surf[key].at(s)
                rect = self.cams[i].at(s) if key == "tern" else (0, 0, vpk["width"], vpk["height"])
                win = render_view(img, rect, vpk, w, h).astype(np.float32)
                m = self.masks[key]
                roi = frame[y:y + h, x:x + w].astype(np.float32)
                frame[y:y + h, x:x + w] = (roi * (1 - m) + win * m).astype(np.uint8)
            for lab in self.labels:
                lab.draw(frame, 1.0)
        for ov in b["overlays"]:
            if ov.get("layer") == "split":
                continue
            t0, dur, fade = ov["t"], ov["dur"], ov.get("fade", 0.35)
            if t0 <= s <= t0 + dur:
                a = 1.0 if fade <= 0 else min(1.0, (s - t0) / fade, (t0 + dur - s) / fade)
                self.overlay(ov["png"]).draw(frame, max(0.0, a))
        if speed > 1.01 and int(round(speed)) in self.badges:
            self.badges[int(round(speed))].draw(frame, 1.0)
        return frame

    def render_video(self, out: Path, preview: float | None = None) -> None:
        n = int(self.total * self.fps) if preview is None else int(min(preview, self.total) * self.fps)
        ff = subprocess.Popen(["ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s",
                               f"{W}x{H}", "-r", str(self.fps), "-i", "-", "-c:v", "libx264", "-preset", "medium",
                               "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)],
                              stdin=subprocess.PIPE)
        for k in range(n):
            t = k / self.fps
            # inside the crossfade window bisect picks the later beat; step back to blend from the earlier one
            i = max(0, bisect.bisect_right(self.starts, t) - 1)
            if i > 0 and t < self.starts[i] + XF and t >= self.starts[i]:
                a = (t - self.starts[i]) / XF
                prev = self.beat_frame(i - 1, min(t - self.starts[i - 1], self.plans[i - 1].duration))
                cur = self.beat_frame(i, t - self.starts[i])
                frame = cv2.addWeighted(prev, 1 - ease(a), cur, ease(a), 0)
            else:
                frame = self.beat_frame(i, min(t - self.starts[i], self.plans[i].duration))
            ff.stdin.write(frame.tobytes())
            if k % (self.fps * 20) == 0:
                print(f"  video {t:6.1f}s / {n / self.fps:.1f}s", flush=True)
        ff.stdin.close()
        if ff.wait() != 0:
            raise SystemExit("ffmpeg video encode failed")

    # ---- audio
    def clips(self) -> tuple[list, list]:
        narration, dialogue = [], []
        for i, p in enumerate(self.plans):
            b = p.b
            if b.get("vo"):
                narration.append((self.starts[i] + p.out(b["t0"] + b["vo"]["delay"]), b["vo"]["path"], 1.0, b["id"]))
            for a in b.get("audio", []):
                dialogue.append((self.starts[i] + p.out(a["t"]), a["path"], a.get("gain", 1.0), a.get("kind")))
        return narration, dialogue

    def render_track(self, clips: list, out: Path) -> None:
        if not clips:
            subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
                            "-t", f"{self.total:.3f}", str(out)], check=True)
            return
        args = ["ffmpeg", "-nostdin", "-loglevel", "error", "-y"]
        parts = []
        for k, (t, path, gain, _) in enumerate(clips):
            args += ["-i", path]
            ms = max(0, int(t * 1000))
            parts.append(f"[{k}:a]aresample=48000,aformat=channel_layouts=stereo,volume={gain},adelay={ms}|{ms}[a{k}]")
        mix = "".join(f"[a{k}]" for k in range(len(clips)))
        fc = ";".join(parts) + f";{mix}amix=inputs={len(clips)}:normalize=0:dropout_transition=0," \
                               f"apad,atrim=0:{self.total:.3f}[out]"
        args += ["-filter_complex", fc, "-map", "[out]", "-c:a", "pcm_s16le", str(out)]
        subprocess.run(args, check=True)

    def write_docs(self, outdir: Path, narration: list) -> None:
        vo = json.loads((self.run / "vo/manifest.json").read_text())
        rows, srt, n = [], [], 1
        for t, path, _, bid in narration:
            info = vo[bid]
            d, text = info["duration"], info["text"]
            rows.append({"beat": bid, "start": f"{t:.2f}", "end": f"{t + d:.2f}", "seconds": f"{d:.2f}", "text": text})
            sentences = [x for x in re.split(r"(?<=[.!?:])\s+", text) if x]
            total = sum(len(x) for x in sentences) or 1
            c = t
            for sen in sentences:
                dd = d * len(sen) / total
                srt.append(f"{n}\n{ts(c)} --> {ts(c + dd)}\n{sen}\n")
                n, c = n + 1, c + dd
        with open(outdir / "cue_sheet.csv", "w", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["beat", "start", "end", "seconds", "text"])
            w.writeheader()
            w.writerows(rows)
        (outdir / "captions.srt").write_text("\n".join(srt))
        edl = [{"beat": p.b["id"], "layout": p.b["layout"], "out_start": round(self.starts[i], 3),
                "out_duration": round(p.duration, 3), "speedups": [round(sp, 2) for _, _, sp in p.pieces if sp > 1]}
               for i, p in enumerate(self.plans)]
        (outdir / "edl.json").write_text(json.dumps({"total": round(self.total, 3), "beats": edl}, indent=1))


def ts(x: float) -> str:
    h, rem = divmod(max(0.0, x), 3600)
    m, s = divmod(rem, 60)
    return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int((s - int(s)) * 1000):03d}"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--run", required=True)
    ap.add_argument("--preview", type=float, help="render only the first N seconds (development)")
    args = ap.parse_args()
    run = Path(args.run).resolve()
    out = run / "out"
    out.mkdir(exist_ok=True)
    c = Composer(run)
    print(f"film: {c.total:.1f}s, {len(c.plans)} beats", flush=True)
    video = out / "video_only.mp4"
    c.render_video(video, args.preview)
    narration, dialogue = c.clips()
    c.render_track(narration, out / "narration.wav")
    c.render_track(dialogue, out / "dialogue.wav")
    c.write_docs(out, narration)
    loud = "loudnorm=I=-16:TP=-1.5:LRA=11"
    for name, inputs, fc in (
            ("film.mp4", [out / "narration.wav", out / "dialogue.wav"],
             f"[1:a][2:a]amix=inputs=2:normalize=0,{loud}[a]"),
            ("film_no_narration.mp4", [out / "dialogue.wav"], f"[1:a]{loud}[a]")):
        cmd = ["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-i", str(video)]
        for i in inputs:
            cmd += ["-i", str(i)]
        cmd += ["-filter_complex", fc, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                "-ar", "48000", "-shortest", "-movflags", "+faststart", str(out / name)]
        subprocess.run(cmd, check=True)
    print(f"wrote {out / 'film.mp4'}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
