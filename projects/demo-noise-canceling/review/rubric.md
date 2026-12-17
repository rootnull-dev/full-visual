# Review — demo-noise-canceling (Phase G)

Video: `out/demo-noise-canceling-final.mp4` · 1080x1920 · 30 fps · 1177 frames (39.233 s) · rendered 2026-12-11 in 22 s.
Rubric from `references/DIRECTION.md`. **Scores are the building agent's self-assessment from the observations
listed; they have not been validated by the user.** Measurements come from `qa-report.md`.

## Measured (automated, `fv qa`)
- 0 fail, 0 warn. Resolution, fps, codecs; duration exact (video = container = timeline 39.233 s).
- Loudness −14 LUFS integrated, true peak −1 dBTP, LRA 2.5 LU. No black frames, no holds ≥ 1.5 s, 0/78 near-empty samples.
  The only silence is the final 0.84 s tail.
- Narration placement 0 ms offset (envelope cross-correlation 0.753). Render-vs-source re-transcription: 113/113 words,
  median 0 ms, p95 20 ms.
- Caption contrast: active word ≥ 9.04:1, context words ≥ 3.41:1 (WCAG AA large text), on all 31 phrases. No edge clipping.

## Narrative clarity — 21/25
- Hook → mechanism (mic → invert → speaker) → payoff (cancel) → refinement (feedback mic) → limit (high pitch) →
  passive fix → summary that returns to the opening object. Each paragraph of `script.md` has its own scene.
- Every factual claim maps to `research.md` rows 1–8 (two cited sources); no numbers are stated.
- Weak spot: "the chip can correct itself" (feedback loop) is a plain-language simplification marked medium-high
  confidence in research.md; the scene shows a leftover wave flattening, which is illustrative, not measured.

## Visual explanation — 20/25
- Mechanisms are shown, not captioned: mic signal racing the noise ("before it reaches you"), polarity animating +1 → −1
  on "flips", peak/valley markers meeting on the axis, a feedback loop with an at-ear monitor, and a same-delay
  comparison where the long wave cancels and the short wave visibly does not (physically consistent with the sources'
  wavelength explanation).
- Compared with the reference (side-by-side frames inspected): the reference fills the frame with denser, layered
  compositions, large typographic numbers, real-looking app/browser/phone UI and textured colour-block backgrounds.
  This demo is cleaner but sparser; several scenes leave the lower-left third empty.
- The spectrum chart is labelled "illustration" on screen because its levels are not measurements.

## Motion / timing — 15/20
- All 32 scene events, 28 SFX cues and 14 presenter keys are pinned to word ids (except the opening cues at 0 s). Visible changes were spot-checked on
  ~30 stills taken near event frames and on a frame strip around the first transition; not every event was checked frame by frame.
- Transitions: zoom-through (fixed after the first version read as a plain crossfade), push-left, blur, push-up. The
  zoom-through, push-left and blur were inspected frame by frame in the 13 s benchmark, which uses the same transition code.
- Weak spots: the hook holds on a slowly rotating object for ~0.8 s after "it."; the presenter's pose changes are
  rigid blends (9-frame cross-pose interpolation, no secondary motion); waveforms move at constant speed rather than
  with emphasis.

## Design consistency — 12/15
- One palette throughout (noise = amber, anti-noise/ANC = mint, inversion = pink), reference caption preset,
  Google Sans + JetBrains Mono, consistent chips/callouts.
- Small mono labels were enlarged (21–24 px → 25–29 px) after inspection for phone legibility.
- Weak spot: the 3D headphones are procedural primitives; they read as headphones but are less refined than the 2D
  illustrations, and the summary's exploded layers are simple discs.

## Technical correctness — 15/15
- See measured section. Asset provenance in `assets/manifest.json` (Kokoro narration, project-owned procedural SFX,
  OFL fonts, code-drawn graphics). Nothing from the reference video is used.

## Total (self-assessed): 83/100

## Weakest shots to iterate next
1. Spectrum and wavelength scenes: add frame-filling context (e.g. an aircraft cabin / train cutaway behind the chart) to
   approach the reference's density.
2. Hook ending (3.8–4.6 s): add a beat (e.g. LEDs turning off, a pulse) so the shot does not idle.
3. Presenter: add secondary motion (breathing, head tilt, hand settle) to remove the rigid pose swaps.
