---
name: fv-3d
description: Use for any Full Visual Studio scene with a physical subject — objects, hardware, mechanisms, environments, spatial relationships, microscopic or scientific phenomena. Three.js (src/three kit, Scene3D) is the default engine; covers renderer choice and the per-scene render declaration, cameras, PBR materials, image lighting, contact shadows, post-processing, exploded views, cutaways, particles, projected callouts, GLTF models, the asset library/router, and selective Blender shots.
---
# fv-3d — Three.js first (Blender selectively)

Anything with physical form or space is shown in **real 3D with Three.js** (`src/three`, rendered inside the Remotion
timeline by `@remotion/three`, live in the workspace preview, frame-accurate). Flat SVG/CSS is for type, data, UI and
abstract diagrams only. Blender is a selective offline renderer. Reference scenes that set the quality bar:
`projects/visual-benchmarks/scenes/*` (exploded phone, transistor section, lens reveal, network flow, wave interference,
battery cutaway + chart) — copy their structure.

## 0. Declare the renderer (every scene — `fv validate --strict` fails without it)
```json
"render": { "engine": "three|remotion-2d|blender|mixed|footage", "skill": "fv-3d", "concept": "what the picture explains",
  "assets": ["procedural: scenes/X.tsx"], "technique": "explode + push-orbit + projected callouts",
  "reason": "why this renderer, not the alternatives", "components": ["Scene3D", "Callouts3D"] }
```
`mixed` = Three.js layer + 2D overlay (callouts, HUD, chart) — the usual choice. `npm run -s fv -- asset engine --dims 3d
--subject physical --model procedural --effects exploded,dof` gives the default. Blender only for: volumetrics, caustics,
subsurface, cloth/fluid/rigid-body sims, path-traced hero stills, or a model that only exists as `.blend`.
**Proof, not trust:** `Scene3D` logs `FV_RENDERER {triangles, draw calls, meshes, points, post}` for every frame WebGL
draws; the keyframes job (`tsx scripts/workspace/keyframes.ts <id>`, also run by the workspace) writes
`review/renderers.json` and exits 1 when a scene declared `three`/`mixed` drew no 3D geometry. Never fall back silently.

## 1. The kit (`import { … } from "../../../src/three"`)
```tsx
const t = useCurrentFrame() / fps;                       // all motion = pure function of t (seek-safe)
const pose = orbitMove({ target: [0,0,0], dist: [fitDistance(r, 30, w/h, .85), …], yaw: [-60,-40], pitch: [38,30],
                         fov: 30, start: 0, dur: 6, lookOffset: [0,-.4,0] }, t);
<Scene3D camera={pose} background={{ top, bottom, glow }} env="studio" exposure={1}
         post={{ bloom: { strength: .5 }, dof: { focus }, vignette: .4, grain: .03 }}>
  <Lights rig="product" sweep={k} />   <Model … />   <ContactShadows y={floorY} />   <Particles count fn />
</Scene3D>
<Callouts3D pose={pose} width={w} height={h} items={[{ anchor: [x,y,z], label, k }]} layout="column" />
```
- **Camera** (`camera.ts`): `CamPose` persp `{pos,target,fov,roll}` or `{kind:"ortho", viewHeight}` (isometric diagrams);
  `orbitMove` (push-in + partial orbit, inOutSine, seeded drift), `poseKeys` (keyframed), `flyThrough` (spline, banks),
  `fitDistance(radius, fov, aspect, fill)` — portrait frames are limited by the *horizontal* FOV; always fit with it
  (subject fills 60–85 % of the frame). Pitch 35–55° to read a mechanism; 4–15° for hero product shots; FOV 26–34.
- **Materials** (`materials.ts`): `material("aluminium|brushedMetal|chrome|gold|copper|glossyPlastic|mattePlastic|rubber|
  silicone|glass|tintedGlass|ceramic|pcb|siliconDie|screen|floor")`, seeded `noiseTexture`, procedural `pcbTextures`,
  `hdr(color, 4–8)` for emissives that should glow. Real glass = `transmission: 1` (opaque things behind it render through).
- **Light** (`env.tsx`): `env="studio|lab|warm|room|none"` (PMREM of procedural softboxes — reflections are what make PBR
  read real); `<Lights rig="product|dark|lab|neon|warm" sweep>` key/fill/rim, soft shadow maps.
