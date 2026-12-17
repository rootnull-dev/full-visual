# Design rules learned from the reference library

Source: six analysed reels in `references/library/` (one tech-explainer channel, 63–118 s, 720×1280, 30 fps),
analysed 2026-12-11. Slugs used below:

| slug | topic (our title) |
|---|---|
| `ig-dfzvd7dmpgl` | shared on-package memory vs a bigger RAM number |
| `ig-dew3kunm2v5` | why a touchscreen ignores gloves |
| `ig-dez-ddqmwfe` | phone keyboard's invisible touch targets |
| `ig-dgfotrkhigx` | new clustering method vs k-means |
| `ig-dgsla9rh9y3` | planned mega chip-fab and compute demand |
| `ig-dgvwaobbxmv` | how fast bots probe a fresh cloud server |

**Observed** = measured (`raw/motion.json`, `raw/audio-stats.json`, EBU R128) or seen in frames/strips.
**Inferred** = our reading of intent or method. Every rule ends with how to do it in this engine.
Techniques by id: `references/library/TECHNIQUES.md` (`fv ref-search <words>`).

## 1. Measured house numbers (observed, all six)
| metric | range across the six | engine default |
|---|---|---|
| narration pace | 192–215 words/min | write scripts for ~200 wpm; Kokoro speed 1.1–1.15 |
| integrated loudness | −14.1 to −14.2 LUFS | `fv render` mastering targets −14 LUFS, −1 dBTP |
| hard cuts | 0–2 per video (motion score ≥ 0.3) | scene changes are moves/morphs, see §4 |
| motion peaks | 17–48 per video, i.e. a visible state change every ~2–4 s | one visual event per sentence minimum |
| caption band | first baseline at ~18–20 % of frame height, centred, 1–2 lines | `reference` preset baselineY 384/1920 (20 %) |
| music bed | 3 videos: gaps fall to digital silence (likely no bed); 3: gaps at −34 to −45 dBFS (bed unclear) | default: no bed, or a bed ≤ −30 dB under speech |

## 2. Universal rules
1. **Land every visual event on its word** — the change starts 0–0.4 s after the word that names it; counters
   start ~0.2 s *before* the spoken number and finish within ~0.2 s after. *(observed in all six; strongest in
   dfzvd7dmpgl, dgfotrkhigx, dgsla9rh9y3)* → pin events with `w12` / `w12+0.1`; counters `from: "w12-0.2"`.
2. **Change scenes inside sentence gaps, not mid-sentence.** Big moves begin 1–2 frames before the silence.
   *(observed: dew3kunm2v5 6 of 6 major changes, dez-ddqmwfe 10 gaps)* → pin scene `from` to `wN.end` of the
   sentence-final word; `fv validate --strict` warns when a scene starts inside a word.
3. **One continuous world; move, don't cut.** Transitions are camera moves, zoom-throughs, morphs, flips or
   shatters; a hard cut is reserved for a chapter change (e.g. the one polarity flip in dgvwaobbxmv).
   *(observed: 0–2 cuts per video)* → `transition: zoom-through | push-* | whip-up`, `Camera3D` moves (a shared-element morph component is **not built yet**).
4. **One hero object, many states.** Keep a recurring anchor (cross-section, port panel, facility, keyboard) and
   change its state instead of drawing a new graphic per point. *(observed: dew3kunm2v5, dgvwaobbxmv,
   dgsla9rh9y3, dez-ddqmwfe)* → one scene component with `props.state` driven by events; split scenes, same comp.
5. **Make the invisible measurable.** Put the driving number on the object (percent on a key, readout under a
   sensor) and animate the consequence after it. *(observed: dew3kunm2v5, dez-ddqmwfe)* → `LiveReadout`,
   `countUp`, labels attached with `LeaderLabel`.
6. **Make big numbers physical.** Count up while something builds, tiles, piles or multiplies; compare with tiles of
   a familiar landmark; let a bar overshoot the frame before the axis rescales. *(observed: dgsla9rh9y3,
   dgvwaobbxmv, dgfotrkhigx)* → `TileGrid`, `IsoBars` (`rescaleAt`), `StampSlam`.
7. **Fail and success in the same frame.** Show the contrasting cases side by side in one diagram rather than in
   consecutive scenes. *(observed: dew3kunm2v5)* → two instances of the same component, mirrored labels.
8. **Semantic colour is a contract.** Each recurring actor gets one colour used on the object, its glow, its label
   and its caption keyword box; never reuse a colour for a different actor. *(observed: dfzvd7dmpgl, dgfotrkhigx)*
   → storyboard `captions.keywordColors` + the same hex in scene props.
