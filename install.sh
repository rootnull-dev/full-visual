#!/usr/bin/env bash
# Full Visual Studio — one-command setup (macOS / Linux).
#   bash install.sh
# Checks the tools you need, installs the Node packages and the local Python voice/alignment tools, then runs
# `npm run doctor`. Nothing is installed system-wide and no paid service is used.
set -euo pipefail
cd "$(dirname "$0")"

green() { printf '\033[32m%s\033[0m\n' "$*"; }
yellow() { printf '\033[33m%s\033[0m\n' "$*"; }
red() { printf '\033[31m%s\033[0m\n' "$*"; }

missing=0
need() {
  if command -v "$1" >/dev/null 2>&1; then green "✔ $1"; else red "✘ $1 not found — $2"; missing=1; fi
}
echo "Checking tools…"
need node "install Node 20+ (macOS: brew install node · https://nodejs.org)"
need npm "comes with Node"
need ffmpeg "macOS: brew install ffmpeg · Debian/Ubuntu: sudo apt install ffmpeg"
need ffprobe "installed together with ffmpeg"
need uv "macOS: brew install uv · others: https://docs.astral.sh/uv/"
if [ "$missing" = 1 ]; then
  red "Install the missing tools above, then run: bash install.sh"
  exit 1
fi
node_major=$(node -p 'process.versions.node.split(".")[0]')
if [ "$node_major" -lt 20 ]; then red "Node $node_major found; Node 20 or newer is required."; exit 1; fi

echo
echo "Installing Node packages…"
npm install --no-audit --no-fund

echo
echo "Installing the local voice (Kokoro) and word alignment (faster-whisper) into .venv…"
echo "This downloads PyTorch, so it can take a few minutes."
npm run -s fv -- setup-python

echo
npm run -s doctor || true

echo
green "Done. Next:"
echo "  1. Set your brand:  brands/default.json  (or: npm run workspace → Brands)"
echo "  2. Optional agent skills for Remotion code:"
echo "       DISABLE_TELEMETRY=1 npx skills add remotion-dev/skills --skill '*' -a claude-code -a codex -y --copy"
echo "  3. Open this folder in Claude Code or Codex and ask: \"make a reel about <your topic>\""
echo "  4. Watch it live:  npm run workspace  →  http://127.0.0.1:4310"
command -v yt-dlp >/dev/null 2>&1 || yellow "Optional: install yt-dlp to find viral reference videos (fv viral …)."