- **Shadows**: `<ContactShadows>` (drei approach, MIT) for grounding; `<shadowMaterial>` floor for cast shadows.
- **Post** (`Post.ts`): HalfFloat MSAA composer → HDR clamp (6) → [Bokeh DOF] → bloom (threshold 2.5: lit white
  surfaces reach ~2, so only real emissives glow) → vignette + seeded grain (+ optional aberration) → OutputPass.
- **Mechanisms** (`parts.tsx`): `explodeOffset`/`<Explode k spacing>` (staggered, centre-out); `<CutMesh plane capColor>`
  (clipping plane + solid cap); two planes + `clipIntersection` for quarter cutaways; `useGltf("models/x.glb")` (holds the
  frame until loaded; record the licence).
- **Particles** (`Particles.tsx`): `fn(i, rand4, out)` sets position/size/alpha/colour per frame — closed-form, no
  simulation state; `maxPx` caps near-camera points (additive blow-out). 30–50k points are fine.
- **Overlays**: `Callouts3D` (projected anchors, evenly spaced column, drawn-on elbow leaders), `projectPoint(pose, p)`
  for labels/HUD, `pixelsPerUnit`. Text never goes into WebGL. Column rows are stable (`slot`, or `y` to pin a row in
  px), the band is clamped to the Instagram safe area (`SAFE_TOP` 220 / `SAFE_BOTTOM` 330), a box that would cover its
  own anchor moves above/below it, dots draw on top. `variant="plain"` = open type on a hairline (product/editorial
  looks); `ink`/`panel` for light backgrounds. Anchor on the part itself (a point you can see on the named layer, moving
  with it — e.g. the bobbing source, not its rest position).
- **Env presets**: `studio`, `lab`, `warm`, `room`, `hero` (black room + ring light: glass/coated optics show concentric
  reflections per element). Vary the look per scene (background, accent, label variant) — a set of identical
  dark-with-lime layouts was a critic defect.