9. **Label honestly.** Tiny "illustration / values illustrative / magnified" notes on exaggerated or modelled
   visuals; a one-line source on counter-intuitive claims. *(observed: 5 of 6)* → `MicroNote` overlay.
10. **Zoom scale every 3–5 s** (system ↔ macro) to reset attention. *(observed: dew3kunm2v5 camera log,
    dfzvd7dmpgl)* → alternate `Camera3D` `dolly-in` / `pull-back` presets per sentence.
11. **The presenter reacts, never explains.** Bottom-centre/bottom-corner, below the content, away from the
    caption band; withheld during a spectacle hook; one gesture or prop per abstract idea; steps out when data
    needs room. *(observed: 5 of 6 use a presenter; dew3kunm2v5 has none)* → `presenter.keys` with poses pinned to
    keywords; `pose: "hidden"` for the hook and for wide data scenes. Use only our own characters.
12. **Bookend.** End by returning to the hook's visual with the new knowledge switched on, then the CTA.
    *(observed: dfzvd7dmpgl, dez-ddqmwfe, dgfotrkhigx)*.

## 3. Caption preset (observed; matches `references/CAPTION-STYLE.md`)
- Top band, centred, first baseline ≈ 18–20 % of height; 1–4 word phrases, 1 line typical, 2 max; page clears on
  sentence/comma boundaries. Progressive build: active word bold white, earlier words regular grey, brief blur-in.
- At most **one keyword per page** gets the selection box (thin outline, dark fill, two round handles at top-left
  and bottom-right; handles ~0.1 s after the word, box complete ~0.2 s). Box outline may take the concept colour.
- Inline icon before some nouns (inferred: emoji) — **not implemented** (needs a licensed icon/emoji set).
- On a light-background chapter the active word turns dark (tone `light`).
→ preset `reference` + `keywordColors`; `fv validate --strict` warns on more than one keyword per caption page; `CaptionTrack` moves phrases clear of protect rects and overlays.

## 4. Camera presets (observed moves → `src/animation/Camera3D.tsx`)
| preset | observed as | typical duration | use |
|---|---|---|---|
| `dolly-in` | slow push toward the subject | 0.6–1.2 s | focus on the part being named |
| `pull-back` | widen to show context | 0.3–1.1 s | "where it happens", reveal scale |
| `tilt-to-oblique` | top-down/profile → ~35–45° oblique | 0.3–0.7 s | switch from how → where; flat → terrain |
| `dive` | fast drop to a detail level ("street level") | 0.3–0.4 s | enter a metaphor or one-of-many |
| `rise` | reverse of dive | 0.5–0.8 s | return from detail |
| `orbit` | slow drift around an object | 3–8 s | idle life on a hero object |
| `zoom-through` | push until a texture fills frame, new scene behind it | 0.6–0.9 s | enter/exit a metaphor (reverse to come back) |
| `truck` | lateral slide | 0.5–0.7 s | move between neighbours |
Easing (inferred): ease-in-out for dolly/tilt, sharp ease-out for dive/zoom-through.

## 5. Composition rules (observed)
- Vertical thirds: captions top ~20 %, hero object centre, presenter bottom ~25 %. Nothing important under the
  caption band or behind the presenter (→ `protect` rects).
- Pure dark stage with emissive/rim-lit objects and coloured glow pools; one light-background chapter at most.
- Labels: small mono/grotesk spec text with leader lines; three-line label for metaphors (real name / spec / role).
- Magnifier circles and cross-sections for anything smaller than the eye can see; "magnified illustration" note.

## 6. Story patterns (observed structures)
- **Paradox hook (≤ 5 s)** → explicit question (≈ 6 s) → look inside → mechanism with one anchor → turn word
  ("but") with a visual break (shatter, polarity flip, bed dropout) → payoff number → bookend → acted-out CTA.
- **Two metaphors**: the problem in one metaphor, the solution in a second built from the same actors.
- **Open loops**: announce a "second trick" / "it gets more extreme" mid-video.
- **Authority stack**: a source document with a magnified excerpt, not a text citation.
- **CTA as UI**: tap Follow/Share or type a comment inside a phone mock that reuses the video's signature visual.

## 7. Sound (observed / inferred)
- Narration dominates (speech median −18 to −20 dBFS RMS); onsets mostly coincide with word starts, so discrete
  SFX are sparse or masked (inferred). One video drops the bed ~200 ms before the turn word (observed in
  dfzvd7dmpgl gap analysis). → keep SFX to reveals/stamps; optional `duck to silence` before the turn.
