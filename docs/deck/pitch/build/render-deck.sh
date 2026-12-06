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
# The deck's fonts (Rockwell, Arial, Courier New) ship with macOS but this LibreOffice build does not see
# /System/Library/Fonts/Supplemental, so hand them to the isolated profile; otherwise it substitutes.
mkdir -p "$PROFILE/user/fonts"
for f in Rockwell.ttc "Arial.ttf" "Arial Bold.ttf" "Arial Italic.ttf" "Arial Bold Italic.ttf" "Courier New.ttf" "Courier New Bold.ttf"; do
  [ -f "/System/Library/Fonts/Supplemental/$f" ] && cp "/System/Library/Fonts/Supplemental/$f" "$PROFILE/user/fonts/"
done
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
