# How a drone is built from nothing, one fix at a time

`drone-vide` · 102 s · Building a quadcopter part by part; each part fixes the failure left by the last

_Generated from `analysis.json` by `fv ref-done`. Reference media and transcript stay in the git-ignored `raw/`._

## Measured

| words/min | words | motion peaks | hard cuts | LUFS | true peak | speech median | gap median | audio onsets |
|---|---|---|---|---|---|---|---|---|
| 210.6 | 357 | 36 | 1 | -14.2 | -0.4 | -18.6 | -30.9 | 124 |

## Structure

Hook ends at 3 s.

| start | end | role | beat |
|---|---|---|---|
| 0 | 3 | hook | naive build declared finished |
| 3 | 13 | setup | board too heavy, cut to a frame |
| 13 | 29 | mechanism | motors, then a speed controller to drive the coils |
| 29 | 51 | mechanism | spin problem, propeller directions, mirrored props |
| 51 | 72 | mechanism | steering needs a flight computer; tilt and turn logic; callback to the spin joke |
| 72 | 90 | mechanism | wind: gyroscope sensing, then GPS outdoors |
| 90 | 98 | reveal | indoors: a floor camera holds position |
| 98 | 102 | payoff | shell snaps on; object disassembles to loop |

## Scenes

| time | visual | techniques | camera | captions | sync | transition out |
|---|---|---|---|---|---|---|
| 0–15.9 | backyard picnic table, plain board with props, then cut down to an X frame | `naive-build-hook` `one-set-drifting-camera` | slow drift then orbit (strip s001) | 1–2 white outlined words low-centre | question label on the hook | ff badge jump (s002) |
| 15.9–30 | motors added; glass-cased motor macro; battery; controller board | `ff-badge-stage-jump` `dolly-in-macro` `transparent-surface-reveal` `part-name-label-pop` | push to macro and back | same | label on the part name | ff badge |
| 30–51 | take-off, spin, slow-motion arrows, mirrored props, flip, rewind | `rotation-direction-arrows` `slow-motion-badge` `ff-badge-stage-jump` | rise to top-down, lower to eye level | same | arrows draw on the spin words | rewind badge |
| 51–72.3 | controller input fails; flight computer added; tilt/turn force arrows | `failed-input-trajectory` `part-name-label-pop` `force-arrows-on-object` | low behind the transmitter, then top-down | same | X on the failure word | continuous |
| 72.3–90.6 | gust tips it; gyroscope chip macro; rate counter; GPS satellites | `transparent-surface-reveal` `pull-back-reveal` `count-up-number` `part-name-label-pop` | macro then pull back | same | counter on the number | white flash |
| 90.6–102 | living room, vision cone on a rug; back outside, shell snaps on, disassembles | `whiteout-location-change` `vision-cone-sensor` `disassemble-loop-ending` | top-down on the cone, then wide | same | final label on the last noun | loops to start |

## Techniques

### Problem → fix build chain (`problem-fix-build-chain`)

*story · engine: **missing***

The object is assembled from nothing; every new part is added because the previous build visibly fails.

**How it works.** Each beat runs naive state → 'but' + the failure shown on screen → 'so you add' the part → the part is named. 9–10 links in 100 s; each fix exposes the next problem, so there is always an open question.

**When to use.** Explaining any device made of parts (drones, keyboards, fridges, phones) to a general audience.

**Evidence.** 21.1 s (transcript.json + strip s003: battery hooked up, motor marked with a red X before the fix); 56.7 s (strip s013 tiles 9-11: red arc and X: input does nothing before the controller is added); 72.3 s (strip s017: gust tips the drone before the gyroscope beat)

**Observed**
- narration alternates contrast words and fix words throughout (transcript.json)
- every named part is followed by a new failure

**Inferred**
- scripted as a fixed template, then visuals planned per link

**Build plan.** Script rule in fv-scriptwriting: beat template naive→but→so→name, one visible failure per link; storyboard one scene per link.

### Wrong-on-purpose build hook (`naive-build-hook`)

*story · engine: **missing** (question-hook)*

Opens on a deliberately naive version of the object and calls it finished, so viewers stay to see it corrected.

