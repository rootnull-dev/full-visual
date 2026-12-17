# Reference library — analysis format

One folder per reference video: `references/library/<slug>/`.

| path | committed | content |
|---|---|---|
| `raw/` | **no** (git-ignored) | extracts from `fv ref-ingest`: `frames/t%03d.jpg` (1 fps, 360 px), `sheet-NN.jpg` (6×4 tiles, 1 fps, absolute seconds drawn on each tile, see `sheets.json`), `strips/sNNN-<start>.jpg` (12 frames at 10 fps = 1.2 s from `<start>`), `motion.json` (per-frame scene score, peaks, cuts, per-second activity), `transcript.json` (faster-whisper word timestamps), `audio-envelope.json` (RMS dBFS / 50 ms + onsets), `audio-stats.json`, `loudness.txt` (EBU R128), `metadata.json` |
| `analysis.json` | yes | structured analysis (below) |
| `analysis.md` | yes | readable write-up of the same, in our own words |

`references/library/index.json` tracks each file by SHA-256; `fv ref-ingest` skips unchanged files.
`fv ref-done <slug>` marks an entry analysed once `analysis.json` exists.

## Rules for write-ups
- Raw media, frames, crops, audio and **transcript text never leave `raw/`**. Describe narration in paraphrase
  (topic, claim, structure); you may cite word timestamps but not quote more than 3 consecutive words.
- Every claim is **observed** (seen in frames/strips or measured from motion/audio files — say which) or
  **inferred** (how it was probably made; tools, fonts, curves of the original are unknown).
- Timestamps come from sheet labels, strip file names (start + i × 0.1 s), `motion.json` or `transcript.json`.
  Never estimate a timestamp you did not read.
- Do not describe the channel's presenter character in a way meant for copying; describe its *function*
  (where it sits, when it gestures, what it points at).

## analysis.json
```jsonc
{
  "slug": "ig-xxxx",
  "title": "our descriptive title, e.g. How a touchscreen senses a finger",
  "topic": "one line",
  "duration": 62.9,
  "measured": {               // copied from raw/ files, never estimated
    "wordsPerMinute": 0, "words": 0, "motionPeaks": 0, "hardCuts": 0,
    "integratedLufs": null, "truePeakDbfs": null, "speechMedianDb": null, "gapMedianDb": null, "audioOnsets": 0
  },
  "structure": {
    "hookEndsSec": 0,
    "beats": [ { "start": 0, "end": 3.2, "role": "hook|setup|question|mechanism|zoom-in|comparison|reveal|payoff|cta|outro", "summary": "paraphrase" } ]
  },
  "scenes": [
    {
      "start": 0, "end": 4.9,
      "visual": "what is on screen, our words",
      "techniques": ["technique-id", "..."],
      "camera": "move + speed + easing as observed",
      "captions": "position / highlight behaviour in this scene",
      "sync": "what visual event lands on which word/time",
      "transition_out": "how this scene becomes the next (type, approx frames if measured from strips)",
      "observed": ["..."], "inferred": ["..."]
    }
  ],
  "techniques": [
    {
      "id": "kebab-case id (reuse ids from the seed list below when they fit)",
      "name": "Human name",
      "category": "camera|3d-object|exploded-view|cutaway|macro-zoom|particles|diagram|data-viz|interface|hardware|character|caption|typography|label-callout|transition|lighting|material|composition|sound|story|pacing",
      "description": "what the viewer sees",
      "howItWorks": "mechanics: layers, timing, easing, depth cues",
      "whenToUse": "narrative situation it serves",
      "evidence": [ { "t": 12.3, "source": "strip s007 / sheet-00 tile 12s / motion peak", "note": "..." } ],
      "observed": ["facts"], "inferred": ["production guesses"],
      "implementation": {
        "status": "have|partial|missing|needs-tool",
        "existing": ["src/... component names that already do it"],
        "plan": "how to build it in our Remotion engine (React/SVG/three via @remotion/three), original design"
      }
    }
  ],
  "captions": { "position": "", "font": "", "highlight": "", "lineBreaks": "", "observed": [], "inferred": [] },
  "camera": { "summary": "", "moves": ["..."] },
  "lighting": { "summary": "", "palette": ["#hex sampled or 'estimated'"] },
  "sound": { "summary": "", "musicBed": "present|absent|unclear + evidence", "sfx": "", "observed": [], "inferred": [] },
  "storytelling": { "summary": "", "retentionDevices": ["..."] },
  "lessons": [ "imperative, reusable rule derived from this video" ]
}
```

## Seed technique ids
Reuse these where they fit; add new ids freely.

`dolly-in-macro`, `orbit-object`, `rack-focus-depth`, `parallax-layers`, `match-cut-zoom`, `whip-pan`,
`exploded-view-stack`, `layer-peel-cutaway`, `x-ray-cutaway`, `magnifier-lens`, `particle-dissolve`,
`particle-flow`, `scatter-to-form`, `point-cloud-3d`, `orbit-ring-labels`, `isometric-stack`,
`leader-line-labels`, `mono-spec-labels`, `ui-mockup-real`, `terminal-typing`, `count-up-number`,
`progress-meter`, `presenter-corner-react`, `presenter-point`, `keyword-box-handles`, `caption-top-band`,
`dark-studio-stage`, `rim-light-product`, `glow-emission`, `material-photoreal`, `cut-on-word`,
`sfx-on-reveal`, `question-hook`, `myth-flip`, `scale-comparison`, `before-after-toggle`, `step-sequence`.

## Existing engine (as of 2026-12-11)
- Backgrounds: `Stage` (cinematic tints, perspective grid, dust, grain, vignette; brand look: plain/grid/dots/mat).
- Camera: `src/animation/Camera.tsx` — 2D zoom/pan keyframes per scene (no 3D dolly/orbit outside three scenes).
- 3D (three via @remotion/three): `Keyboard3D`, `Headphones3D`.
- Objects / cutaways (SVG): `SwitchCutaway`, `EarcupCutaway`, `JetEngine`.
- Diagrams: `Callout`, `KeyMatrix`, `SignalPath`, `Waveform`. Charts: `LevelMeter`, `SpectrumBars`.
- Interfaces: `AppWindow`, `TextEditor`, `Oscilloscope`.
- Characters: `Presenter` (code-drawn "nova"), `SpritePresenter` (sprite sheets), `PresenterTrack`.
- Captions: `CaptionTrack` (measured layout, keyword styles box/marker/underline/color/italic, protect-rect avoidance).
- Transitions: `SceneTransition` (cut, crossfade, blur, push-up, push-left, whip-up, zoom-through, iris). Overlays: `SceneOverlays`, `BrandHandle`.
- Motion helpers: `EASE`, `progress`, `settle`, `pop`, `stagger`, `drift`, `typed`, `countUp`.
