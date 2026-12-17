---
name: fv-quality-control
description: Use when reviewing or verifying a Full Visual Studio render — rendering review stills, draft and final videos, running fv qa, reading qa-report.md and contact sheets, inspecting frames and motion, and recording honest results in PROGRESS.md — before any deliverable is called done.
---
# fv-quality-control — measure, look, report honestly

QA has two halves and both are required: **automated measurements** (`scripts/lib/qa.ts`) and **human/agent
inspection** of stills and the moving video. The automated report deliberately assigns no subjective scores.

## 1. Before rendering
```bash
npm run typecheck
npm test                                   # vitest: words, timeline, caption segmentation
npm run -s fv -- validate <id> --strict    # 0 errors, 0 warnings expected for a production
```

## 2. Stills (fast layout review)
```bash
npm run -s fv -- stills <id>                              # default: per scene in (+≤12 f), mid, out (−2 f)
npm run -s fv -- stills <id> --frames 20,60,128 --scale 0.5   # specific frames (absolute) — event beats
```
Output: `projects/<id>/review/stills/f00020.png … sheet.jpg` (the folder is wiped each run). Look at **every** still,
at phone size. Event frame = `round(word.start × fps)`; add frames for each key event.
Check: clipping at frame edges, caption band collisions, presenter overlap, empty/flat stage, label size and
contrast, visual logic (does the frame show what the narration says at that moment?).

## 3. Draft → final
```bash
npm run -s fv -- render <id> --scene <sceneId> --quality draft  # iterate one scene (+ next transition); no QA
npm run -s fv -- render <id> --quality draft                    # half-scale, crf 26 → out/<id>-draft.mp4 + QA
npm run -s fv -- render <id> --quality final                    # 1080x1920 H.264/AAC → out/<id>-final.mp4 + QA
npm run -s fv -- qa <id> [--file <video>] [--no-sync]           # re-run QA (default file out/<id>-final.mp4)
```
`render` stages first (so QA uses the fresh `public/_projects/<id>/resolved.json`); run `fv stage <id>` before a
standalone `fv qa` if the storyboard changed since the last render. `--no-qa` skips QA, `--no-sync` skips the
whisper-based sync checks. Draft QA reports resolution as WARN (half scale) — expected.
Render metadata: `out/render-<quality>.json` (ffprobe, render seconds, loudnorm pass-1).

## 4. What automated QA measures → `review/qa-report.{md,json}`
| Check | Gate |
|---|---|
| resolution, frame rate, codecs (h264/yuv420p, aac) | fail if wrong |
| duration | video stream within ½ frame of timeline; container overhang ≤ 50 ms |
| black frames (≥ 0.25 s), frozen video (≥ 1.5 s), silence (≥ 0.8 s < −50 dB) | warn — check if intentional |
| loudness −14 ±1 LUFS; true peak ≤ −0.5 dBTP | warn / fail |
| audio A/B (`fv audio compare`): SFX bus offset 0 ± 2 ms, per-cue placement ≤ 40 ms, voice-to-background worst 10 % ≥ 6 dB, true peak ≤ −1 dBTP after AAC, 0 clipped | before/after any sound change (`review/audio-compare.md`) |
| narration placement (envelope cross-correlation) | ≤ 1 frame |
| narration sync render vs source (same whisper model) | median ≤ 40 ms, p95 ≤ 120 ms |
| word timing vs words.json | info only (whisper starts are biased early after pauses) |
| caption contrast (≥ 4.5:1) / caption edge clipping | warn / fail |
| empty frames (near-uniform samples every 0.5 s) | warn |
Plus `review/contact-scenes.jpg` (in/mid/out per scene, labelled) and `review/contact-sheet.jpg` (1 per second).
Ad-hoc sheet of any video: `npm run -s fv -- contact-sheet <video> --every 0.5 --cols 8 [--out file.jpg]`.

## 5. Inspection the tool can't do
- Open both contact sheets and the scene stills; describe defects with timestamps.
- Watch the moving video with sound: motion lands on the word, transitions read as intended (check a 1-frame-step
  strip for fast transitions), no popping/jitter on seek, SFX on events, voice intelligible.
- Facts on screen match `research.md`; no reference-derived assets; asset manifest complete.
- Score against the rubric in `references/DIRECTION.md` only with evidence; otherwise leave unscored and ask the user.

## 5b. Renderer proof + independent critic (every video with 3D; required for benchmarks)
- `review/renderers.json` (written by the keyframes job): every scene's declared `render.engine` vs what actually
  rendered (Three.js triangles, draw calls, meshes, points, post chain, GPU). A declared `three`/`mixed` scene with no
  geometry fails the job — fix the scene, never relabel it to pass.
- Independent critic (motion-video-kit "gauntlet" method, MIT): a **fresh** agent per round gets only the artefact (MP4 or
  frames), the brief and the previous critic report — never the builder's reasoning or list of fixes. It extracts frames
  itself (ffmpeg, 2 fps sheets + full-res detail + 10 fps bursts for motion), and returns per scene KEEP / REVISE /
  REJECT, a 1–10 score, ranked defects with timestamp + screen region, the single most valuable fix, and the top changes.
  Fix, re-render, then a verification round (FIXED / PARTLY / STILL PRESENT → SHIP or ONE MORE PASS). Stop at the bar or
  at diminishing returns (usually 3–5 rounds). Keep the rounds in `review/critic-ledger.md`.

## 6. Report
Write to `projects/<id>/review/` (findings) and append to `PROGRESS.md`: exact commands run, output path,
resolution/fps/frames/duration from the report, fail/warn counts with each WARN explained, defects found and how
they were fixed, and anything not checked. Benchmark wording to emulate: "QA 0 fail, 0 warn: placement offset 0 ms
(corr 0.759) …".

## Rules
- **Never invent results.** Quote numbers from `qa-report.md`/ffprobe; if a check didn't run (no `.venv`, `--no-sync`,
  silent fixture), say so. Do not say "QA passed" when there are unexplained warnings or nothing was looked at.
- Never claim voice sync for a silent fixture or for audio that wasn't aligned.
- Label untested integrations (paid TTS adapters, anything new) as untested in reports.
- No publishing or uploading. Final delivery waits for the user's review.

## Checklist
- [ ] typecheck, tests, `validate --strict` clean.
- [ ] Stills for every scene + every key event inspected; defects fixed and re-rendered.
- [ ] Draft watched with sound before final.
- [ ] Final QA: 0 fail; every warn explained in writing.
- [ ] Contact sheets viewed; `review/renderers.json` matches every declaration; critic round(s) logged; PROGRESS.md updated with real commands and numbers.
- [ ] Deliverables listed: `out/<id>-final.mp4`, `out/<id>.srt` (`fv srt <id>`), storyboard + scenes (editable source).
