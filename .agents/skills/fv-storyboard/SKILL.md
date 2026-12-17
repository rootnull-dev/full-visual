---
name: fv-storyboard
description: Use when writing or editing projects/<id>/storyboard.json for Full Visual Studio — scene timing, word-pinned events, camera keys, transitions, presenter keys, caption keywords/breaks, protect rects — after narration is aligned (words.json exists), and whenever words.json is regenerated and word references must be re-checked.
---
# fv-storyboard — the timeline contract

`storyboard.json` is validated by `ProjectSchema` in `src/schemas/storyboard.ts` and resolved to frames by
`src/storyboard/timeline.ts` (`frame = round(seconds × fps)`, half-open intervals). Timing data lives here and in
`words.json`; renderer code only reads it. Worked example: `projects/benchmark-noise-canceling/storyboard.json`.

## Inputs
- `words.json` from `fv align` (real measured timings; ids are unique integers starting at 0).
- The beat plan from `fv-creative-director`.
- List the words with their ids (no `fv` command does this; plain node one-liner):
  ```bash
  npm run -s fv -- words <id>
  ```

## Time references (`TimeRef`)
| Form | Meaning |
|---|---|
| `2.5` or `"2.5s"` | absolute seconds |
| `"w12"` / `"w12.end"` | start / end of word id 12 |
| `"w12+0.15"`, `"w12.end+0.1"`, `"w14-0.25"` | with an offset in seconds |
| `{ "word": 12, "edge": "end", "offset": 0.1 }` | object form |
| `{ "scene": "start" \| "end", "offset": 0 }` | relative to the containing scene (events / camera only) |

**Pin every narration-driven moment to a word**, not to absolute seconds. Absolute times are for the silent fixture
or for t = 0.

## Top level
`version: 1`, `id` (= folder name), `title`, `mode: "narrated" | "silent-fixture"`, `format {width 1080, height 1920,
fps 30}`, `style`, `brand`, `meta {topic, audience, targetSeconds, language}`, `narration {audio, words, gainDb}`,
`tailSec` (hold after last word, default 0.8), `captions`, `presenter`, `scenes[]`, `sfx[]`, `music?`,
`render {crf 17, audioBitrate}`, `quality {loudnessLufs -14, truePeakDb -1, minCaptionContrast 4.5}`.
Narrated duration = max(audio duration, last word end) + `tailSec` — never set `durationSec` on narrated projects.
`silent-fixture` needs `durationSec`, has no voice, and must be labelled as a fixture wherever it is shown.

## Scenes
```json
{ "id": "mic", "from": "w14-0.25", "component": "MicCutaway", "props": {},
  "transition": { "type": "zoom-through", "frames": 10 },
  "events": [ { "id": "mic", "at": "w16", "action": "outside mic glows, callout draws" } ],
  "camera": [ { "at": { "scene": "start", "offset": 0 }, "zoom": 1.05, "x": 560, "y": 900 },
              { "at": { "scene": "end", "offset": 0 }, "zoom": 1.0, "x": 540, "y": 920 } ],
  "captions": { "hidden": false, "baselineY": 384, "tone": "dark" },
  "protect": [ { "x": 330, "y": 520, "w": 700, "h": 760, "label": "earcup" } ],
  "intent": "…", "sees": "…", "changes": "…", "why": "…",
  "render": { "engine": "mixed", "skill": "fv-3d", "concept": "…", "assets": ["procedural: scenes/X.tsx"],
              "technique": "…", "reason": "…", "components": ["Scene3D", "Callouts3D"] } }
```
- `id` matches `^[a-z0-9-]+$`, unique. `component` = a key exported by `projects/<id>/scenes/index.tsx` or a generic
  scene (`Stage`, `Solid` in `src/scenes/generic.tsx`).
- `from`: first scene omits it (must start at frame 0); every later scene needs it. A scene ends where the next
  starts; scenes must be in time order and ≥ 0.4 s. Start a scene ~0.2–0.35 s **before** its trigger word
  (`"w21-0.25"`) so the transition lands on the word.
