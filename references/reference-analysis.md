# Reference analysis — `references/reference.mp4`

> Analysis input only. Nothing from this file (footage, audio, character, artwork, narration) is used
> in our outputs. Our system reproduces *techniques*, with original assets.

## Method (reproducible)
| Step | Command / tool | Output |
|---|---|---|
| Metadata | `ffprobe -show_streams -show_format` | below |
| Frames @1 fps | `ffmpeg -vf fps=1` | `extracted-frames/` (69 jpgs, git-ignored) |
| Contact sheet @0.5 fps | `ffmpeg -vf fps=1/2,scale=240:-1,tile=7x5` | `contact-sheet.jpg` |
| Scene changes | `ffmpeg -vf select='gt(scene,0.08)',showinfo` | `scene-breakdown.json → sceneDetectChangesSec` |
| Transition strips @10 fps | 12 windows × 0.8 s | studied visually, summarised in `motion-language.md` |
| Caption frame-by-frame @30 fps | 15.6–17.2 s, 4.6–6.2 s | `caption-style.json` |
| Pixel colour/size measurements | numpy over decoded frames | `caption-style.json`, `color-palette.json` |
| Transcript + word timestamps | `tools/python/transcribe.py` (faster-whisper small.en) | `analysis/reference-transcript.json` (git-ignored) |
| Loudness / SFX | `ffmpeg ebur128`, numpy spectral flux | `audio-analysis.md` |

All of it can be re-run with `npm run fv -- analyze-reference references/reference.mp4`.

## Metadata (measured)
- Duration 68.635 s · 720×1280 (9:16) · 30 fps · H.264 ~952 kb/s · AAC 44.1 kHz stereo.
- Integrated loudness -14.1 LUFS; peak +2.0 dBFS (clipping overs).
- 227 narrated words ≈ 199 wpm.

## Structure (observed; boundaries approximate)
14 narrative scenes (see `scene-breakdown.json`), mean 4.9 s:
hook (physical key-press + timer) → open-source reveal (layer stack on hardware) → repo/competitor
evidence (UI + pink editorial panel) → blog evidence (light article) → architecture (isometric
stacks on indigo grid) → "decides, never chats" (single pass) → real complaint (warm desk, props) →
terminal questions → inference results (timer, bars) → confidence routing (stamp, tray) → other
uses (trays) → phone how-to (light UI) → limitation recap → CTA.

## Visual/spoken relationship (observed)
- Visual events land on the spoken noun/number: "fast" → stopwatch value; "free." → license panel;
  "blogger" → article; "rebuilt" → stacks assemble; "two charges" → phone with duplicate charges;
  "half a second" → timer; "all three" → three result rows; "person" → card into tray.
- Captions box one semantic keyword in about half the phrases (often the noun/verb that the visual illustrates).
- Scene changes are aligned to sentence starts, typically within the 0.25–0.45 s pause.

## Caption system (observed) — full spec in `caption-style.json`
Progressive word reveal at top third; active word bold white; spoken words regular gray; one keyword
per phrase optionally framed by a navy box with a thin blue stroke and two round handles (TL, BR)
that draws in over ~5 frames; 2-frame blur entrance per word; 2-frame phrase exit.

## Distinguishing observed vs. inferred
- **Observed**: all numeric values in the metadata table, colours, caption geometry and frame timing,
  scene-change times, loudness, gap levels, transcript text and timestamps (model-measured, ±~0.1 s).
- **Estimated**: font family (Google Sans-like), easing curves, layer structure, whether the presenter
  is a rig or separate illustrations, whether a quiet music bed exists.
- **Unknown**: the creator's tools and workflow. We make no claim about them.

## How this maps to our system
| Reference technique | Our implementation |
|---|---|
| Progressive caption + keyword box | `src/components/captions/CaptionTrack.tsx`, preset `reference` |
| Dark tinted stages, grids, vignette, dust | `src/components/backgrounds/*` |
| Isometric stacks / layer assembly | `src/components/diagrams/IsoStack.tsx` |
| Info cards with bars/percentages | `src/components/charts/*`, `typography/*` |
| Real UI (terminal, browser, phone, code) | `src/components/interfaces/*` |
| Presenter overlay with poses | `src/components/characters/Presenter.tsx` (original character) |
| Event-locked sparse SFX | `tools/python/sfx_synth.py` + storyboard `sfx` events |
| Word-triggered visuals | storyboard events referencing word IDs → `src/storyboard/timeline.ts` |
