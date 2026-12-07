#!/usr/bin/env python
"""Render video/SCRIPT.md from video/storyboard.yaml (+ the timecodes of a finished take, when given).

    uv run --no-project --with pyyaml python -I video/make_script.py [--run var/video/latest]

The narration and shot list live only in storyboard.yaml; this keeps the Markdown script and the film in step.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
HEAD = ROOT / "video/script_head.md"
TAIL = ROOT / "video/script_tail.md"


def tc(x: float | None) -> str:
    if x is None:
        return "—"
    m, s = divmod(int(round(x)), 60)
    return f"{m}:{s:02d}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--run", help="run dir with out/edl.json for real timecodes")
    ap.add_argument("--out", default=str(ROOT / "video/SCRIPT.md"))
    args = ap.parse_args()
    sb = yaml.safe_load((ROOT / "video/storyboard.yaml").read_text())
    edl, vo, total = {}, {}, None
    if args.run:
        rd = Path(args.run)
        if (rd / "out/edl.json").exists():
            e = json.loads((rd / "out/edl.json").read_text())
            edl = {b["beat"]: b for b in e["beats"]}
            total = e["total"]
        if (rd / "vo/manifest.json").exists():
            vo = json.loads((rd / "vo/manifest.json").read_text())

    words = sum(len((b.get("vo") or "").split()) for b in sb["beats"])
    lines = [HEAD.read_text().rstrip(), ""]
    lines += ["## Shot list", "",
              f"{len(sb['beats'])} beats, {words} narration words"
              + (f", cut length **{tc(total)}** (take `{Path(args.run).resolve().name}`)." if total else
                 " (timecodes appear after a take: `make_script.py --run var/video/latest`)."), ""]
    chapter = None
    for n, b in enumerate(sb["beats"], 1):
        if b["chapter"] != chapter:
            chapter = b["chapter"]
            lines += [f"### {chapter}", ""]
        e = edl.get(b["id"], {})
        start = e.get("out_start")
        dur = e.get("out_duration")
        layout = {"stage": "Explainer page", "tern": "Tern, full frame", "split": "Split: Amber | Tern"}[b["layout"]]
        lines.append(f"**{n}. `{b['id']}`** · {layout} · {tc(start)}"
                     + (f" ({dur:.1f} s)" if dur else "")
                     + (f" · sped-up waits ×{', ×'.join(str(s) for s in e['speedups'])}" if e.get("speedups") else ""))
        lines.append("")
        if b.get("card"):
            c = b["card"]
            lines.append(f"- **Card:** {c['index']} · {c['title']} — *{c['subtitle']}*")
        lines.append(f"- **Screen:** {b.get('screen', '')}")
        if b.get("camera"):
            lines.append(f"- **Camera:** {b['camera']}")
        if b.get("caption"):
            cap = b["caption"]
            lines.append(f"- **On-screen text:** “{cap['text']}” (at +{cap['at']} s for {cap['dur']} s)")
        if b.get("proves"):
            lines.append(f"- **Checked on the take:** {b['proves']}")
        if b.get("vo"):
            d = vo.get(b["id"], {}).get("duration")
            lines.append(f"- **Narration**{f' ({d:.1f} s)' if d else ''}:")
            lines.append("")
            lines.append("  > " + " ".join(b["vo"].split()))
        else:
            lines.append("- **Narration:** none (music/breath)")
        if b["id"] == "voice":
            lines.append(f"- **Dialogue:** the project manager says “{sb['meta']['user_line']}” "
                         "(fed to Chromium's microphone, transcribed by local faster-whisper); Tern answers out loud "
                         "(its real talkback audio is captured and mixed in).")
        lines.append("")
    lines += [TAIL.read_text().rstrip(), ""]
    Path(args.out).write_text("\n".join(lines))
    print(f"wrote {args.out}")


if __name__ == "__main__":
    main()
