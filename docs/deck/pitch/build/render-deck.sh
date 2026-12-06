#!/usr/bin/env bash
# pitch.pptx -> pitch.pdf (LibreOffice, headless) -> renders/slide-NN.png (pdftoppm, 1600 px wide).
# Usage: build/render-deck.sh     (from docs/deck/pitch)
set -euo pipefail
cd "$(dirname "$0")/.."

SOFFICE="${SOFFICE:-$(command -v soffice || true)}"
for cand in "$HOME/Applications/LibreOffice.app/Contents/MacOS/soffice" "/Applications/LibreOffice.app/Contents/MacOS/soffice"; do
  [ -z "$SOFFICE" ] && [ -x "$cand" ] && SOFFICE="$cand"
done
[ -n "$SOFFICE" ] || { echo "LibreOffice soffice not found (set SOFFICE=...)" >&2; exit 2; }

# Isolated LibreOffice profile so a running desktop instance cannot block or alter the export.
PROFILE="$(mktemp -d "${TMPDIR:-/tmp}/lo-profile.XXXXXX")"
OUTDIR="$(mktemp -d "${TMPDIR:-/tmp}/lo-out.XXXXXX")"
# The deck's fonts (Instrument Serif, IBM Plex Sans, IBM Plex Mono; OFL, static TTFs in assets/fonts) are
# handed to the isolated profile, so the export never substitutes them whatever is installed system-wide.
mkdir -p "$PROFILE/user/fonts"
cp assets/fonts/*.ttf "$PROFILE/user/fonts/"
"$SOFFICE" -env:UserInstallation="file://$PROFILE" --headless --convert-to pdf --outdir "$OUTDIR" pitch.pptx >/dev/null
mv "$OUTDIR/pitch.pdf" pitch.pdf

mkdir -p renders
STAGE="$(mktemp -d "${TMPDIR:-/tmp}/renders.XXXXXX")"
pdftoppm -png -scale-to-x 1600 -scale-to-y 900 pitch.pdf "$STAGE/slide"
for f in "$STAGE"/slide-*.png; do
  n="${f##*-}"; n="${n%.png}"
  mv "$f" "renders/slide-$(printf '%02d' "$((10#$n))").png"
done
echo "pitch.pdf and $(ls renders | wc -l | tr -d ' ') renders"
