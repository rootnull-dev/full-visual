---
name: fv-motion-design
description: Use when writing or changing scene components for Full Visual Studio — projects/<id>/scenes/index.tsx or reusable components in src/components/ — including animation timing, easing, camera, transitions and 3D, so that motion is deterministic, seek-safe and pinned to narration events.
---
# fv-motion-design — deterministic, word-driven scene code

Remotion renders frames out of order and in parallel. **Every pixel must be a pure function of the frame number.**
Worked example: `projects/benchmark-noise-canceling/scenes/index.tsx` (4 scenes, every motion pinned to events).

## Where code goes
- Project scenes: `projects/<id>/scenes/index.tsx` must `export const scenes: Record<string, SceneComponent> = {…}`.
  Storyboard `component` names refer to these keys (project scenes override generic ones: `Stage`, `Solid`).
- Reusable pieces: `src/components/<category>/` (`backgrounds captions characters charts diagrams interfaces objects
  three-dimensional transitions`). Promote a project element to the library once a second project needs it.
- `fv stage <id>` regenerates `src/generated/projects.ts` (never edit by hand); `npm run -s fv -- registry` regenerates it alone.

## Reading time inside a scene
```tsx
import { useEvents, type SceneComponent } from "../../../src/storyboard/SceneContext";
import { EASE, mix, drift } from "../../../src/animation/motion";
const MyScene: SceneComponent = ({ props }) => {
  const { frame, at, p, after, word, duration, fps } = useEvents(); // frame is scene-local
  const mic = p("mic", 12);                 // 0→1 over 12 frames from event "mic" (EASE.out default)
  const flip = p("flips", 12, EASE.inOut);  // custom ease; optional 4th arg = delay frames
  const lit = after("hum");                 // boolean
  const t0 = word(17, "end");               // scene-local frame of a word edge
  …
};
```
`at(id)` throws if the event is not in `storyboard.json` — add the event there; never hard-code a frame that
should follow a word.

## Motion helpers (`src/animation/motion.ts`)
`EASE.out` (entrances, bezier 0.16,1,0.3,1) · `EASE.in` (exits) · `EASE.inOut` (camera, morphs) · `EASE.anticipate` ·
`EASE.backOut` (small badges) · `EASE.linear`; `progress(frame,start,dur,ease)`, `mix(a,b,t)`,
`envelope(frame,inStart,inDur,outStart,outDur)`, `settle(frame,fps,start)` (critically damped spring),
`pop(frame,fps,start)` (overshoot), `stagger(start,i,step)`, `rand(seed)` (seeded), `drift(frame,seed,amp,speed)`
(seek-safe wobble), `typed(text,frame,start,fps,cps)`, `typedUntil(text,frame,start,end)`, `countUp(frame,start,dur,from,to)`.
Camera keys come from the storyboard and are applied by `src/animation/Camera.tsx`; transitions by
`src/components/transitions/SceneTransition.tsx` — don't re-implement either inside a scene.

