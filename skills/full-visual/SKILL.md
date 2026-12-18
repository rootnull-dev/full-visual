---
name: full-visual
description: Master orchestrator for Full Visual Studio — use when making, revising or reviewing an original narration-driven vertical (1080x1920) motion-graphics reel or explainer end to end (intake questions → research → hook → script approval → voice → aligned storyboard → Remotion scenes → render → QA → Instagram caption → review), or when unsure which fv-* specialist skill applies. Instagram Reels first.
---
# Full Visual — production orchestrator

Read the project `AGENTS.md`, `BUILD.md` and `references/DIRECTION.md` first. All commands run from the repo root as
`npm run -s fv -- <command>` (`scripts/fv.ts`; `npm run -s fv` with no command prints help). Each step persists to
files in `projects/<id>/`, so work is restartable and identical from Claude Code or Codex.
Worked example of every artefact: `projects/benchmark-noise-canceling/`.

## Start of every reel — ask first (always)
Instagram Reels are the first target (1080x1920, 15–45 s). Before writing anything, ask the user these in one
message (Claude Code: one `AskUserQuestion` call with up to 4 questions; Codex: a short numbered list). Skip only what
the user already answered in this conversation:
1. **Topic** — offer three choices: **Suggest topics** (5 options, each with proof: a viral short + its views, from
   `fv-viral-research` routine A — the user picks) · **I have a topic** (or a news/article link) · **Model a video**
   (the user sends a link; same structure, different topic or angle — routine C).