- **CAD kit** (`src/three/cad`, ported from Visualize's Engine A, MIT — `LICENSE-visualize.txt`): procedural
  engineering parts as plain Three.js builders — `cutawayCylinder` (casing with an open wedge), `bladeRing` (fans,
  compressor/turbine stages, spinner), `shaft`, `gear`, `spring`, `pipe`, `combustorRing`, `pistonPlunger`,
  `glassVessel`/`liquidVolume`, `loftedShell`/`airfoilWing`, `forgedWheel`, `fastenerRing`, `finArray`, `strut`,
  `curvedRim`/`tunedStrings`, plus flow volumes `airVolume`, `jetPlume`, `mistCone`, `gasVolume`, `flowRibbon`. Matte
  clay tokens + thin edge lines (reads on dark and light backgrounds). Mount: `const x = useCad(() => build(), [])`
  then `<primitive object={x.group ?? x} />` inside `Scene3D`. Animate with **`x.setTime(t, opts)` every frame** — never
  the original `update(dt)` (it accumulates; drifts on seek). Ready model: `buildTurbofan()` (parts + `setTime(t, sim)`;
  axis X, cutaway faces +Y+Z; stand it upright with `rotation={[0,0,-Math.PI/2]}` for 9:16 — demo `cad-cutaway` in
  `src/compositions/TechniqueGallery.tsx`). More lesson models to port: `~/Visualize/examples/*/scene.mjs` (watch,
  differential, derailleur, piano, raptor engine, escalator, lock…) — swap their `createStudioStage`/`registerPart`
  for a group + parts map, and their accumulated `elapsed += dt` / `rotation += ω·dt` for functions of `t`.
- **Iterate fast**: `npx tsx scripts/workspace/keyframes.ts <id> --scenes <scene> --probe 0,1.5,3,4.5,5.9` renders
  extra frames at scene-local seconds to `review/probe/` (cached bundle, ~10 s; no index/report writes).

## 2. Quality bar (check every keyframe; the critic uses the same list)
Frame 0 is a finished composition (exploded views start part-exploded, charts show axes) · subject fills 60–85 % · one accent colour + physical materials · no blown highlights
(look for glare balls → lower `clamp`, raise roughness, or raise the bloom threshold) · labels never cover the part they
name · nothing important in the top 220 px / bottom 330 px · nothing important cropped during camera moves · no floor
plane meeting a black sky (hard seam) — use a gradient background or a faded disc · motion: entries ≤ 0.8 s, label visible ≥ 0.8 s, 0.3–0.75 s of
stillness before a payoff, no elastic/bounce on quantities · physics/facts honest (say "schematic, not to scale" where true).
Review loop: `keyframes` → look at a/b/c → fix → final render → independent critic (fresh agent, sees only frames/MP4 +
brief + previous report; KEEP / REVISE / REJECT, ranked defects) → fix → verify (`skills/fv-quality-control`).

## 3. Get the asset — router priority (the user's rule)
```bash
npm run -s fv -- asset route "exploded walkman" --kind model --parts   # shot words are stripped from the query
npm run -s fv -- asset search <words> [--kind model|hdri]               # local library only
```
1 **local** library (`assets/library/<kind>/<id>/asset.json`, thumbnails, licences, parts, approved animations) →
2 **external licensed**: Poly Haven (CC0, API needs our User-Agent and a visible "Poly Haven" credit in the UI — done in
the workspace library tab); Sketchfab (per-model licence + account), NVIDIA SimReady (CC BY 4.0, OpenUSD, credit NVIDIA),
Iconify / SVG Repo (per-set/per-icon licence) are **manual**: browse, check the licence, then `fv asset add` →
3 **customise** a near match (materials, colour, parts, cutaway; not for ND licences) →
4 **procedural** (Three.js: `src/three` + the benchmark scenes, Keyboard3D, Headphones3D; Blender: `blender:earbud` = `tools/blender/procedural/earbud.py`, already in the library as `earbud-generic`) →
5 **AI generation** — PAID; the router only reports `needs-approval`. Never generate without the user's explicit OK and `--allow-paid`.

Downloading needs the user's OK (state source, size, licence): `fv asset fetch polyhaven <id> --kind model --res 2k`
prints the plan; add `--confirm-download` only after the OK. It writes sha256 per file and a thumbnail. Binaries
(`source/`) are git-ignored and re-fetchable; `asset.json` + `thumb.jpg` are committed. Licence policy:
`scripts/lib/assets/licenses.ts` (CC0/CC BY/MIT ok; NC = not for monetised reels; ND = cannot explode/recolour; unknown = review).
Record every asset in `projects/<id>/assets/manifest.json`. Watch for logos/trademarks on scanned products.

## Blender (selective) — BlenderShot scenes
Blender is a renderer here, not a second pipeline: a `BlenderShot` scene in `storyboard.json` describes the shot,
`fv blender` renders it headless to a transparent PNG sequence, `fv stage` wires the frames in, and Remotion keeps the
captions, callouts, SFX, brand stage and timing. Worked example: `projects/cassette-exploded/`. Cost: Eevee preview
≈ 23 s for 6.5 s; Eevee final ≈ 3.5 s/frame at 1080x1920; re-renders whenever its timing changes.

### BlenderShot job
```json
{ "id": "explode", "component": "BlenderShot",
  "props": { "tint": "black", "floorGlow": 0.45,
    "blender": { "asset": "cassette-player", "hdri": "studio-small-09", "hdriStrength": 0.55,
      "look": "realistic", "lighting": "studio-rim",
      "parts": { "split": "auto", "max": 8, "layers": 4 },
      "camera": { "move": "pull-orbit", "lens": 70, "start_deg": -62, "end_deg": -36, "elevation_deg": 12, "dolly": 0.3,
                  "frame_y": 0.42, "fill_w": 0.9, "fill_h": 0.6, "dof": true, "fstop": 5.6 },
      "particles": { "count": 30, "seed": 3, "size": 0.0025, "glow": 1.0 },
      "animation": [
        { "type": "reveal", "start": "start", "end": "reveal-end", "turn_deg": -20 },
        { "type": "explode", "start": "explode", "end": "explode-end", "spread": 1.1, "stagger": 0.35 },
        { "type": "highlight", "part": "part_02", "start": "tape", "duration": 0.8, "strength": 0.35 } ] },
    "callouts": [ { "part": "part_02", "label": "TAPE", "event": "tape", "side": "right", "dx": 60, "dy": -170 } ] },
  "events": [ { "id": "explode", "at": "w4" }, { "id": "explode-end", "at": "w7.end" }, { "id": "tape", "at": "w11" } ],
  "captions": { "baselineY": 1600 } }
```
- Animation `start`/`end` = scene event ids (word-pinned; `+0.2` offsets), seconds from scene start, `start`/`end`, or `duration`.
- Presets — **look**: realistic | clay | studio-matte. **lighting**: studio-rim (warm key, cool fill, brand-accent rim) |
  product-softbox | dramatic-top. **camera.move**: orbit | pull-orbit | push-orbit | dolly-in | crane-up | static
  (auto-fit keeps every frame, exploded parts included, inside `fill_w`/`fill_h` around `frame_y`).
  **animation**: reveal (lights ramp + turn-in) | explode / collapse (layers along the thinnest axis; `mode: radial`) |
  highlight (accent emission on one part) | turntable | cutaway (boolean cutter slides in along `axis`; `parts`; check
  stills — imported meshes may not be manifold) | particles (seeded dust).
- Parts: `split: auto` separates loose pieces and groups them into `layers` by depth + material; names are
  `part_NN_<material>`. Find which is which with `fv asset inspect <id>` and the track positions in `track.json`, then
  confirm in a still. Callout `anchor: [dx, dy]` nudges the dot (part centres are bounding-box centres).
- Hand-built models (e.g. `earbud-generic`, worked example `projects/earbuds-anc/`): name each object after the part and
  use `parts: { split: "objects", axis: "z" }`, so callouts and highlights address parts by name (`"part": "outer_mic"`).
  Leave a small gap between touching shells and avoid a vertex ring exactly on a bisect plane (both caused striped seams).
- Not built yet in Blender: volumetrics, fluid/rigid-body sims, Cycles shadow catcher (scientific visualisation is done in Three.js — see benchmarks 2 and 5).

### Render, stage, check
```bash
npm run -s fv -- blender <id> [--scene explode]          # preview: Eevee, half res, every 2nd frame (proxy) — cached
npm run -s fv -- stage <id> && npm run -s fv -- stills <id> --frames 0,60,90,120,190
npm run -s fv -- render <id> --quality draft             # show the user a preview before the final
npm run -s fv -- blender <id> --quality final [--engine cycles]   # full res, ray tracing + motion blur (run in background)
npm run -s fv -- stage <id> && npm run -s fv -- render <id> --quality final
npm run -s fv -- asset approve <asset> --project <id> --scene <scene>   # after the user approves the shot
```
Caching: output folder = `assets/renders/<scene>/<quality>-<engine>-<hash>`; the hash covers timing, presets, runner
script and model checksum, so unchanged shots never re-render and interrupted renders resume (existing frames are
skipped). `fv stage` shows an up-to-date final, else an up-to-date preview, else a stale render (labelled on screen), else a
placeholder — so stills and the workspace preview always work. Each render dir also has `scene.blend` (open it in
Blender to inspect or tweak by hand) and `scene-info.json`.
Workspace: Inspector → scene → "Blender preview" / "Blender final"; Library → "3D assets" tab.

## Blender MCP (interactive) — installed 2026-12-11
MCP for Blender (github.com/ahujasid/mcp-for-blender 2.5.2, GPL-3.0-or-later) is connected for Claude Code via the
project `.mcp.json` (telemetry off). Open Blender (its add-on server auto-starts on localhost:9876), then use the
`mcp__blender__*` tools (`get_scene_info`, `look`, `execute_blender_code`, `search_assets`/`import_asset`) to inspect or
tweak a scene — e.g. open a render folder's `scene.blend`. `generate_*` tools are paid and denied in
`.claude/settings.json`; keep the add-on's generator integrations off. Anything done interactively is not reproducible
until it is moved into the job presets / `tools/blender/fv_blender.py`. Details: `tools/blender/mcp/README.md`.

## Rules
Seek-safe: Three.js scenes are pure functions of the frame (no clocks, no `Math.random`, no `useFrame` state); Blender frames are files indexed by the scene-local frame. No paid generation, downloads or
installs without the user's OK. Never put text into the 3D render. Inspect stills of every beat (parts leaving the frame,
callouts on the right part, captions clear of the model) before the final.
