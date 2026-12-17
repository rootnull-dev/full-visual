# Review — keyboard-matrix

Video: `out/keyboard-matrix-final.mp4` · 1080x1920 · 30 fps · 1600 frames (53.333 s) · rendered 2026-12-11 in 27 s.
Rubric from `references/DIRECTION.md`. **Scores are the building agent's self-assessment from the observations listed;
they have not been validated by the user.** Measurements come from `qa-report.md`.

## Measured (automated, `fv qa`)
- 0 fail, 0 warn. Resolution, fps, codecs; duration exact (video = container = timeline 53.333 s, 1600 frames).
- Loudness −14 LUFS integrated, true peak −1 dBTP, LRA 2.6 LU. No black frames, no holds ≥ 1.5 s, no silence ≥ threshold,
  0/106 near-empty samples.
- Narration placement 0 ms offset (envelope cross-correlation 0.887). Render-vs-source re-transcription: 169/169 words,
  median 0 ms, p95 40 ms.
- Caption contrast: active word ≥ 8.67:1, context words ≥ 3.27:1 on all 44 phrases. No edge clipping. SRT: 44 cues.

## Narrative clarity — 21/25
- Question (which key?) → physical switch → why a grid (64 → 16 wires) → scanning → bounce/debounce → ghosting/diodes →
  key code to the computer → payoff. Each paragraph of `script.md` has its own scene.
- Every factual claim maps to `research.md` rows 1–11 (QMK docs + four Wikipedia articles). The only number (16 wires /
  64 keys) is the source's 8×8 example. No scan rates or debounce times are stated.
- Weak spots: 53 s is at the long end for the format; the bounce and ghost paragraphs are dense for first-time viewers.
  "Your computer shows the letter" compresses the host-side key mapping.

## Visual explanation — 21/25
- Mechanisms are shown: the contact leaves physically meet and the board loop lights; 64 individual wires bundle into the
  chip, then collapse into 8 rows + 8 columns while the counter drops 64 → 16; a drive bit sweeps across the columns and the
  controller log reads `rows 0010` when it reaches G's column; a raw contact trace shows 7 edges for one press next to a
  debounced trace that rises once after a "wait for steady" window, with `gggg` vs `g` in two editors; a current path
  sneaks A → B → D so row 2 reads 1 and C shows as a ghost, then diodes appear and the replayed path stops at B.
- Weak spots: the 3D keyboard reads as a keyboard but is small and fairly dark in the USB and outro scenes; the USB scene
  is the sparsest composition; matrix drawings are simplified (straight columns, small grids).

## Motion / timing — 15/20
- All 39 scene events, 43 SFX cues and 15 presenter keys are pinned to word ids (except the room tone at 0 s). Checked on
  53 contact-sheet frames (every 1 s) and 24 review stills; not every event was checked frame by frame.
- The scan sweep is driven by a frame clock but is constrained to land on G's column at "lights"; the bounce trace's
  time axis is pinned so the press edge lands on "bounce" and the trace is stable by "settle".
- Weak spots: the presenter's pose cross-fade (6 frames) shows a brief double image when a pose is mirrored; the presenter
  side switch in the ghost scene is a dip-and-rise, not a walk.

## Design consistency — 12/15
- One palette throughout (rows = blue, columns = amber, closed circuit / OK = mint, error / ghost / bounce = pink),
  reference caption preset, Google Sans + JetBrains Mono, consistent chips, windows and callouts.
- The user's character is used as the presenter in every scene, cut from their sheet; it is a different drawing style
  (illustrated) from the flat technical graphics, which reads as a host-over-diagram layout.

## Technical correctness — 15/15
- See measured section. Asset provenance in `assets/manifest.json` (Kokoro narration, project-owned procedural SFX,
  user-supplied presenter sprites, OFL fonts, code-drawn graphics). Nothing from the reference video is used.

## Total (self-assessed): 84/100

## Weakest shots to iterate next
1. USB scene: larger keyboard, a visible cable plug into a laptop/phone frame, and the report bits filling a packet.
2. Outro: brighter keyboard and stronger per-key flashes so the "too fast to notice" beat lands.
3. Presenter: avoid mirrored-pose cross-fades (or add a quick turn) and add idle hand settle.
