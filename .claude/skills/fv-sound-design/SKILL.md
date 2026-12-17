---
name: fv-sound-design
description: Use when adding, planning or adjusting sound in a Full Visual Studio video — event-locked SFX, ambience, music bed, voice clarity, mixing/mastering, the searchable sound library (originals + licensed Openverse recordings), remixing the audio of an existing render without re-rendering the picture, or A/B audio QC (sync, loudness, clipping, clarity).
---
# fv-sound-design — the sound design engine

Audio is independent of the picture. `fv audio …` plans, mixes and masters sound from the storyboard + `words.json`
and can swap the audio of an existing render (`-c:v copy`, picture md5 verified) in seconds. `fv render` uses the
same engine (Remotion renders muted, then the engine mixes and remuxes); `--audio-engine remotion` is the old path.

Code: `scripts/lib/audio/` (library, licence, analyze, openverse, earshot, screen, planner, mix, compare,
project-audio, cli) and `src/schemas/audio.ts`. Tests: `tests/audio-engine.test.ts`.

## Workflow
```bash
npm run -s fv -- audio seed                         # once: index + analyse public/sfx + public/music
npm run -s fv -- audio plan <id> [--intensity balanced] [--transitions whoosh]
#   → projects/<id>/audio/plan.json + review/sound-plan.md (every cue: kept/dropped, why, sound, gain, anchor)
npm run -s fv -- audio remix <id> --from plan --tag sound-v2     # try it on the last final render, picture untouched
npm run -s fv -- audio compare <id> --a projects/<id>/out/<id>-final.mp4 --a-from storyboard \
  --b projects/<id>/out/<id>-final.sound-v2.mp4 --b-from plan --b-tag sound-v2   # → review/audio-compare.md
npm run -s fv -- audio apply <id>                   # write the plan into storyboard.json (keeps hand-placed sfx)
npm run -s fv -- audio remix <id> --from storyboard --tag final --replace        # final keeps a .prev.mp4 backup
```
`fv audio` with no subcommand prints all options. Applying edits the storyboard: on an approved project ask the user first.

## Retrieval priority (never skip a step)
1. **Approved local library** — `sound-library/index.json` (`fv audio library <words> [--category c]`). Originals
   (procedural, `tools/python/sfx_synth.py`, regenerate with `fv sfx`) and approved licensed recordings in
   `public/sfx/lib/`. The planner uses **approved** sounds only, and prefers real recordings for physical events.
2. **Licensed real recordings (Openverse)** — when `plan` lists *retrieval needs* (weak matches):
   `fv audio openverse <words> --max-sec 3` searches metadata (anonymous API, cached 14 days, throttled; no download).
   Then **ask the user** (source, size, licence) and `fv audio fetch <ov-id> --category c --allow-download`
   → transcoded 48 kHz WAV, status *candidate*, licence + credit recorded. Then `fv audio check <id>` and
   `approve`/`reject`. `check --approve-passing` approves screen-clean candidates with the note "awaiting a human
   listen" — say so to the user; a listen is still owed.
3. **Generation (earshot)** — only when nothing suitable exists. `fv audio earshot "<request>" --category c` uses a
   local earshot install if present; it is **not installed** (installing = third-party installer → user's OK first).
   Outputs are candidates like any other. Paid generators (FAL etc.) need explicit approval per call.

## Licences (`scripts/lib/audio/licence.ts`)
Allowed: `original`, `cc0`, `pdm`, `by` (credit required). Blocked: any `nc`, `nd`, `sa`, `sampling+`, unknown.
Every external sound a mix uses is written to `projects/<id>/assets/manifest.json` (`kind: "audio"`, `auto: true`)
and, when credit is required, to `out/audio/<tag>/audio-credits.txt`. Rejected or non-commercial sounds stop the mix.

## How the planner decides (`planner.ts`)
- **Cues** from the picture: every non-cut transition (`t = start + frames/2`) and every scene event, classified by
  its id/action text (mechanical, impact, reveal, data, typing, movement, glow, positive, build, ui) with a priority.
- **Density budget** per minute: minimal 12, balanced 24, rich 36 (`off` = narration only). Phases: featured
  (transitions + priority-3) → one sound per scene → a sound in the first 2 s → fill holes > 4 s → rest by priority.
  Min gap 0.25 s; a priority-3 event may layer on a transition (one gesture), nothing else stacks.
- **Anchors** (earshot launch-kit offsets): clicks/ui/typing anchor at the file's onset, whooshes/impacts/risers at
  their peak, nudged per family (click −11 ms, pop +4, key +8, land +30, whoosh +20, riser −23, bell −20 ms).
  Times are stored as word refs (`"w12+0.034"`) so re-alignment keeps sync; the mixer places them sample-accurately.
- **Variety**: penalties for the last 3 picks, reuse within 4 s and each earlier use; ±1.5 dB deterministic jitter
  (no machine-gun: ≥ 4 uses at the same gain).
- **Levels**: target sample peak relative to the narration's loudness, per family (`brand.audio.levels`, defaults
  transition +1, ui −1, impact +4, mechanical +1, data −5, typing −3, build −3), +2 dB in speech gaps.