2. **Audience and country** — who it is for and where (spelling, units, examples and references follow it).
3. **Goal and call to action** — what the viewer should think or do at the end (follow, comment a word, save, visit…).
4. **Length, style and voice** — 15/30/45 s; brand/drawing style (`fv list`); Kokoro voice (brand default if unsure).
5. **Hook** — read `references/knowledge/hook-styles.md` (the user's own hook styles) and offer the 2–3 that fit,
   plus "write the best one for me". When the user teaches a new hook style, add it to that file at once
   (name, pattern, an example, when it works) so every later reel can use it.
**GitHub repo given?** Use the repo-video format: read `references/knowledge/niches/github-repo.md` (playbook) and
`references/library/ig-dgiucn-mfpg/analysis.md` (the user's chosen reference) before research; gather repo facts with
`gh api repos/<owner>/<repo>` + the README; topic and audience come from the repo, so ask only the remaining intake questions.
Then create the project and **open the workspace for the user** (see "Open the workspace" below) before research.

## Pipeline
The user sees five steps in the workspace: **Idea** (brief + research + hooks) → **Script** → **Voice** → **Build**
(storyboard, scenes, stills, render) → **Final** (video, caption, hashtags).

| # | Step | Load skill | Commands / files | Gate |
|---|---|---|---|---|
| 0 | Environment | — | `npm run doctor`; `npm run -s fv -- list` (styles, caption presets, brands, sfx, transitions, poses) | core checks ✔ |
| 1 | Brief | `fv-research` (+ `fv-creative-director` for style) | intake answers → `npm run -s fv -- new <id> --title "…"` → `brief.md` (`- **Audience:** …`, `- **Call to action:** …`, `- **Format:** … 30 s`); open the workspace | intake answered |
| 2 | Research | `fv-viral-research` + `fv-research` | viral references first: `fv viral search/top/ref` → `references.md` (3–5 real viral shorts: views, link, hook ≤ 15 words, words/s, timed structure, what they share); then facts: free web search/fetch only (no paid search APIs) → `sources.json`, `research.md` | ≥ 3 real references shown to the user (or the niche library, said so); every claim sourced; nothing invented |
| 3 | Hooks | `fv-scriptwriting` + `ig-reel` | `hooks.json` (5+ hooks modelled on the references' winning hook types; score them with `hookscore.py`, see Instagram tools) | best hook selected with reason |
| 4 | Script | `fv-scriptwriting` + `ig-reel`, `ig-human` | `script.md` with `## Hook / ## Stake / ## Body / ## Payoff / ## Loop` sections; `beats.py --target <s>`; `humanize.py` + `detect.py` | **the user approves the script — the only stop** |
| 5 | Voice | `fv-voiceover` | `npm run -s fv -- pronounce <id>` → **ask the user about every flagged word**; then `npm run -s fv -- voice <id> --provider kokoro …` or `--provider import --file …` | pronunciations answered; paid only with `--allow-paid` after explicit approval |
| 6 | Align | `fv-voiceover` | `npm run -s fv -- align <id>` → `words.json` | ≤ 5 % interpolated |
| 7 | Storyboard | `fv-creative-director` → `fv-storyboard`; `fv-caption-design`; `fv-sound-design` | `storyboard.json`; sound: `npm run -s fv -- audio plan <id>` → read `review/sound-plan.md` → `fv audio apply <id>`; `npm run -s fv -- validate <id> --strict` | 0 errors/warnings; every planned sound on a visual event |
| 8 | Scenes | `fv-motion-design` + `fv-3d` (real product logos: `<Logo name/>`, `fv logo add`) (Three.js `src/three` is the default for physical subjects; every scene declares `render`) | `scenes/index.tsx`; `npm run -s fv -- stage <id>`; keyframes for the Build grid (workspace "Render changed keyframes") | typecheck; seek-safe |
| 9 | Stills | `fv-quality-control` | `npm run -s fv -- stills <id> [--frames …]` → `review/stills/sheet.jpg` | every still inspected by you, defects fixed |
| 10 | Render | `fv-quality-control`, `fv-sound-design` | `npm run -s fv -- render <id> --quality draft`, then `--quality final` (sound engine mixes + masters; sound-only changes later: `fv audio remix <id> --replace`, no re-render) | draft checked with sound |
| 11 | QA | `fv-quality-control` | auto after render; `npm run -s fv -- qa <id>` → `review/qa-report.md`, contact sheets | 0 fail; every warn explained |
| 12 | Post copy | `ig-caption`, `ig-human` | `post.md`: caption (hook line inside the first 125 characters) + one line of 3–5 hashtags; `caption.py`, `humanize.py` | shown on the Final step |
| 13 | Review + deliver | `fv-quality-control`, `fv-creative-director` | `npm run -s fv -- srt <id>`; `npm run -s fv -- cover <id> --title … --highlight …` (inspect `out/cover/`); then `fv status <id> --stage final --done` copies MP4 + cover + caption + SRT to Google Drive (`<Brand> Reels/<date> <title>/`, via Google Drive for desktop; `fv deliver <id>` by hand, `fv deliver --where` shows the folder) | **user reviews on Final; never post or schedule** |

### Approval policy: approve the script, then run to the end
After the user approves the script (workspace Script step or "approved" in chat) and has answered every pronunciation
question, run steps 5–13 **without stopping** for voice, storyboard or preview approvals. Inspect your own stills and
QA, fix what you find, and report at the end with the Final step ready. Stop early only for: a paid call, a
pronunciation question, a blocking error you cannot fix, or a change request the user queues meanwhile
(`fv requests <id>`). Script edits after approval need a new approval. Report progress with `fv status` throughout so
the workspace status line is true.

### Open the workspace when production starts
Right after `fv new` (and again whenever you resume a project):
1. Make sure the server runs: `curl -s -o /dev/null http://127.0.0.1:4310/api/meta || npm run workspace` (start it in
   the background; never start a second copy when one already answers).
2. Open `http://127.0.0.1:4310/project/<id>` for the user — Claude desktop: the built-in browser
   (`preview_start` / `navigate` with that URL); Claude Code CLI or Codex on macOS: `open <url>`; otherwise print it.
   `?step=idea|script|voice|build|final` opens a given step (e.g. `?step=script` when asking for approval).

### Instagram tools (Jake Schincariol's instagram-agent-skill, MIT)
Installed per user, not in this repo: `~/.claude/skills/ig-*` (Claude Code) or `~/.agents/skills/ig-*` (Codex);
source https://github.com/Jakeschincariol/instagram-agent-skill. All scripts run locally with `python3` and make no
network calls. If they are missing, apply the same rules by hand and say the tools were not run.
- Voice and evidence: `~/.claude/instagram/voice.md` (the user's own voice, learnt from their reels/captions — use
  it for script and caption wording), `swipe*.md` (what is working in the niche) — read when present.
- Hooks: formulas in `ig-reel/hooks.json`; rank candidates with `python3 <ig-reel>/hookscore.py hooks.txt`
  (one per line). Shape: HOOK 0–2 s, STAKE 2–7 s, BODY, PAYOFF in the last 3 s, LOOP that echoes a hook word.
- Beats: `python3 <ig-reel>/beats.py narration.txt --target 30` (word-count estimate; the real timing is the
  aligned voice).
- De-AI: `python3 <ig-human>/humanize.py script.txt --report`, then `detect.py` before/after; fix structural tells
  by hand.
- Caption: `python3 <ig-caption>/caption.py post.md --keywords "…"` — fix every failed check.

**3D scenes** (`fv-3d`): anything physical (objects, hardware, mechanisms, spaces, microscopic/scientific phenomena)
is built with the Three.js kit `src/three` (`Scene3D`, PBR, image light, contact shadows, post, explode/cutaway,
particles, projected callouts) — copy the structure of `projects/visual-benchmarks/scenes/*`. Every storyboard scene
declares `render: {engine, skill, concept, assets, technique, reason}` (`fv validate --strict` requires it); the keyframes
job records the actual renderer (`review/renderers.json`) and fails a declared 3D scene that drew no geometry. Models come
through the asset router (`fv asset route` — library → Poly Haven CC0 → customise → procedural → paid AI only with
approval); Blender (`fv blender <id>`) only for volumetrics, caustics, sims or `.blend`-only models. Downloads need the user's OK.

`fv-reference-analysis` applies whenever a reference video must be studied (`npm run -s fv -- analyze-reference <video> --out <dir>`).

## Learned techniques (reference library) — retrieve only what this video needs
At the storyboard step (7), before designing scenes:
```bash
npm run -s fv -- ref-search <words from the beat>   # ranked techniques: status, when/how, reference, `use:` snippet
npm run -s fv -- lesson list --project <id>         # universal house rules + this project's feedback lessons
```
Read only the matching parts of `references/library/TECHNIQUES.md`, `references/library/DESIGN-RULES.md` (house
numbers, camera presets, composition, story patterns) and at most one or two cited `<slug>/analysis.md`. Never open
`raw/` for a normal production. Status `have` = built and rendered in `previews/techniques/contact-sheet.jpg`;
`partial`/`missing`/`needs-tool` must be built (and said to be new) or swapped. `fv validate --strict` also warns on
scene starts inside a word and on more than one caption keyword per page. When the user gives feedback that should
outlive this video, record it: `npm run -s fv -- lesson add --scope universal|project …`. Adding new reference videos
or turning feedback into lessons: load `fv-reference-learning`.

Iteration: a script change invalidates voice → align → word refs; re-run from step 5. A storyboard/scene change only
needs stage → stills → render. `npm run -s fv -- render <id> --scene <sceneId> --quality draft` re-renders one scene
without touching others.

## Workspace (visual control panel) — keep it in the loop
The user may be watching and editing in the workspace (`npm run workspace` → http://127.0.0.1:4310). It reads and
writes the same project files, so:
- **Report progress** as you work, so the live status bar is true:
  `npm run -s fv -- status <id> --stage <idea|research|script|voice|storyboard|build|review|final> --step "Building ScanScene" [--scene scan] [--progress 3/8]`;
  finish with `--done`. `render`, `voice`, `align` and keyframes report themselves.
- **Check queued requests** at the start of a session and whenever the user says "check the workspace":
  `npm run -s fv -- requests <id>`. Do the work, then `npm run -s fv -- requests <id> --done <reqId> --note "what changed"`.
- **Respect approvals**: `npm run -s fv -- approvals <id>`. Never change a scene listed under approved/locked scenes
  (`.fv/scenes.json`) — not its storyboard entry and not its component code; ask the user to unlock it first.
  Generate voice only from an approved script. Script approval is the go-ahead for the whole run to Final (see
  "Approval policy"); the voice/storyboard/preview approvals in the workspace are optional checkpoints the user may
  set, and a scene the user approved is still locked. Edits make approvals stale automatically.
- **Make scene components editable**: wrap scene components with `withEditable({...fields}, Comp)` from
  `src/storyboard/SceneContext.tsx` and read text, colours, numbers and options from `v` instead of hard-coding them,
  so the user can change them in the Scene tab without asking you. Positioning, colour grading (`look`) and overlays
  are storyboard data and need no code.
- Re-read `storyboard.json` / `words.json` before editing them: the user may have changed them in the workspace.

## What is automated vs agent-driven
- **Programmatic** (`fv`): scaffold, TTS (local/paid adapters with cost guard + cache), import, faster-whisper alignment,
  schema/timeline validation, staging, stills + contact sheets, Remotion render (muted) + the sound engine
  (`fv audio`: event-driven SFX plan, licensed sound library with Openverse retrieval, voice clarity, ducking,
  bus mixing, AAC-checked −14 LUFS / −1 dBTP mastering, audio-only remix, A/B audio QC), measurement QA, SRT export,
  procedural SFX library, reference measurement.
- **Agent-driven** (written to files by you, no extra LLM key): brief, research and citations, hooks and scoring,
  script, beat plan, storyboard, scene code, visual inspection, review notes, and `post.md` (caption + hashtags,
  written with the Instagram tools; the workspace Final step shows it with "Copy caption"). The cover is a command:
  `npm run -s fv -- cover <id> --title "Two lines\nmax" --highlight word [--kicker "…"] [--frame N]` renders a real
  frame with a headline to `out/cover/<id>-cover.png` plus `grid-crop-check.png` (the 3:4 profile-grid crop) and saves
  the choices in `cover.json`. You choose the frame and wording; open both images and check the headline survives the crop.

## House rules (all skills)
1. **Word-pinned timing.** Narration-driven events, camera keys, presenter keys and SFX use word refs
   (`"w12"`, `"w12.end+0.1"`, `"w14-0.25"`). Timings come only from real alignment; never evenly distributed or guessed.
   Word ids are unique integers from `words.json`.
2. **Seek-safe deterministic animation.** Everything is a pure function of the frame (`useEvents`, `src/animation/motion.ts`).
   No CSS animations/transitions, no timers or wall clock, no `Math.random` (use `rand(seed)`), no R3F `useFrame` in scene code.
3. **Every scene has `intent`, `sees`, `changes`, `why`** and at least one narration-linked event. Explain the mechanism
   visually: real 3D (Three.js) for anything physical, cutaways, real-looking interfaces, diagrams, charts. No fake CSS-3D
   or flat SVG drawings of physical objects when real 3D would show more.
   No text-card or stock-footage-only videos; no generic floating dashboards or decorative motion.
4. **Sources required for factual claims** (spoken or shown). Never invent citations, numbers, quotes, timestamps,
   tool successes or test results.
5. **Reference video is for analysis only.** Nothing from `references/reference.mp4` (footage, audio, presenter,
   artwork, transcript) appears in outputs. Use original or appropriately licensed assets, recorded in
   `projects/<id>/assets/manifest.json`.
5b. **Real logos for real products.** Whenever the narration or a scene names a real app, product, company or
   service (Claude, ChatGPT, GitHub, Gmail, WhatsApp, Instagram, Windows …), show its **actual logo**, never a made-up
   glyph or a lookalike. Logos live in `public/logos/` (manifest: `public/logos/manifest.json`); draw them with
   `<Logo name="github" />` from `src/components/brand/Logo`. Missing one: `npm run -s fv -- logo search <name>` →
   `fv logo add <name> [--id set:name]` (free CC0/MIT sets via Iconify; no approval needed, it is a free icon fetch).
   Before stills run `fv logo check <id>` (0 missing). Use marks unaltered (the owner's own one-colour variant via
   `tint` is fine; no distortion, no effects on the mark), only to identify the product, never as our own brand.
6. **QA reports measurements, not invented scores.** Rubric scores (`references/DIRECTION.md`) only with evidence.
7. **Label untested integrations.** OpenAI and Fish Audio adapters are untested (no keys). ElevenLabs was tested once (2026-12-11, tap-to-pay); check the account plan allows commercial use before delivering for a monetised account. A silent fixture
   (`mode: "silent-fixture"`) is always labelled and never claims voice sync.
8. Captions follow `references/CAPTION-STYLE.md`; the implemented `reference` preset uses the measured values in
   `references/caption-style.json`, which supersede the initial estimates in CAPTION-STYLE.md.
9. **Pronunciations are the user's call.** Before every voice run, `fv pronounce <id>` lists names, brands and codes
   the voice doesn't know or would guess; ask the user about each one (offer a `--sample`), never guess, and save the
   answer (shared for all videos unless they say this video only). Common terms in the shipped starter pack
   (`references/knowledge/pronunciations-common.json`) are not asked. `fv voice` refuses until all are answered.

## Authorization rules
Ask the user and wait for a clear yes before:
- any paid call — paid TTS (`--allow-paid`), image/video/music generation (e.g. `FAL_KEY`), paid search or analysis
  services. A key being present in the environment is **not** authorization. Show the CLI's cost estimate when asking.
- sending a user's private audio or documents to a remote service;
- installing system dependencies or running third-party installers (review code and license first);
- downloading third-party assets, or altering files unrelated to the task;
- publishing, uploading or posting anything (there is no publish integration; final delivery is files for review).
Never print, log or commit API keys; they live only in the ignored `.env` (`.env.example` lists the names).
Never commit or push unless the user asks.

## Project contract (`projects/<id>/`)
`brief.md`, `sources.json`, `research.md`, `hooks.json`, `script.md`, `post.md` (caption + hashtags), `narration.txt`, `narration.wav`, `tts-timings.json`
(if provided), `words.json`, `storyboard.json`, `scenes/index.tsx`, `assets/` + `assets/manifest.json`, `review/`
(stills, contact sheets, `qa-report.md`), `out/` (`<id>-draft.mp4`, `<id>-final.mp4`, `<id>.srt`, `render-*.json`),
`manifest.json` (stage log: voice/align/render with hashes and times). Generated/ignored: `cache/`, `public/_projects/`.

## Definition of done (per production)
- Research: every factual claim in script and visuals traceable to `sources.json`; simplifications written down.
- Narration: user-approved script; real audio (local TTS, authorized provider, or user recording) aligned with
  ≤ 5 % interpolated words; duration derived from the measured audio.
- Storyboard: `validate --strict` with 0 errors and 0 warnings; all narration-driven timing word-pinned.
- Visuals: stills of every scene and key beat inspected at phone size; no unintended clipping, collisions or empty
  frames; legible captions; each scene communicates something beyond the caption.
- Render: `out/<id>-final.mp4` 1080x1920, 30 fps, H.264/AAC; QA report with 0 fail and every warn explained;
  draft and final watched with sound.
- Sound: only approved library sounds (originals or `cc0`/`pdm`/`by` recordings) with licences in the asset
  manifest; `fv audio compare` (or render QA) shows true peak ≤ −1 dBTP, 0 clipped samples, voice clear over SFX.
- Deliverables: final MP4, SRT, `post.md` (caption + hashtags, `caption.py` checks passed), editable source
  (storyboard + scenes + words), asset manifest, and a short issues list. Nothing is posted or scheduled.
- `PROGRESS.md` updated with the exact commands run, the measured results and remaining limitations. No claim of
  parity, sync or quality that a test or inspection did not show.

## Creative target
Dark editorial technical motion graphics, tactile objects, real interfaces, animated diagrams, the recurring original
presenter, restrained accents and narration-triggered action. The reference is the quality benchmark, not a template to
copy pixel for pixel. Detailed direction: `references/DIRECTION.md`, `references/motion-language.md`, and the
`fv-creative-director` skill.
