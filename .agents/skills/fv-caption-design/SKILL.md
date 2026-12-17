---
name: fv-caption-design
description: Use when choosing or tuning on-screen captions in Full Visual Studio — caption preset, keyword selection boxes, phrase breaks, per-scene caption position/tone/hiding, protect rects, SRT export — or when changing the caption component/presets and re-validating them against the reference caption measurements.
---
# fv-caption-design — word-timed captions

Captions are rendered by `src/components/captions/CaptionTrack.tsx` from the aligned `words.json`; scene code never
draws captions. Timing comes only from real alignment. Styling lives in presets
(`src/components/captions/presets.ts`), separate from timing.

## Sources of truth
- `references/CAPTION-STYLE.md` — the mandatory reference treatment (progressive build, bold-white active word, gray
  spoken words, occasional navy selection box with two corner handles, no all-caps/outlines/karaoke yellow). Its pixel
  numbers (62–68 px Inter, baseline 320–360) were **initial targets**.
- `references/caption-style.json` — the **measured** values (observed vs estimated, with evidence) that the
  `reference` preset implements: Google Sans 70 px, 700/400 weights, line pitch 82 px, first baseline y = 384,
  max width 860 px, 2 lines max, active `#FAFDFF`, context ≈ `#77777D`, word enter ≈ 2–3 frames with blur,
  selection box handles → edges → fill ≈ 5 frames. When the two disagree, the measured file wins.

## Presets (`captions.preset` in storyboard.json)
| id | Use | Notable values |
|---|---|---|
| `reference` (default) | house style, progressive build, top band | 70 px, baseline 384, max 5 words / 34 chars per phrase, pause break 0.28 s |
| `minimal` | whole phrase visible, active word highlighted, soft scrim | 58 px, baseline 1500, scrim 0.35 |
| `editorial` | larger lower-third, documentary | 76 px, baseline 1460, max 16 chars/line |
There is no storyboard field for per-project preset overrides; a new look means a new preset in `presets.ts`
(add it to `CAPTION_PRESETS`) — label it new and run the caption benchmark below.

## Storyboard controls
```json
"captions": { "enabled": true, "preset": "reference", "keywords": [12, 16, 23, 35], "breaksBefore": [8, 14, 17] }
```
- `keywords`: word ids that get the selection box. Roughly one box every second phrase, **never more than one per
  phrase**, on the semantically key noun/verb (benchmark: "erase", "microphone", "flips", "cancel").
- `breaksBefore`: word ids that must start a new phrase. Use to fix orphans (a lone word on its own line), split at
  meaning boundaries, and keep the keyword inside a short phrase. Re-check after every re-alignment.
- Per scene: `"captions": { "hidden": true }` (full-frame moments), `"baselineY": <px>` (move the band),
  `"tone": "light"` (dark text colours for light backgrounds).
- Per scene `protect: [{x,y,w,h,label}]` (design px): CaptionTrack moves the band off any rect it would intersect.
- Overlays are protected automatically: each scene overlay's footprint (`src/components/captions/overlay-rects.ts`,
  estimated from text length, ignores camera zoom) becomes a timed protect rect, and a phrase avoids every rect whose
  frames overlap it. Add an explicit `protect` rect for scene-drawn objects the caption must not cover.
- `"keywordColors": { "12": "#7FE3FF", "35": "#FFB547" }` (in `captions`): per-keyword concept colour for the box,
  handles and text — keep one colour per concept across the video.
- `fv validate --strict` warns when a caption page holds more than one keyword.

## Commands
```bash
npm run -s fv -- validate <id> --strict        # unknown keyword/break ids are errors
npm run -s fv -- stills <id> --frames <f1,f2>  # inspect phrases at the frames they are fully built
npm run -s fv -- render <id> --quality final   # auto QA: caption contrast + edge clipping
npm run -s fv -- srt <id>                      # out/<id>.srt using the same phrase segmentation
```
Find the frame for a phrase: `round(word.start × fps)` of its last word + ~7 frames.

Caption benchmark (regression test for the component/presets — narrated, real alignment, captions on a black stage):
```bash
npm run -s fv -- render caption-benchmark --quality final
```
Its QA has one expected WARN (near-uniform frames: the stage is intentionally empty). Compare stills with reference frames
around 15.6–17.2 s side by side (keep reference frames in git-ignored paths).

## QA gates (from `scripts/lib/qa.ts`)
- `caption contrast`: warn if any phrase < 4.5:1 (sampled after the phrase is fully built).
- `caption edge clipping`: **fail** if caption-band content touches a frame edge.
- Visual review: no collision with subjects/presenter, no orphans, ≤ 2 lines, keyword box hugs the word, no layout jump
  when the active word changes weight.

## Rules
- Never generate evenly spaced or guessed word timings for a narrated render. If alignment is missing, fail or use the
  labelled `silent-fixture` mode.
- Caption text = spoken text from `script.md`; fix spelling there (and re-voice), not in `words.json`.
- Don't box every word, don't use pills, outlines, all-caps or bouncing.
- Changes to `CaptionTrack.tsx`/`presets.ts` must stay seek-safe (frame-derived only) and be re-verified on
  `caption-benchmark` plus one production project.

## Checklist
- [ ] Preset chosen deliberately; band clear of the subject in every scene (or `baselineY`/`protect`/`hidden` set).
- [ ] ≤ 1 keyword per phrase, about every second phrase, all ids valid.
- [ ] No orphan words; phrases ≤ 2 lines.
- [ ] QA: contrast ≥ 4.5:1 everywhere, 0 edge-clipping fails.
- [ ] SRT exported for delivery.
