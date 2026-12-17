---
name: fv-creative-director
description: Use when deciding the visual concept of a Full Visual Studio video — choosing what each beat shows, the mix of visual modes (cutaway, UI, diagram, 3D, chart, presenter), style/brand, pacing and transitions — before writing storyboard.json, and when reviewing a draft for whether the visuals actually explain the idea.
---
# fv-creative-director — concept, beat plan, taste gate

Agent-driven. Inputs: `brief.md`, `research.md`, `script.md` (and, once voiced, `words.json`), the house direction in
`references/DIRECTION.md`, `references/motion-language.md`, `references/visual-style.json`, `references/color-palette.json`.
Output: a beat plan the storyboard encodes (each scene's `intent / sees / changes / why`) and review notes.

## House look (from references/DIRECTION.md — original, not copied)
- Dark editorial technical motion graphics: charcoal/near-black stage, off-white type, one restrained accent per
  scene (benchmark: mint `#56C98B` for "good/solution", amber `#F2B24C` for "noise/problem", pink `#E8779F` for the
  key transformation). Occasional light UI for contrast.
- Tactile objects, real-looking interfaces, animated diagrams, an original presenter ("Nova", `presenter` in the
  storyboard), narration-triggered action.
- Only one theme is implemented: style `reference-cinematic-technical`, brand `default` (`src/themes/tokens.ts`).
  A new brand/style needs code in `src/themes/` — label it as new work, do not pretend a preset exists.

## Beat planning
For each sentence of the script decide, in this order:
1. **Intent** — what the viewer must understand after this beat (one idea).
2. **Sees** — the concrete subject: a physical object/cutaway (real 3D, `fv-3d`), a UI, a diagram, a chart, or the
   presenter with a prop. Never a text card or stock footage alone. If the subject has physical form or space, it is shown
   in Three.js (camera, materials, light) — not drawn flat — and the scene's `render` declaration says so and why.
3. **Changes** — what visibly happens and on which spoken word (this becomes an event pinned to `wNN`).
4. **Why** — why this visual explains better than the caption alone.

Pacing targets measured from the reference (`references/motion-language.md`): scenes average ≈ 4.9 s; something new
happens every 1.5–2.5 s inside a scene; mostly transitions that carry motion (expansion, push, whip, zoom-through,
blur) rather than hard cuts.

Mode variety: across a 45–60 s video use at least four modes (e.g. 3D exploded view → UI → 3D cutaway with particles →
chart synced to the 3D model). Quality bar for 3D beats: `projects/visual-benchmarks` (six reference scenes).
Reuse components, but vary framing, scale and layout so consecutive scenes don't look alike.

## Layout constraints every concept must respect
- Canvas 1080x1920 design px. Safe working region x 80–940, y 180–1580.
- Reference captions sit in a fixed band near the top (first baseline y = 384, up to 2 lines) — compose the subject
  below ≈ y 470, or declare `captions.baselineY` / `protect` rects for the scene (see `fv-caption-design`).
- Reserve the presenter's side (`presenter.side`, default right) or hide/move it with presenter keys.
- Main labels 48–76 px; mono UI labels ≥ 24 px at 1080 width. Verify at phone size.
- One semantic focus per beat; secondary elements stagger 2–4 frames behind.

## Do / don't
- Do show mechanism causally (A lights → signal travels → B reacts). Do end on the visible consequence.
- Don't: generic floating dashboard cards, gradient soup, random decorative motion, transcript paragraphs on screen,
  logos or UI of real products you have no right to show, anything traced from `references/reference.mp4`.
- Reference frames are a quality bar, not a template. Learn pacing and grammar; draw original subjects.
- Generated images/video/music (e.g. via `FAL_KEY`) are paid and opt-in only: ask the user first and record every
  generated or licensed asset in `projects/<id>/assets/manifest.json` (source, generator/prompt, license, sha256).

## Review gates you own
1. Hook + script approved by the user (before voice).
2. Beat plan approved (before scene code).
3. Stills sheet reviewed (`npm run -s fv -- stills <id>` → `review/stills/sheet.jpg`).
4. Draft video watched with sound (`npm run -s fv -- render <id> --quality draft`).
Score drafts with the rubric in `references/DIRECTION.md` (narrative clarity 25, visual explanation 25, motion/timing 20,
design consistency 15, technical correctness 15) **only with evidence** (frame times, what you saw). Never invent
scores; when taste is the question, show the user the frames and ask.

## Checklist
- [ ] Every scene has intent / sees / changes / why, each specific to this topic.
- [ ] Every "changes" names the spoken word that triggers it.
- [ ] ≥ 4 visual modes in a long video; no two adjacent scenes share the same layout.
- [ ] Captions band and presenter side are clear of key subjects in every scene.
- [ ] All assets are original or licensed and listed in `assets/manifest.json`; nothing from the reference video.
- [ ] Weakest shot identified and iterated before the final render.