- `transition` = overlap with the previous scene. Types: `cut`, `crossfade`, `blur`, `push-up`, `push-left`, `whip-up`,
  `zoom-through`, `iris`; `frames` 0–60. Omitted → first scene `cut/0`, others `crossfade/8`.
- `events[].id` unique per scene; scene code reads them with `useEvents().at/p/after` (see `fv-motion-design`).
  An event must fall inside `[scene start, scene end + next transition frames)`.
- `camera` keys: `at`, `zoom` (1 = design framing), `x`/`y` focus in design px, `rotate`, `ease`
  (`inOut|out|in|linear`). Keep moves slow (≈ 3–6 % zoom over a scene).
- **Every scene declares `render`** (engine `three|remotion-2d|blender|mixed|footage`, skill, concept, assets, technique,
  reason — `fv validate --strict` errors without it; physical subjects default to `three`/`mixed`, see `fv-3d`).
- **Every scene has `intent`, `sees`, `changes`, `why`** (strict validation warns if missing) and at least one
  narration-linked event.

## Presenter
`presenter { enabled, character, side: "left"|"right", keys: [ { at, pose, side?, expression?, cardText? } ] }`.
Poses: `idle wave point-up point-side open-palm shrug think hold-card hidden`. Change pose on meaningful words;
`hidden` slides the presenter out for full-frame scenes.
- `character: "nova"` — built-in vector rig; `expression` (`neutral smile surprised skeptical excited`) and `cardText` apply.
- `character: "<id>"` — sprite character from `public/characters/<id>/character.json` (e.g. `host`, the user's own
  character). Expressions and card text are baked into each pose image, so `expression`/`cardText` are ignored; pick the
  pose whose baked expression fits (see the manifest). Poses with a `gesture` side are mirrored automatically so the
  gesture faces the content; `textBaked` poses (the YES card) never mirror. The sprite sits flush with the frame bottom
  (≈ the lower 560 px on the presenter's side): keep important content above y≈1330 on that side.
- New sprite characters: put a sheet in `assets/characters/<id>/`, write `spec.json` (crop boxes per pose; see
  `assets/characters/host/spec.json`), run `.venv/bin/python tools/python/cut_sprites.py assets/characters/<id>/spec.json`,
  check the cut-outs, and record the source/licence in each project's `assets/manifest.json`.

## Captions, SFX, music
`captions { enabled, preset, keywords: [wordId…], breaksBefore: [wordId…] }` → `fv-caption-design`.
`sfx[]` and `music` → `fv-sound-design`.

## Commands
```bash
npm run -s fv -- validate <id> --strict   # schema + timeline; --strict adds creative-field/event warnings (warnings don't fail)
npm run -s fv -- stage <id>               # resolve → public/_projects/<id>/resolved.json, regenerate registry
npm run studio                            # live preview in Remotion Studio after staging
```
Validation errors include: missing audio/words, words.json aligned to a different narration (hash mismatch → re-align),
unknown word ids, events outside their scene, duplicate ids, missing `public/sfx/<sound>.wav`, `loop` without `until`.

## Rules
- List every real app/product/company the script names in the scene's `render.assets` as `logo:<name>` (e.g. `logo:github`) and make sure each is in `public/logos` (`fv logo add <name>`).
- Never hand-edit `words.json` timings or fabricate word ids; re-run `fv align`. A narrated project cannot use fixture timings.
- After re-voicing, every `wNN` may point at a different word — re-list words and re-check all refs.
- Don't encode motion curves or layout in the storyboard beyond the schema; they live in scene code. Put human notes in
  event `action` text.

## Checklist
- [ ] `validate --strict` prints no errors and no warnings.
- [ ] Every event, camera key, presenter key and SFX tied to narration uses a `wNN` ref.
- [ ] Every scene: intent / sees / changes / why + `render` declaration + ≥ 1 event; `component` exists.
- [ ] Scenes start slightly before their trigger words; transitions are chosen, not defaulted everywhere.
- [ ] `protect` rects cover subjects that captions must not cross.