## Component kit (skim prop types in each file before use)
`backgrounds/Stage` (tint `neutral|indigo|green|warm|black`, grid, horizon, spot, dust, grain, vignette, gridShift) ·
`diagrams/Waveform` (signal `sine|hum|rough`, cycles, amplitude, phase, polarity, draw, sumWith, axis) ·
`diagrams/SignalPath` (SVG path `d`, draw, travel, packets, arrow) · `diagrams/Callout` (anchor→label leader, t) ·
`interfaces/AppWindow` (original window chrome, tabs, status, dark/light) · `interfaces/Oscilloscope` (channels, labelSize) ·
`charts/LevelMeter` · `objects/EarcupCutaway` (+`EARCUP_ANCHORS`) · `objects/JetEngine` + `SoundRings` ·
**3D kit `src/three` (default for physical subjects — see `fv-3d`)**: `Scene3D`, `orbitMove`/`poseKeys`/`flyThrough`/`fitDistance`, `material(...)`, `Lights`/`Environment`, `ContactShadows`, `Particles`, `Explode`/`CutMesh`/`useGltf`, `Callouts3D`/`projectPoint` · `three-dimensional/Headphones3D`, `Keyboard3D` · `characters/Presenter*` (driven by storyboard presenter keys) ·
`captions/CaptionTrack` (rendered by the composition; don't add captions in scenes).
**Brand logos** `brand/Logo` (`<Logo name size tint? tile? />`, `<LogoLabel name label />`): the real mark of any app,
product or company the video names, from `public/logos/` (`fv logo list`; add with `fv logo add <name>`).
Learned-technique kit (from `references/library`; usage snippets in `references/library/implemented.json`):
`animation/Camera3D` (CSS-3D camera over a flat 2D layout — UI, type, charts only; never to fake a physical object: use `src/three`) (`World3D` CSS-3D plane, `cam3Preset("dolly-in|pull-back|tilt-to-oblique|tilt-to-flat|dive|rise|orbit|truck|zoom-through", from, dur)`, `Block3D`, `Lift`) ·
`objects/ExplodedStack` (flat isometric layer diagram for abstract stacks; a real object's exploded view uses `src/three` `Explode`) ·
`particles/ParticleForm` (scatter→grid/disc/ring/line/rect-outline/points, dissolve) + `FlowAlongPath` ·
`diagrams/MagnifierLens` · `diagrams/CutawayReveal` (wipe/iris/window) · `diagrams/FieldLines` · `diagrams/ScanSweep` ·
`charts/DataViz` (`LiveReadout`, `valueAt`, `TileGrid` + `shareState`, `IsoBars` overshoot→rescale, `StampSlam`, `MicroNote`).
Preview the kit: `npm run studio` → compositions `component-gallery`, `presenter-sheet`, `technique-gallery`
(`npm run -s fv -- technique-sheet` renders all demos to `previews/techniques/contact-sheet.jpg`).
Not built yet: pointer/cursor, browser, terminal, phone/device frame, shared-element morph, heatmap terrain,
generic flow arrow (check `npm run -s fv -- ref-search <words>` for status first). Build them as reusable components when a beat needs them, and say they are new.

## Hard rules
- **No CSS animations or transitions** (`@keyframes`, `animation:`, `transition:`), no `setTimeout`/`setInterval`,
  no `Date.now()`/`performance.now()`, no `Math.random()` — use `rand(seed)`/`drift`.
- **Scene code never animates with R3F `useFrame`** (it would read a clock). 3D goes through `src/three` `Scene3D`;
  compute every transform from `t = useCurrentFrame() / fps` and pass it as props. (The kit itself uses `useFrame` only as
  the render hook — no time input.) **Physical subject → real 3D** (`fv-3d`); flat SVG is for type, data, UI and abstract
  diagrams. Each scene's `render` declaration says which and why.
- No state that accumulates across frames (`useState` counters, refs advanced per render). Derive from `frame`.
- Every narration-driven motion reads an event (`p`, `at`, `after`) that is pinned to a word in the storyboard.
- Entrances ease-out 6–12 frames; exits ease-in 4–6 frames; holds long enough to read; one focal change at a time,
  secondaries staggered 2–4 frames; camera slow and continuous, never random shake.
- Design in 1080x1920 px; keep subjects in x 80–940, y 180–1580 and below the caption band (≈ y 470+), away from the
  presenter side. Declare `protect` rects in the storyboard for subjects captions must avoid.
- Assets: original procedural 3D (`src/three`) for physical things, original SVG/React drawing for 2D. Images in `projects/<id>/assets/` (staged to
  `public/_projects/<id>/assets/`, use `staticFile`) and listed in `assets/manifest.json` with source + license.
  Nothing from `references/`.
- **Real products get their real logo.** Any app/product/company named in narration or on screen (window title bars,
  app icons, repo cards, chat apps, OS, sign-in buttons) uses `<Logo name=… />` — never an invented glyph, a generic
  icon or a hand-drawn lookalike. Dark marks (GitHub, X, OpenAI, Codex) on dark stages: `tint="white"` or `tile`.
  Unknown name → `fv logo search <q>`, then `fv logo add <name> --id set:name`. `fv logo check <id>` must show 0 missing;
  a name absent from the manifest renders a red "missing logo" box. Marks stay unaltered and only identify the product.

## Loop
```bash
npm run -s fv -- validate <id> --strict
npm run -s fv -- stills <id> --frames 20,60,128 --scale 0.5   # or no --frames: 3 per scene
npm run -s fv -- render <id> --scene <sceneId> --quality draft  # one scene (+ next transition), skips QA
npm run typecheck
```
Inspect `review/stills/sheet.jpg` and the scene MP4 before moving on (`fv-quality-control`).

## Checklist
- [ ] `grep -nE "useFrame|@keyframes|animation:|transition:|Math.random|Date.now|setTimeout" projects/<id>/scenes src/components` finds only comments (today: one comment in `Headphones3D.tsx`; `src/three` uses `useFrame` only as its render hook).
- [ ] Every `at/p/after` id exists in the scene's storyboard events.
- [ ] Scrubbing in Studio (jump backwards) gives the same frame as playing forwards.
- [ ] Stills at in/mid/out of every scene: no clipping, no empty stage, labels legible at phone size.
- [ ] `npm run typecheck` passes.

3D: physical subjects default to Three.js (`src/three`, `fv-3d`); Blender only for volumetrics/caustics/sims or `.blend`-only models (generic `BlenderShot` component). Every scene declares `render` (engine, skill, concept, assets, technique, reason); keyframes record the actual renderer in `review/renderers.json`.