**How it works.** First line states the naive build as if complete while a question-mark label pops over it; the correction starts within 3 s.

**When to use.** Hooks for build-from-nothing explainers; works when the naive version is visibly silly.

**Evidence.** 0 s (strip s000: plain board with props on a picnic table; caption builds word by word); 2.8 s (sheet-00 tile 2s-3s: question-mark title over the board)

**Observed**
- hook ends near 3 s with the first contrast word (transcript.json)


**Build plan.** Variant of question-hook: naive claim + '?' label; add to hook-styles.md as a user style once approved.

### Part-name label pop (`part-name-label-pop`)

*label-callout · engine: **partial** (projects/keyboard-build-test/scenes/index.tsx BuildShot labels (built, not rendered), stamp-slam)*

A huge heavy yellow word with a dark outline pops in the upper third on the word that names the part, then shrinks out.

**How it works.** Letters build in quickly (B, R, A… within ~0.2 s), hold ~1 s, scale down on exit; a pop SFX lands on the entrance. Also used for big numbers with a small white unit line under them.

**When to use.** Naming each component or a key number in a build/mechanism explainer.

**Evidence.** 61.1 s (strip s015 tiles 1-4: letters build in, full word, then shrinks); 75 s (sheet-03 tile 75s: yellow label over the chip); 81 s (sheet-03 tiles 81-82s: number with unit line under it, value increases); 89 s (sheet-03 tile 89s: label between the satellites)

**Observed**
- yellow fill with dark outline, centred, upper third
- letter-by-letter build on entrance

**Inferred**
- font is a heavy rounded display face (unknown)

**Build plan.** Generic PartLabel overlay: per-letter stagger entrance, backOut scale, shrink exit, optional unit line; pop SFX via fv audio plan.

### 1–2-word outlined captions (`outlined-word-captions`)

*caption · engine: **partial** (src/components/captions/presets.ts BUILD_PRESET + CaptionTrack outline (typecheck/tests pass, not yet rendered))*

Captions show one or two words at a time in white bold type with a thin dark outline, low-centre, over a busy illustrated picture.

**How it works.** No box or scrim; outline keeps contrast on any background; words replace each other at speech pace (210 wpm).

**When to use.** Fast narration over detailed pictures where a caption band would hide the action.

**Evidence.** 0 s (strip s000: single words replace each other at the same position); 31.1 s (strip s007: 1–2 words per caption)

**Observed**
- position stays fixed low-centre
- white with dark outline, no background


**Build plan.** Render a test with preset 'build', check contrast QA, then mark have.

### Fast-forward / rewind stage jump (`ff-badge-stage-jump`)

*transition · engine: **missing** (SceneTransition)*

Instead of cutting between build stages, a ⏩ badge appears and the picture jumps ahead; ⏪ rewinds a failure back to the working state.

**How it works.** Small white double-arrow badge top-centre for ~0.2–0.5 s while the camera keeps moving; the object changes state under it. Rewind uses the reversed arrows over a reversed move.

**When to use.** Skipping assembly time in a continuous single-set film without hard cuts.

**Evidence.** 15.9 s (strip s002 tiles 0-1: ⏩ badge, stage jump to motors); 24.7 s (strip s005 tiles 0-2: ⏩ then push into the motor); 50.7 s (strip s012 tiles 3-8: ⏪ rewind after the flip); 98.1 s (strip s023: ⏩ while the shell snaps on)

**Observed**
- only 1 hard cut in 102 s (motion.json)
- badges recur at every stage change

**Inferred**
- hides joins between separately generated clips

**Build plan.** Add transition type 'ff-jump' (badge overlay + speed-ramped blend) and 'rewind' to SceneTransition.

### Spin-direction arrows (`rotation-direction-arrows`)

*diagram · engine: **missing** (Callout, SignalPath)*

Curved arrows drawn around each rotor show spin direction, colour coded per direction, with one large arrow for the body's counter-spin.

**How it works.** Arrows draw on around the rotors in slow motion; blue vs orange marks clockwise vs counter-clockwise; a big red arc shows the reaction.

**When to use.** Torque, rotation and balance explanations.

**Evidence.** 32.9 s (strip s008 tiles 4-11: blue arcs draw on around all rotors); 40.3 s (strip s009: blue and orange arcs on opposite corners)

