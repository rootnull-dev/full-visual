# Changelog

Notable changes to Full Visual Studio. Dates are YYYY-MM-DD.

## Unreleased

- CI on macOS, Linux and Windows (typecheck + tests) and a Linux render smoke test (validate, stills, cover);
  weekly end-to-end voice → align → render job; site deploy. Fixes found by it: FFmpeg missing on runners,
  render threads capped at the core count, Blender clip folder with forward slashes on Windows.
- Workspace: a rebuilt editor on the Build step. Project panel, preview with frame-by-frame transport, Overview /
  Inspector / Transcript / Requests tabs, a resizable timeline with a keyframe filmstrip, a scenes list with
  thumbnails, undo/redo, keyboard shortcuts, an "ask your agent" box that queues a request, light and dark themes.
  The previous layout stays available from the dock ("classic studio layout").

## 0.1.0 — 2026-12-18

First public release.

### What is in it
- The `fv` pipeline: project scaffold, research ledger, viral reference search (`fv viral`), pronunciation check,
  local voice (Kokoro) or imported recording, word alignment (faster-whisper), storyboard validation, staging,
  stills, render, sound engine (event-driven effects, ducking, −14 LUFS master), measured QA, SRT export.
- Real 3D in code: the Three.js kit in `src/three` (PBR materials, image lighting, contact shadows, exploded views,
  cutaways, particles, projected callouts) and six benchmark scenes in `projects/visual-benchmarks`.
- Word-pinned timing for events, camera keys, presenter poses, captions and sound.
- The workspace: a local web app with approvals, live preview, a word-snapped timeline, an inspector, a request
  queue for the agent and a live production board.
- `fv cover`: a cover image from a real frame with a headline, plus a 3:4 grid-crop check.
- `fv deliver`: copies the finished files to a folder or Google Drive for desktop.
- `fv logo`: real product logos from CC0/MIT icon sets.
- Agent skills for Claude Code and Codex (`skills/`, mirrored to `.claude/skills` and `.agents/skills`).
- Voices in Spanish, Portuguese, French, Italian and Hindi: the project language follows the voice, alignment uses
  the multilingual Whisper model, captions keep accents and non-Latin letters.
- Example projects with every production file: `strix-ai-pentest`, `demo-noise-canceling`, `keyboard-matrix`,
  `visual-benchmarks`, `cassette-exploded`, `benchmark-noise-canceling`, `caption-benchmark`.
- A website with a video gallery, and contribution, conduct and security guides.

### Known limits
- Vertical 1080×1920 only.
- Japanese and Chinese captions are not supported.
- Full voiced renders only run on macOS so far (Linux renders stills in CI; Windows runs the tests).
- OpenAI and Fish Audio voice adapters are untested.
