#!/usr/bin/env bash
# Assemble the website (site/ + fonts + README media) into a folder.
#   bash scripts/build-site.sh <out-dir>
# Gallery videos are not in this repository's main branch: they live on the gh-pages branch under videos/
# (720x1280 H.264, a few MB each). This script never deletes <out-dir>/videos, so it is safe to run on a
# checkout of gh-pages.
set -euo pipefail
OUT="${1:?usage: build-site.sh <out-dir>}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$OUT/fonts" "$OUT/media/icons" "$OUT/posters" "$OUT/videos"
cp "$ROOT/site/index.html" "$OUT/index.html"
cp "$ROOT"/site/posters/*.jpg "$OUT/posters/"
cp "$ROOT/public/fonts/InstrumentSerif-Italic.ttf" "$ROOT/public/fonts/JetBrainsMono-Variable.ttf" "$OUT/fonts/"
cp "$ROOT/docs/media/board.png" "$ROOT/docs/media/editor.png" "$ROOT/docs/media/hero.png" "$OUT/media/"
cp "$ROOT/docs/media/icons/cube.svg" "$OUT/media/icons/"
touch "$OUT/.nojekyll"
echo "site built in $OUT ($(ls "$OUT/videos" | wc -l | tr -d ' ') videos present)"