- **Ambience**: room tone under everything (−40 LU re voice); a subject loop (engine/noise/traffic…) from the event
  that introduces it to the one that resolves it ("cancel", "silence"…), ≤ 8 s. **Music**: off by default; when on,
  −20 LU re voice, ducked −8 dB while speaking, stops down before big hits.

## Mix and master (`mix.ts`)
voice bus (clarity: HPF 80 Hz, −2 dB @ 250 Hz, +2 dB @ 3.2 kHz, 2.5:1 comp, gain-compensated) · fx bus (one-shots
always end on a fade; trims ≥ 30 ms fades) · bed bus (loops + ducked music) → premix → glue (HPF 28 Hz, 2:1 above
−14 dBFS) → gain + true-peak limiter, iterated until the **AAC-encoded** file is within ±0.3 LU of the target
(default −14 LUFS) and ≤ the true-peak target (−1 dBTP). Every bus is length-checked (±2 ms) — a bus that drifts
throws instead of shipping shifted sound. Buses are cached in `cache/audio-mix/`; outputs in `out/audio/<tag>/`
(`master.wav`, `mix.json`).

## Brand / project preferences
`brand.audio` (workspace Brands → Sound) and `storyboard.audio` (per project) — intensity, transition style, room
tone on/level, music on/style/level/duck, voice clarity, loudness target, per-family levels, Openverse on/off.
Project overrides brand, brand overrides defaults (`mergeAudioPrefs`).

## Workspace
Project → Advanced studio → Audio tab: **Auto-plan sounds from the picture** (shows every cue and retrieval needs),
**Apply** (keep hand-placed / replace all), **Remix audio only** (job: storyboard sound onto the last final render),
and the **sound library** (search, category, status, ▶ preview, licence chip with credit, source, usage count,
"+ at playhead").

## QC (`fv audio compare`, `review/audio-compare.md`)
Measured on the delivered files, stems rebuilt for each side: integrated LUFS, true peak after AAC, LRA, clipped
samples, voice-to-background per speech window (median, worst 10 %, % under 12/6 dB), SFX bus offset and per-cue
placement error in the file (template match), anchor → visual event, event coverage, SFX/min, machine-gun repeats,
longest gap, mono loss, head/tail level, loudest-moment position. Library screen (`fv audio check`): clipping,
chopped tail (> −35 dB re peak, one-shots), mono loss > 6 dB, harsh centroid > 6.5 kHz, noisy floor, head silence.

## Checklist
- [ ] Plan read: every kept cue on a visual event, holes ≤ ~5 s, transitions covered, no long tail masking a key word.
- [ ] Only approved sounds; licences recorded in the project asset manifest; credits file shipped if any `by`.
- [ ] Compare: true peak ≤ −1 dBTP, LUFS on target, 0 clipped, worst-10 % voice-to-background ≥ 6 dB, SFX offset 0 ± 2 ms.
- [ ] Draft listened to on headphones and a phone speaker; voice intelligible over everything.
- [ ] Downloads, installs and paid generation only after the user's OK.