**Observed**
- arrowheads at arc ends
- colours swap per direction


**Build plan.** SVG/three arc-arrow component with draw-on progress and per-instance colour; anchors projected from 3D.

### Slow-motion badge (`slow-motion-badge`)

*pacing · engine: **missing***

A small clock icon + SLOW MOTION label top-centre while the action slows for a diagram.

**How it works.** Badge on for the diagram span; action slowed so overlays read.

**When to use.** Fast physical events that need explaining (spin, impact, bounce).

**Evidence.** 32.8 s (strip s008 tile 3: badge appears); 40.3 s (strip s009: badge gone once the diagram is done)

**Observed**
- badge top-centre, white, outlined


**Build plan.** Badge overlay + time-scale helper for scene-local frames.

### Thrust/force arrows on parts (`force-arrows-on-object`)

*diagram · engine: **missing** (Callout)*

Orange arrows sized by force sit on individual motors to show which ones push harder (forward tilt, turning).

**How it works.** Arrow length = relative thrust; changes on the word naming the manoeuvre; halos glow on the active motors.

**When to use.** Showing control logic: which parts work harder to produce a motion.

**Evidence.** 64.6 s (strip s016 tiles 0-5: long arrows on the back motors, drone tilts); 65.4 s (strip s016 tiles 6-11: top-down with arrows on a diagonal pair)



**Build plan.** Arrow glyph component attached to projected 3D anchors with animated length.

### Failed input mark (`failed-input-trajectory`)

*diagram · engine: **missing** (stamp-slam)*

A hand works the controller; rings rise from the stick and a red arc lands on the object with a red X: the input does nothing.

**How it works.** Rings pulse on the input, red path draws to the target, X stamps on arrival.

**When to use.** Showing a missing link between input and output.

**Evidence.** 55.8 s (strip s013 tiles 0-11: rings, red arc, red X)



**Build plan.** Rings + path draw + X stamp composite overlay.

### Transparent casing reveal (`transparent-surface-reveal`)

*cutaway · engine: **have** (existing technique transparent-surface-reveal)*

A part's lid or casing turns to glass to show the mechanism inside, then the camera pushes in.

**How it works.** Opacity crossfade of the lid over ~0.2 s, then macro.

**When to use.** Showing hidden internals (motor coils, chip die).

**Evidence.** 76.1 s (strip s018 tiles 4-6: chip lid fades transparent); 16.6 s (strip s002 tiles 6-8: motor shown with a glass casing)



**Build plan.** Reuse.

### Dolly into macro (`dolly-in-macro`)

*camera · engine: **have** (src/animation/Camera3D.tsx)*

Continuous push from the wide table shot to a macro of one part.

**How it works.** ~0.5 s push with ease-out landing on the part.

**When to use.** Zooming from the whole object to the part being explained.

**Evidence.** 16.4 s (strip s002 tiles 5-8: push to motor macro); 24.9 s (strip s005 tiles 3-6: push to coils)



**Build plan.** Reuse.

### Pull back to the whole (`pull-back-reveal`)

*camera · engine: **have** (existing technique pull-back-reveal)*

After a macro, the camera pulls back to the full object to show the result.

**How it works.** Continuous pull with slight orbit.

**When to use.** Returning from a detail to its effect on the whole.

**Evidence.** 78.1 s (strip s020: pull back from the chip); 79.1 s (strip s021: back to the drone on the table)



**Build plan.** Reuse.

### One set, camera never stops (`one-set-drifting-camera`)

*composition · engine: **partial** (src/animation/Camera3D.tsx presets)*

The whole film stays on one physical set (a backyard table) with a constantly moving camera; locations change only twice.

**How it works.** Orbits, rises to top-down for diagrams, lowers to eye level for flight; 1 hard cut, other changes are flashes or ff jumps.

**When to use.** Build-from-nothing films where continuity of the object is the point.

**Evidence.** 5.2 s (strip s001: orbit around the board); 31.9 s (strip s007 tiles 8-11: rise to top-down); 40.5 s (strip s009 tiles 2-3: lower to eye level)

**Observed**
- motion p50 0.0027 (motion.json) = constant gentle motion
- 1 hard cut at 98.7 s


