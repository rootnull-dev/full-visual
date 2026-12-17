---
name: fv-reference-analysis
description: Use when the user supplies a reference video (or asks to re-study references/reference.mp4) and wants its pacing, transitions, captions, colour, audio mix or motion language measured and written up as reusable rules — analysis only, never to copy or embed its assets.
---
# fv-reference-analysis — measure a reference, derive rules

The reference is an **analysis input only**. Its footage, audio, narration, presenter, artwork and frames are never
placed in outputs, projects, `public/` or commits. `.gitignore` already excludes `references/reference.mp4`,
`references/extracted-frames/`, `references/frame-sequences/`, `references/reference-audio*.wav`,
`references/inspection/`. Keep any new raw extracts in those ignored paths.

Existing worked analysis (read it before redoing work): `references/reference-analysis.md`, `scene-breakdown.json`,
`visual-style.json`, `caption-style.json`, `color-palette.json`, `motion-language.md`, `audio-analysis.md`,
`contact-sheet.jpg`, `DIRECTION.md`.

## 1. Automated pass (local, free)
```bash
npm run -s fv -- analyze-reference <video> [--out <dir>]
```
Writes into `<dir>` (default `references/` — **this overwrites `references/contact-sheet.jpg`,
`references/extracted-frames/` and `references/analysis/*` for the current reference**; use
`--out references/<name>` for a second reference):
- `analysis/metadata.json` (ffprobe), `extracted-frames/t%03d.jpg` (1 fps), `contact-sheet.jpg` (every 2 s, 7x5 tile)
- `analysis/scene-changes.json` (ffmpeg `select=gt(scene,0.08)` — includes large in-scene changes, not only cuts)
- `analysis/reference-transcript.json` (faster-whisper `small.en`, word timestamps, local)
- `analysis/loudness.txt` (EBU R128 summary with true peak)

Lighter alternative (metadata + 3 s contact tiles into the ignored `references/inspection/`):
`bash scripts/inspect-reference.sh [video] [outdir]`. Any video → labelled contact sheet:
`npm run -s fv -- contact-sheet <video> --every 1 --cols 8 [--out file.jpg]`.

## 2. Manual measurement (agent-driven, plain ffmpeg)
The CLI does not do these; run ffmpeg directly and write results by hand:
- Transition windows: 10 fps strips around each change, e.g.
  `ffmpeg -ss 12.0 -t 0.8 -i <video> -vf "fps=10,scale=240:-1,tile=8x1" -frames:v 1 strip.jpg`.
- Caption behaviour: 30 fps frame-by-frame over 1–2 s windows (enter frames, weight swap, selection box order).
- Colours and sizes: sample pixels from decoded frames (numpy/Pillow in `.venv`); scale 720→1080 by ×1.5.
- Audio: spectral look at gaps for SFX type and timing; speech coverage; music bed presence.

## 3. Write-up
Update or create the analysis files listed above. Every value must be tagged:
- **observed** — measured from pixels, consecutive frames, ffprobe/ebur128 output (say how),
- **estimated / inferred** — your interpretation (exact fonts, curves and tools of the original are unknown).
Then translate observations into *house rules* (`motion-language.md` → "Rules we derive") and, when they change what
we build, into code presets (`src/components/captions/presets.ts`, `src/animation/motion.ts` easings) — via
`fv-caption-design` / `fv-motion-design`.

Measured facts already established for the current reference (reuse, don't re-guess): 68.6 s, 720x1280, 30 fps;
24 visual changes at threshold 0.08 but only 3 hard cuts; mean scene ≈ 4.9 s; ≈ 199 wpm; −14.1 LUFS integrated,
+2.0 dBFS sample peak (we target −1 dBTP); no evident continuous music bed; sparse event-locked SFX.

## Rules
- Never invent timestamps or measurements. If a step was not run, say "not measured".
- No reference frame, crop, audio clip or transcript text goes into a project, `public/`, a skill, or a commit.
  Describe techniques in words and numbers instead.
- Do not trace the reference's presenter, objects or layouts; build original equivalents.
- Do not run paid "reverse any video" or style-sampling services without explicit user authorization.

## Checklist
- [ ] `analyze-reference` run with an `--out` that doesn't clobber an existing analysis you still need.
- [ ] Every number in the write-up labelled observed vs estimated, with the method.
- [ ] Transition, caption, colour, pacing and audio sections each present (or marked not measured).
- [ ] Derived house rules written; presets changed only through the owning specialist skill.
- [ ] No reference-derived media outside git-ignored paths.
