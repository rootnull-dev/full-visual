# Third-party software, models and assets

Versions and licenses below were read from the installed packages (`node_modules/*/package.json`,
Python package metadata) and from the Hugging Face model cards on 2026-12-11. Re-check before redistributing.

## What ships in a rendered video
Only: project-owned narration audio (generated locally with Kokoro unless you choose another provider),
original procedural SFX/music from `tools/python/sfx_synth.py`, approved licensed sound recordings from
`sound-library/index.json` (see "Sound design engine" below), the OFL fonts below, real product logos from `public/logos/` (see "Brand logos" below), and original
React/SVG/Three.js graphics. The presenter is the original, code-drawn `nova` character (`src/components/characters/Presenter.tsx`); you can add your own character sheet under `public/characters/<name>/`. **Nothing from `references/reference.mp4` is embedded** — it is an analysis input only
and is git-ignored.

## Rendering (Node, `package.json`)

| Package | Version | License | Notes |
|---|---|---|---|
| remotion, @remotion/cli, bundler, renderer, media, transitions | 4.0.549 | Remotion License (`SEE LICENSE IN LICENSE.md`) | Free for individuals, non-profits and companies of ≤ 3 people; larger companies need a company license. See https://www.remotion.dev/license |
| @remotion/fonts, google-fonts, layout-utils, media-utils, noise, paths, three | 4.0.549 | MIT | |
| react, react-dom | 19.3.1 | MIT | |
| three | 0.187.0 | MIT | `RoomEnvironment` used for reflections |
| @react-three/fiber | 9.8.2 | MIT | via `@remotion/three` (never `useFrame`) |
| zod | 4.6.7 | MIT | |
| typescript | 5.9.3 | Apache-2.0 | dev |
| tsx, vitest, @types/* | see package.json | MIT | dev |

## Local AI / audio tools (Python `.venv`, `tools/python/requirements.txt`)

| Package / model | Version | License | Notes |
|---|---|---|---|
| kokoro | 0.9.4 | Apache-2.0 | TTS code |
| hexgrad/Kokoro-82M (weights) | — | Apache-2.0 (model card) | downloaded to the Hugging Face cache on first use |
| misaki | 0.9.4 | Apache-2.0 | G2P for Kokoro |
| phonemizer-fork | 3.3.2 | **GPL-3.0-or-later** | Installed as a Kokoro/misaki dependency for out-of-vocabulary fallback. Runs locally as a separate tool; not linked into or distributed with the Node renderer or the videos. |
| espeakng-loader | 0.2.4 | MIT wrapper; bundles **espeak-ng (GPL-3.0)** | Same note as above. |
| en-core-web-sm (spaCy) | 3.8.0 | MIT | auto-installed by misaki |
| faster-whisper | 1.2.1 | MIT | alignment + QA re-transcription |
| ctranslate2 | 4.9.2 | MIT | faster-whisper backend |
| Systran/faster-whisper-small.en, -base.en (weights) | — | MIT (model card) | |
| torch | 2.15.0 | BSD-style, multiple (see package metadata) | Kokoro dependency |
| numpy 2.5.5, pillow 13.0.0, soundfile 0.14.0 | | BSD-3 / MIT-CMU / BSD-3 | |
| FFmpeg / ffprobe | 9.0 / 9.1 (`~/.local/bin`) | LGPL/GPL depending on build | invoked as an external program; not bundled |

## Fonts (`public/fonts/`)

| Font | License | File |
|---|---|---|
| Google Sans (variable) | SIL OFL 1.1 | `GoogleSans-OFL.txt` (from google/fonts `ofl/googlesans`) |
| JetBrains Mono (variable) | SIL OFL 1.1 | `JetBrainsMono-OFL.txt` |
| Instrument Serif (regular + italic, Google Fonts `ofl/instrumentserif`, added 2026-12-15) | SIL OFL 1.1 | `InstrumentSerif-OFL.txt` |

## Agent skills

| Source | License | Use |
|---|---|---|
| remotion-dev/skills (14 `remotion-*` skills in `.claude/skills/` and `.agents/skills/`) | No LICENSE file in the repository | Installed locally for agent guidance; **do not redistribute**. Reviewed before install (markdown/yaml/svg/TS examples only, no scripts). |
| `skills/full-visual` and `skills/fv-*` | Project-owned | Written for this project. |

## 3D pipeline (Blender, asset library) — added 2026-12-11
| Item | Version / source | Licence | How it is used |
|---|---|---|---|
| Blender | 5.3.0 (arm64), `/Applications/Blender.app` (already installed by the user) | GPL-2.0-or-later | external program run headless by `fv blender`; not distributed. Rendered images are the user's (Blender's GPL does not cover output). |
| `tools/blender/fv_blender.py` | this repo | original | job runner (import, part grouping, presets, camera, tracks, render) |
| Poly Haven API | api.polyhaven.com, ToS read 2026-12-11 (github.com/Poly-Haven/Public-API/blob/master/ToS.md) | free incl. commercial; unique User-Agent required; visible "Poly Haven" credit where the UI surfaces its content | catalogue search + downloads (`scripts/lib/assets/polyhaven.ts`, UA `FullVisualStudio/0.3`); credit shown in the workspace 3D assets tab |
| Poly Haven "Cassette Player" | polyhaven.com/a/cassette_player, glTF 2k, 8 files, 2.60 MB, sha256 per file in `assets/library/model/cassette-player/asset.json` | CC0-1.0 | PoC model (`projects/cassette-exploded`). Shows a small "Dixons" retailer logo on the front panel — cover/retexture before brand promotion. |
| Poly Haven "Studio Small 09" | polyhaven.com/a/studio_small_09, HDR 1k, 1.62 MB | CC0-1.0 | studio reflections/lighting (background transparent) |
| MCP for Blender | github.com/ahujasid/mcp-for-blender v2.5.2 (pyproject), reviewed read-only | GPL-3.0-or-later (MIT ≤ 2.3.4) | **installed 2026-12-11 with the user's OK**: add-on in Blender 5.3 user add-ons, server via `uvx mcp-for-blender@2.5.2` in `.mcp.json` with `DISABLE_TELEMETRY=true`; paid `generate_*` tools denied in `.claude/settings.json`. Not vendored. See `tools/blender/mcp/README.md` |
| NVIDIA SimReady assets | huggingface.co/datasets/nvidia/simready-assets (dataset card licence read 2026-12-11) | CC-BY-4.0 | router lists it as a manual provider (OpenUSD; credit NVIDIA); nothing downloaded |
| Sketchfab | per-model licences; downloads need an account | varies (CC BY / BY-NC / Standard / Editorial) | manual provider only; licence policy in `scripts/lib/assets/licenses.ts` |
| Iconify / SVG Repo | icon sets / per-icon pages | per set / per icon | manual providers (use the `better-icons` skill; record the set's licence) |
| Three.js | already a dependency (`three` 0.187.0 via `@remotion/three`) | MIT | the default 3D engine (`src/three` kit, see below) |

## Three.js engine kit (`src/three`) — added 2026-12-11
No new npm dependencies. Ideas and recipes were studied from these repositories (shallow-cloned read-only into the
git-ignored `.vendor-review/`, never executed or imported) and **reimplemented**; no code was copied verbatim.
| Source | Commit reviewed | Licence | What was learned / reimplemented |
|---|---|---|---|
| three.js `examples/jsm` (installed `three` 0.187.0) | npm package | MIT (© three.js authors) | EffectComposer, RenderPass, UnrealBloomPass, BokehPass, ShaderPass, OutputPass, RoomEnvironment, RoundedBoxGeometry, Horizontal/VerticalBlurShader, GLTFLoader — imported from the installed package |
| pmndrs/drei `ContactShadows` (approach only; drei is not a dependency) | — | MIT (© 2020 Paul Henschel) | depth-from-below + double blur contact shadow (`src/three/ContactShadows.tsx`) |
| cumalibilgic/cinematic-3d-video | 78c664d | MIT (© 2026 Cumali Bilgiç) | ACES + PMREM room light, HDR clamp → bloom threshold recipe, push-in/orbit camera grammar, vertical framing, material/look values, seeded particles, reveal-from-black |
| echris6/motion-video-kit | e4b1c00 | MIT (© 2026 echris6) | independent critic ("gauntlet") review method, quality bar (frame 0 finished, subject fill, column callouts with drawn-on leaders, smootherstep) |
| PHANTOMTONYT/motion-design-skills | 1aba2ac | MIT (© 2026 PHANTOMTONYT) | system-diagram rules (connectors before packets, one active colour, ≤ 8 nodes), motion discipline timings |
| iart-ai/motion-skills | eaa7341 | MIT (© 2026 iart.ai) | one motion language (≤ 2 curves), anti-"AI look" rules, data choreography (tabular counters, synced chart playhead) |
| Moessif/code-video-showcase | decd75d | MIT | prose recipes only (lathe-turned objects, clay studio); nothing reused directly |
GSAP was **not** added (GSAP Standard licence is not OSI-approved; Remotion interpolation + `src/three/timing.ts` cover it).

## Sound design engine (`scripts/lib/audio/`, added 2026-12-12)
All code is original to this repository. Nothing from the projects below was installed, executed or copied; their
repositories were read as references (treated as data), and published numbers/ideas were re-implemented:

| Project | License | What was used |
|---|---|---|
| earshot (github.com/Leonxlnx/earshot) | MIT | launch-kit sync offsets per sound family, sync thresholds (≤ 40 ms OK, ≤ 100 ms near). **Not installed**; `fv audio earshot` calls a local install only if the user installs it (`uv tool install`, needs the user's OK). |
| earshot `skills/real-sound` | MIT | mastering chain shape (HPF 28 Hz, 2:1 glue, true-peak limiter), QC thresholds (chopped tail > −35 dB, harsh centroid > 6.5 kHz, mono loss > 6 dB, LRA 4–10, loudest moment < 85 %), pools with ±1–2 dB jitter, machine-gun test |
| foley-skill (ekcheungAI/foley-skill) | MIT | event-to-sound workflow ideas |
| Clipwing `real-sfx` skill | **no license file** | ideas and published numbers only (role peaks, onset vs peak anchors, sidechain duck values, pacing: a sound in the first 2 s, holes ≤ 4–5 s, 0.25 s gesture gap, SFX 6–10 dB under voice); no code or text copied |
| Openverse API (api.openverse.org/v1/audio/) | API terms; each work carries its own CC license | anonymous metadata search (cached in `cache/openverse/`); downloads only with `--allow-download` after the user's OK |

Licensed recordings in use: 15 CC0 1.0 sound effects from Freesound via Openverse (downloaded 2026-12-12 with the
user's approval; 13 approved, 2 rejected by the automatic screen). Each entry in `sound-library/index.json` records the
creator, landing URL, licence, credit line, file hash and usage history; every project mix writes the sounds it uses to
`projects/<id>/assets/manifest.json`. Allowed licences for new sounds: original, CC0, public-domain mark, CC BY (credit
shipped in `out/audio/<tag>/audio-credits.txt`); NC, ND, SA, sampling+ and unknown are refused.

## Evaluated but not installed
See `docs/research/tool-evaluation.md`. Highlights: HyperFrames style-sampling / reverse-any-video (needs paid HeyGen Pro),
Piper TTS (archived; successor piper1-gpl is GPL-3.0), GSAP (free but not open source; not needed — Remotion interpolation is used),
opus-video-prompts (no license; ideas only, no code copied), lumreels (MIT; not needed).

## Paid / keyed providers (optional, off by default)
ElevenLabs, OpenAI TTS, Fish Audio adapters exist in `src/providers/tts/index.ts` and refuse to run without `--allow-paid`.
They are **untested** (no keys were used). FAL, Pexels, Unsplash and Freesound keys are reserved in `.env.example` but not wired in.
Stock assets from any provider carry their own licenses; record them in each project's `assets/manifest.json`.

## Brand logos (`public/logos/`, added 2026-12-16)
SVG files fetched with `fv logo add` from the Iconify API (https://api.iconify.design); per-file set, licence and date in
`public/logos/manifest.json`.

| Icon set | License | Source |
|---|---|---|
| SVG Logos (`logos:*`, Gil Barbara) | CC0-1.0 | https://github.com/gilbarbara/logos |
| Simple Icons (`simple-icons:*`) | CC0-1.0 | https://github.com/simple-icons/simple-icons |
| Devicon (`devicon:*`) | MIT | https://github.com/devicons/devicon |
| theSVG Color (`thesvg-color:*`, via Iconify) | MIT | https://github.com/glincker/thesvg |

The file licences cover the SVG drawings only. **The marks themselves are trademarks of their owners** (GitHub,
Anthropic, OpenAI, Google, Meta, Apple, Microsoft …). Videos use them unaltered and only to identify the product the
narration talks about (nominative use), never as your own branding or to suggest endorsement or affiliation.