**Build plan.** Camera3D path presets chained across scenes on one persistent set (see persistent-world-morph).

### White flash location change (`whiteout-location-change`)

*transition · engine: **missing** (SceneTransition)*

A brief warm-white flash replaces the frame to move to a new location.

**How it works.** ~2–3 frames of near-white between locations.

**When to use.** Changing location (outside → inside) without breaking the single-set feel.

**Evidence.** 90.6 s (strip s022 tiles 5-6: flash to living room); 98.6 s (strip s023 tile 5 / motion cut 98.7: flash back outside)



**Build plan.** Add 'flash' transition type (white crossfade in/out).

### Sensor vision cone (`vision-cone-sensor`)

*diagram · engine: **missing***

A translucent cone projects from a sensor to the floor; arrows show drift and the correction.

**How it works.** Cone fades in on the sensor word; red arrows for drift, green for correction.

**When to use.** Explaining what a sensor sees.

**Evidence.** 93 s (sheet-03 tiles 93-95s: cone grows onto the rug); 98.1 s (strip s023 tiles 0-4: green correction arrow)



**Build plan.** Three.js cone mesh with additive material + arrow overlays.

### Disassemble to loop (`disassemble-loop-ending`)

*story · engine: **missing** (exploded-view-stack, scatter-to-form)*

The finished object bursts into its parts, which settle into the opening shot, so the video loops.

**How it works.** Parts scatter outward and the camera returns to the first framing as the last words end.

**When to use.** Endings for build videos meant to replay.

**Evidence.** 101.2 s (strip s024 tiles 5-8: drone bursts into parts); 101.7 s (strip s024 tiles 10-11: opening table shot returns)



**Build plan.** Reverse scatter-to-form ending + match framing to scene 1.

### Count-up number (`count-up-number`)

*data-viz · engine: **have** (countUp)*

Big number counts up with a unit line.

**How it works.** Value increases across ~1.5 s.

**When to use.** One memorable rate or quantity.

**Evidence.** 81 s (sheet-03 tiles 81-82s: number increases with TIMES/SEC line)



**Build plan.** Reuse with part-name-label-pop styling.

### Voice + SFX, no music bed (`voice-sfx-no-music`)

*sound · engine: **partial** (fv audio plan / mix)*

Narration and dense sound effects only; no music under the voice.

**How it works.** Effects land on label pops and transitions; voice stays dry and forward.

**When to use.** Fast, information-dense explainers.

**Evidence.** 0 s (audio-stats.json: 124 onsets; gap median -30.9 dB vs speech -18.6 dB)

**Observed**
- 124 audio onsets in 102 s

**Inferred**
- no music bed (rea-video stem separation, 2026-12-13)

**Build plan.** Brand/project audio preference: music off, SFX density high.

## Captions


- **position:** low-centre (~2/3 height)
- **font:** rounded geometric sans, bold (unknown family)
- **highlight:** none
- **lineBreaks:** 1–2 words per caption

**Observed**
- white fill, thin dark outline, no background


## Camera

never-still camera on one set; orbits, rises to top-down for diagrams, pushes into macros

- **moves:** orbit; rise to top-down; dolly-in macro; pull-back; ff jumps



## Lighting and materials

soft warm daylight, flat cel-style shading with ink outlines and painted textures

- **palette:** estimated: honey wood; lawn green; signal yellow labels; blue/orange/red diagram arrows



## Sound

TTS-like voice at 210 wpm with dense SFX

- **musicBed:** absent (rea-video stem separation 2026-12-13; not measured by ingest)
- **sfx:** pops on labels, whooshes on jumps, dings on reveals

**Observed**
- 124 onsets
- -14.2 LUFS

**Inferred**
- TTS voice-over

## Storytelling and retention

problem→fix chain with a naive hook, a mid-video callback, and a loop ending

- **retentionDevices:** open problem at every link; failure shown as a joke; callback; loop ending



## Lessons

- Every new part must be introduced by a visible failure of the previous build.
- Name each part once, with a big label on the naming word.
- Jump between build stages with an ff badge instead of a hard cut on single-set films.
- End by returning to the opening frame so the video loops.
