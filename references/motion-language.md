# Motion language — reference analysis

Source: `references/reference.mp4`. Method: 1 fps frames (`extracted-frames/`), 2 s contact sheet,
10 fps strips around 12 transition windows, and 30 fps frame-by-frame strips for captions
(15.6–17.2 s, 4.6–6.2 s). **Observed** = seen in consecutive frames. **Inferred** = our
interpretation; exact curves and the creator's tools are unknown.

## Pacing
- Observed: ~199 words/min narration; median word 0.24 s. Scene detection (threshold 0.08) finds
  24 visual changes in 68.6 s; only 3 are hard cuts (>0.25 score at 12.4, 15.67, 50.37 s).
- Observed: 14 narrative scenes, mean 4.9 s. Within a scene, something new happens every 1.5–2.5 s
  (label, number, card, prop).

## Transition vocabulary (observed)
| Transition | Where | Duration | Notes |
|---|---|---|---|
| Card → fullscreen expansion | 12.2–12.6 s | ~0.3 s (9–10 f) | pink panel scales up into the next scene |
| Staggered stack assembly | 5.2–6.0 s | ~0.6 s | layers drop in bottom-up, ~3 f apart, small settle |
| Blur crossfade | 20.9–21.4, 41.8–42.3 s | ~0.3–0.5 s | previous scene darkens/blurs while next fades in |
| Zoom-blur push | 35.7–36.5 s | ~0.4 s | camera pushes into terminal, radial motion blur |
| Whip-up | 50.2–50.6 s | ~0.3 s | phone UI slides up from below fast, eased out |
| Slide-down + darken | 15.4–15.7 s | ~0.3 s | article slides down and fades to indigo grid |

## Object motion (observed)
- Entrances: scale 0.9→1 + opacity + small y-rise; settle without visible bounce (critically damped).
- Cards "land" with a short squash/drop shadow tightening (thump SFX at 27.6 s).
- Numbers count up while bars grow; percentages finish exactly as the word is spoken (inferred).
- Text inside UI types at speech rate; key phrases get drawn underlines after being typed.
- Presenter changes pose on cuts (no visible in-between frames at 10 fps → pose swaps, inferred rig with discrete poses + small idle sway).
- Camera: slow push-ins (~3–6 % over a scene) and drifts; parallax between foreground props and background bokeh.

## Easing (inferred from frame spacing)
- Entrances: strong ease-out (cubic-bezier ~ (0.16, 1, 0.3, 1)); 6–12 frames.
- Exits: quick ease-in, 4–6 frames, often hidden by the next scene's entrance.
- Selection/UI micro-motion: 3–5 frames linear-ish.

## Caption motion (observed frame-by-frame, see caption-style.json)
- New word: 2-frame blur→sharp entrance, starts bold white.
- Previous word: switches to regular-weight gray on the frame the next word starts.
- Line re-centres for the incoming word (no slide animation).
- Keyword selection: handles appear → top/bottom edges grow from the centre → sides + fill (≈5 f).
- Phrase exit: ~2-frame dim, then cut to the next phrase.

## Rules we derive for our house motion system
1. Every motion is caused by narration (a word/phrase trigger) or by a previous motion (follow-through).
2. Entrances ease-out, exits ease-in, both short; holds are long enough to read.
3. One focal change at a time; stagger secondary elements 2–4 frames.
4. Use transitions that carry an object across scenes (expansion, push, whip) instead of plain cuts.
5. Camera moves are slow and continuous; never wobble randomly.
