#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
input="${1:-$root/references/reference.mp4}"
out="${2:-$root/references/inspection}"
mkdir -p "$out"
ffprobe -v error -show_streams -show_format -of json "$input" > "$out/metadata.json"
ffmpeg -hide_banner -loglevel error -y -i "$input" -vf 'fps=1/3,scale=180:320,tile=6x4:padding=8:margin=8:color=white' -q:v 3 "$out/contact-%03d.jpg"
printf 'Inspection saved to %s\n' "$out"
