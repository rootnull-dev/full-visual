# Full Visual Studio — project instructions
Read `BUILD.md` and `skills/full-visual/SKILL.md` before implementation. Build an independent, reusable, local-first, narration-driven video production system, not a one-off video. `references/reference.mp4` is a style-analysis input only; do not embed or redistribute its audio, artwork, presenter or other assets in output videos. Use original or appropriately licensed assets.

Implement in phases; complete and test a working vertical slice before expanding. Use official documentation and review third-party code and licenses before executing installers or importing code. Never expose API keys; store them in an ignored local `.env`. Do not make paid API calls, publish content, or alter unrelated files without user authorization. Never invent timestamps, research citations, tool successes or test results.

Maintain `PROGRESS.md` with actual commands, tests, results, blockers, dependencies and next steps. Keep all implementation portable between Codex and Claude Code. Follow the acceptance criteria in BUILD.md. If a provider or optional dependency is missing, deliver and test the independent local features; clearly label incomplete integrations.

The reference caption specification is in `references/CAPTION-STYLE.md`; implement and visually test it as part of the benchmark.

## Working in this repository (Claude Code and Codex)
- Entry point: `npm run -s fv -- <command>` (`scripts/fv.ts`; no command prints help). Start every video with the `full-visual` skill.
- Skills: edit only `skills/<name>/SKILL.md`, then run `bash scripts/sync-skills.sh` to mirror into `.claude/skills/` and `.agents/skills/`.
- Before claiming a change works: `npm run typecheck`, `npm test`, and for visual changes `fv stills` + inspect, then `fv render --quality final` and read `review/qa-report.md`.
- Paid providers need keys in `.env` and the `--allow-paid` flag; never pass `--allow-paid` without the user's explicit approval for that call.
- Record commands and real results in `PROGRESS.md`.
- Viral research before every script: `fv viral search|hashtag|channel|tiktok|top|ref|analyze` (free yt-dlp metadata; ≥ 3 real viral references with views in `references.md`); method and thresholds in the `fv-viral-research` skill; niche playbooks in `references/knowledge/niches/`.
- Reference library (learned techniques from studied videos): `references/library/` (`TECHNIQUES.md`, `DESIGN-RULES.md`, per-video `<slug>/analysis.md`). Retrieve only what a video needs with `fv ref-search <words>` and `fv lesson list --project <id>`; do not re-analyse or open `raw/` (git-ignored reference frames/transcripts, analysis input only). New references and feedback lessons: `fv-reference-learning` skill.
- **Renderer policy:** anything physical (objects, hardware, mechanisms, spaces, microscopic or scientific phenomena) is real 3D with the Three.js kit `src/three` (`Scene3D`); flat SVG/CSS only for type, data, UI and abstract diagrams; Blender only for volumetrics, caustics, sims or `.blend`-only models. Every storyboard scene declares `render: {engine, skill, concept, assets, technique, reason}` (`fv validate --strict` errors without it); the keyframes job writes `review/renderers.json` and fails a declared 3D scene that drew no geometry. Quality bar and copyable structure: `projects/visual-benchmarks` (six benchmark scenes). Skill: `fv-3d`.
- **Real logos:** when a video names a real app/product/company (Claude, GitHub, ChatGPT, Gmail …) show its actual logo: `<Logo name/>` (`src/components/brand/Logo.tsx`) from `public/logos/`; add missing ones with `fv logo add <name>` (CC0/MIT sets via Iconify); `fv logo check <id>` before stills. Marks unaltered, to identify the product only.
