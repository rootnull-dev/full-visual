---
name: fv-reference-learning
description: Use when the user adds new reference videos to learn from (a folder or single file), gives feedback on a generated video that should become a permanent lesson, or when planning a new video and you need the relevant learned techniques — ingest once with caching, analyse one video per agent, merge into the searchable technique index, and retrieve only what the current video needs.
---
# fv-reference-learning — permanent visual knowledge

The library lives in `references/library/` (format: `references/library/SCHEMA.md`). Lessons from feedback live in
`references/knowledge/`. Both are plain files, so Claude Code and Codex share them. References are **analysis input
only**: frames, audio and transcript text stay in each entry's git-ignored `raw/`; written analyses are in our own words.

## A. Planning a video — retrieve, don't re-analyse
```bash
npm run -s fv -- ref-search exploded view chip layers     # ranked techniques, with when/how + which reference
npm run -s fv -- lesson list --project <id>               # universal house rules + this project's feedback
```
Read only the matching sections of `references/library/TECHNIQUES.md` and, if needed, the one or two
`references/library/<slug>/analysis.md` files cited. Never open `raw/` frames for a normal production.

## B. New reference videos
1. `npm run -s fv -- ref-ingest <folder|video>` — hashes each file; unchanged files are skipped (cached). Writes
   `raw/` (1 fps frames, labelled 6×4 sheets, 10 fps strips around motion peaks + busiest seconds, per-frame motion
   scores, local faster-whisper transcript, audio envelope/onsets, EBU R128). `fv ref-status` lists entries.
   These reels mostly glide rather than cut (median frame score ≈ 0.003), which is why strips follow motion peaks.
2. Analyse **one video per subagent** (parallel is fine; each writes only its own `analysis.json` + `analysis.md`
   per SCHEMA.md). Brief: read SCHEMA.md, every sheet, ≥ 12 strips on the most complex moments, transcript for sync;
   observed vs inferred; no transcript quotes > 3 words; never invent timestamps; status against the engine list.
3. Coordinator: spot-check each analysis (open 2–3 cited strips and confirm the claims), then
   `npm run -s fv -- ref-done <slug>` per video and `npm run -s fv -- ref-index` once.
4. If a technique is newly built and tested, record it in `references/library/implemented.json`
   (`{ "<technique-id>": { "status": "have", "components": ["src/..."], "tested": "how/when" } }`) and re-run
   `ref-index`. Never mark "have" without a test (render, still, or unit test).
5. Fold durable rules into `references/library/DESIGN-RULES.md` (with the references that support each rule) and,
   when they change code defaults, into presets via `fv-caption-design` / `fv-motion-design`.

## C. Feedback → lessons
When the user comments on a generated video, decide the scope before saving:
- **universal** — a taste/preference that should hold for every video ("keywords should never be boxed twice in
  one phrase"). `fv lesson add "…" --scope universal --tags captions`
- **project** — specific to that video's content or choices ("make the battery scene shorter").
  `fv lesson add "…" --scope project --project <id>`
If unsure, save as project and ask whether it should become a house rule. Lessons supersede each other only via
`fv lesson retire <n>` + a new lesson; never silently edit history.

## Rules
- Do not re-extract or re-analyse a reference whose hash is unchanged (`ref-status` shows `analyzed`).
- No reference media, crops, presenter art, audio or transcript text outside `raw/`.
- Do not trace or rebuild a reference's specific scene, character or layout; build original equivalents of the
  general technique.
- Paid "reverse any video" services need explicit user approval.
