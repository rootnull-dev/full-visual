# Full Visual Studio — handbook

The detailed reference: install, every pipeline step by hand, the workspace, the reference library, local vs paid
providers, agent skills, styles and brands, the source layout and tests. New here? Start with
[GETTING-STARTED.md](../GETTING-STARTED.md) and the [README](../README.md).

## Install (macOS/Linux)

Requirements: Node ≥ 20 (tested 26.13), FFmpeg + ffprobe on `PATH`, Python 3.12 via [uv](https://docs.astral.sh/uv/) for the local voice/alignment tools.

```bash
npm install
```
```bash
uv venv .venv --python 3.12 && uv pip install --python .venv/bin/python -r tools/python/requirements.txt
```
```bash
npm run doctor
```
`doctor` reports what is available. The first Kokoro/faster-whisper run downloads model weights (Apache-2.0 / MIT) to the Hugging Face cache.

## Make a video

```bash
npm run -s fv -- new my-video --title "My topic"
```
Then, in order (each step writes files under `projects/my-video/`; the agent skills describe what goes in each):

1. `brief.md`, `sources.json`, `research.md` — every factual claim cited (skill `fv-research`).
2. `hooks.json`, `script.md` — scored hooks, narration text (skill `fv-scriptwriting`).
3. Pronunciation check, voice + alignment. `fv pronounce` lists names, brands and codes the voice doesn't know or
   would guess; answer each one (respelling with the stressed part in capitals, e.g. `Qwiklo=KWIK-low`, or `--ok` if
   the voice already says it right). `fv voice` refuses until every flagged word is answered. Answers are saved for
   all videos in `references/knowledge/pronunciations.json` (`--this-video` keeps one in the project only).
   ```bash
   npm run -s fv -- pronounce my-video
   ```
   ```bash
   npm run -s fv -- pronounce my-video --sample Qwiklo --say "KWIK-low" --play
   ```
   ```bash
   npm run -s fv -- pronounce my-video --set "Qwiklo=KWIK-low"
   ```
   ```bash
   npm run -s fv -- voice my-video --provider kokoro --voice af_heart --speed 1.1
   ```
   ```bash
   npm run -s fv -- align my-video
   ```
   or import your own recording: `npm run -s fv -- voice my-video --provider import --file take.wav`, then `align`.
4. `storyboard.json` (scenes, word-pinned events like `"w12"` / `"w12.end+0.1"`, camera, transitions, presenter, captions, SFX)
   and `scenes/index.tsx` (scene components). Use `npm run -s fv -- words my-video` to see word ids and
   `npm run -s fv -- list` for styles, caption presets, brands, sounds, transitions and poses.
   ```bash
   npm run -s fv -- validate my-video --strict
   ```
5. Preview and inspect:
   ```bash
   npm run -s fv -- stage my-video && npm run studio
   ```
   ```bash
   npm run -s fv -- stills my-video --frames 30,120,240
   ```
6. Render (QA runs automatically) and export captions:
   ```bash
   npm run -s fv -- render my-video --quality final
   ```
   ```bash
   npm run -s fv -- srt my-video
   ```

`--quality draft` renders at half resolution; `--scene <id>` renders one scene; `fv qa <id>` re-runs QA on an existing render.

## Workspace (visual production UI)

```bash
npm run workspace
```
Then open http://127.0.0.1:4310 (local only; refuses cross-origin requests). It is a control panel over the same
project files the CLI and the agent use — every change is written to `projects/<id>/` and re-staged, so the final
render uses it.

- **Pipeline stepper** Idea → Research → Script → Voice → Storyboard → Build → Review → Final, derived from the files.
- **Editor** (the Build step): one full-window layout — a Project panel (checks, approvals, assets, keyframes,
  export), the preview with frame-by-frame transport, tabs for Overview / Inspector / Transcript / Requests, a
  resizable timeline with a keyframe filmstrip, a Scenes list with thumbnails, and a bottom dock with tool shortcuts
  and an "ask your agent" box that queues a request (it never calls a model). Undo/redo (⌘Z / ⇧⌘Z), Space to play,
  ←/→ one frame (Shift = 1 s), ↑/↓ previous/next scene, G guides, M mute. Light and dark themes; the dock's history
  button switches back to the classic studio layout.
- **Live status**: what the agent or a job is doing (`fv status`), scene, progress; job queue with cancel.
- **Storyboard**: three keyframes per scene (beginning/middle/end) rendered by the real renderer; only scenes whose
  content changed are re-rendered (hash cache). Click a keyframe to jump the preview there.
- **Live preview**: the real `Production` composition in `@remotion/player`, resolved in the browser — no MP4 render.
- **Inspector**: creative direction (intent, sees, changes, why, narration, beats, camera, assets, transition); scene
  editor (component, timing, transition, fields a scene exposes via `withEditable`); look (offset, scale, rotate, colour);
  overlays (text, chip, image, box — drag to position on the preview; image upload is recorded in the asset manifest);
  motion (event timing, camera keys, presenter poses); captions (preset, phrase spacing, forced breaks, keyword
  highlights, placement, overlap checks, word timing); audio (SFX, narration gain, music bed and ducking).
- **Timeline**: scenes, animations, captions, narration (waveform + words), music and SFX tracks. Dragging snaps to
  words and writes word-pinned refs (`w12`, `w12.end+0.1`).
- **Approvals**: script (gates voice), voice, storyboard and animation preview (gate the final render); per-scene
  approval locks a scene against edits and regeneration. Any edit makes an approval stale.
- **Agent requests**: changes that need new code or writing are queued in `.fv/requests.json`; the agent reads them with
  `fv requests <id>`. The workspace itself never calls a model or a paid API.
- **Projects** (new, duplicate, resume), **Brands** (colours, caption preset/colours, handle, default voice, presenter),
  **Resources** (token usage read from local Claude Code / Codex transcripts, paid-API ledger, job and render history).

Paid voices need a key in `.env`, the "allow paid" box and the provider name typed for that one call.

## Reference library (learned techniques)

`references/library/` holds what the studio learned from studied reference videos: one `analysis.md`/`.json` per video
(observed vs inferred, beats, scenes, techniques), a merged searchable index (`TECHNIQUES.md`, `techniques.json`),
`DESIGN-RULES.md` (measured house numbers, camera presets, composition, story patterns) and `implemented.json`
(which techniques are built, where, and how they were tested). Reference media stay in each entry's git-ignored `raw/`.

```bash
npm run -s fv -- ref-ingest "<folder or video>"   # cached by SHA-256; frames, motion strips, local transcript, audio stats
npm run -s fv -- ref-status                       # ingested / analyzed
npm run -s fv -- ref-done <slug> && npm run -s fv -- ref-index
npm run -s fv -- ref-search exploded view layers  # ranked techniques with status and usage
npm run -s fv -- lesson add "…" --scope universal|project [--project <id>]   # feedback → permanent lessons
npm run -s fv -- technique-sheet                  # renders every technique demo → previews/techniques/contact-sheet.jpg
```
In the workspace, **◈ Library** browses techniques (with a live demo player), references, design rules and lessons; the
scene Inspector's Direction tab suggests matching techniques and can queue one as an agent request.

## Local vs paid

| Capability | Local / free (default) | Paid / keyed (opt-in) |
|---|---|---|
| Voice | Kokoro-82M (`--provider kokoro`), macOS `say` fallback, your own recording (`import`) | ElevenLabs, OpenAI TTS, Fish Audio — require keys in `.env` **and** `--allow-paid`; ElevenLabs tested once (2026-12-11), OpenAI and Fish Audio untested |
| Alignment | faster-whisper + TTS timestamps (`fv align`) | — |
| SFX / music | original procedural library (`fv sfx`) | — |
| Rendering, QA, captions, presenter, 3D | all local | — |
| Image/video generation, stock search | not wired in | FAL / Pexels / Unsplash / Freesound keys reserved in `.env.example` |

Keys go in `.env` (git-ignored; copy `.env.example`). Paid calls print a cost estimate, refuse to run without
`--allow-paid`, are cached by content hash, and are logged to `cache/usage-ledger.jsonl`. Nothing is ever published.

## Agent skills (Claude Code + Codex)

Canonical skills live in `skills/` and are mirrored to `.claude/skills/` (Claude Code) and `.agents/skills/` (Codex) by
`bash scripts/sync-skills.sh`. Start with `full-visual` (the orchestrator); it routes to `fv-research`, `fv-scriptwriting`,
`fv-creative-director`, `fv-reference-analysis`, `fv-storyboard`, `fv-motion-design`, `fv-caption-design`,
`fv-voiceover`, `fv-sound-design`, `fv-quality-control` and `fv-reference-learning`. `AGENTS.md` (read by Codex; `CLAUDE.md` imports it) holds the project rules.

## Styles and brands

- **Style** (`storyboard.style`): theme tokens in `src/themes/tokens.ts` (currently `reference-cinematic-technical`).
- **Caption preset** (`captions.preset`): `reference` (measured from the reference video), `minimal`, `editorial`.
- **Presenter** (`storyboard.presenter.character`): `nova` (built-in vector rig) or your own sprite character in
  `public/characters/<id>/`, cut from a character sheet with `tools/python/cut_sprites.py` (a `spec.json` describes the cuts).
- **Brand profile** (`storyboard.brand` → `brands/<id>.json`): accent colours, caption box colours, a corner handle,
  a default voice, a presenter override and a `look`: `background` (`stage` keeps each scene's cinematic tint;
  `plain`/`grid`/`dots`/`mat` put every `<Stage>` scene on the brand paper `colors.bg` with ink `colors.ink`),
  `lines` (`light`/`medium`/`bold`) and `keyword` (`box`, `marker`, `underline`, `color`, `italic`). `look.style` picks a
  drawing style that re-skins every scene (`studio`, `hairline`, `blueprint`, `neon`, `chalk`, `print`; previews with
  `fv style-sheet`). The brand voice picker samples local Kokoro voices only (cached in `cache/voice-samples/`). Edit it visually on
  the workspace Brands page (live preview). See `brands/example-ocean.json`; schema in `src/schemas/brand.ts`.

## Layout

```
scripts/fv.ts            CLI (scripts/lib: project, render, qa, util, workspace-state)
scripts/workspace/       workspace server (API, job queue, live events), keyframe renderer, usage scanner
workspace/               workspace UI (React + @remotion/player; compiled by esbuild on start, live-reloaded)
src/schemas/             zod schemas: storyboard, words, brand
src/storyboard/          timeline resolver (word refs → frames), scene context/event hooks
src/components/          captions, presenter, 3D, objects, diagrams, interfaces, charts, backgrounds, transitions
src/compositions/        Production (renders any resolved storyboard), QA sheets
src/providers/tts/       TTS adapters (local + paid, cost-guarded)
tools/python/            kokoro TTS, faster-whisper transcription, alignment, SFX synth, frame QA, audio offset
projects/<id>/           one video: brief → research → script → narration → words → storyboard → scenes → out/review
references/              reference analysis (the reference video itself is private and git-ignored)
tests/                   vitest unit tests (npm test)
```

## Tests

```bash
npm test
```
```bash
npm run typecheck
```

## Licensing

See [THIRD_PARTY.md](../THIRD_PARTY.md). Remotion is free for individuals, non-profits and companies with up to 3 employees;
larger companies need a Remotion company license.
