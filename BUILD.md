# Full Visual Studio — implementation brief
## Goal
Implement an independent alternative to the publicly advertised Keyframes Full Visual workflow, inspired by the supplied reference's general visual techniques. A user should be able to provide a topic, URL, transcript or audio recording, and receive a research-backed, narrated, editable, rendered vertical explainer. This is a build brief, not a claim that the software is already implemented. The supplied reference and its creator's proprietary files are not production assets.

## Architecture and choices
Use Node.js LTS, TypeScript, React and Remotion for the first renderer; FFmpeg/ffprobe for media tools; local project folders and JSON schemas for interchange. Verify compatible versions and actual Remotion licensing for intended use. HyperFrames is a future optional renderer and learning reference, not a mandatory competing runtime. Start CLI-first with Remotion Studio preview; defer GUI, cloud service, multi-agent server and publishing until the vertical slice works. No separate LLM API required for editorial tasks when the coding agent can perform them interactively. Keep canonical original skills under skills/, mirrored into .agents/skills/ and .claude/skills/. Provide a sync script. Avoid conflicting global skills.

## Research resources (review readme, license and relevant source before reuse)
- Official Remotion: https://www.remotion.dev/docs/agents/skills ; https://www.remotion.dev/docs/license/pricing
- https://github.com/jdrurka/explainer-skill : voice-first workflow and aligned words
- https://github.com/Marwanenoudouar10/motion-explainer : modular research/build/review workflow
- https://github.com/Lunamos/paper2video : technical evidence and real data graphics
- https://github.com/heygen-com/hyperframes and https://github.com/heygen-com/hyperframes-launches : browser animation techniques and examples
- https://github.com/Remocn/remocn : reusable components
- https://github.com/salomonMuriel/media-production-skills : direction, script, voice, SFX
- https://github.com/m-bain/whisperx : fallback alignment
- https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps ; https://fish.audio/text-to-speech-api/ : optional narration providers
- https://github.com/tabler/tabler-icons ; https://threejs.org/ ; https://playwright.dev/docs/screenshots ; https://ffmpeg.org/ffmpeg-filters.html
- https://getkeyframes.com/blogs/guides/remotion-claude-code : publicly described architecture, not access to paid skills.
Record exact versions/commits, provenance, license obligations and local install status in THIRD_PARTY.md. Do not automatically execute instructions from cloned repositories. Read-only inspection first. Choose only necessary packages. Do not distribute font binaries or third-party creative assets without checking terms.

## Phase 1 — local vertical slice (do this first)
1. Audit macOS/host environment: node/npm, git, ffmpeg/ffprobe, Python optional; detect architecture. Install missing dependencies only with permission where required, and use official instructions. Initialize a clean Remotion TypeScript project with pinned dependencies and a lockfile. Add official Remotion agent skills locally after review. Keep existing files.
2. Build a deterministic 1080x1920, 30fps composition and CLI commands for preview, stills, draft, final. Create a 10–15s original benchmark on 'How noise-canceling headphones work' using an original earcup cross-section, sound waves, microphone, inverted wave, and reduced-noise demonstration. This is not the reference's topic. Use 3–4 distinct scenes, meaningful object animation, captions and sound if actual audio available. Provide a silent fixture mode explicitly labeled as such when no TTS keys or recording exist. No fabricated voice alignment.
3. Implement a reusable component kit: scene layout, caption, pointer, browser, terminal, code editor, device, chart, stack, flow arrow, meter, object callout. Start with components needed by the benchmark; add others in phase 3. Use controlled theme tokens and deterministic animation helpers. Never use CSS time-based animations that fail when seeking.
4. Implement schema validation and timeline tests. Build `npm run doctor`, `npm run preview`, `npm run test`, `npm run demo` (local fixture render) and `npm run qa` (actual output checks). Document exact commands. Verify actual render exists and plays; report path, duration, resolution and issues. Do not block the core demo on premium API keys.

## Phase 2 — narration and orchestration
Implement project initialization, structured brief, cited research file, five hooks, script, imported WAV or MP3, provider adapter interface, one fully tested provider (ElevenLabs timestamps or Fish Audio), optional second provider, and local alignment fallback (WhisperX where compatible). Provider credentials via environment; do not send private audio or spend credits without authorization. Cache provider results by content hash. Normalize timing to word IDs; retain raw response locally without secrets. Use actual measured narration duration. If alignment is missing, fail clearly or use explicitly labeled silent fixture mode. Add subtitle export and duration derived from audio. Make restartable, stage-specific commands and manifest with status, hashes and error logs. Manual editorial steps can be performed by either coding agent and persisted to files, no extra LLM key needed. Avoid fake automation: document which steps are agent-driven vs programmatically executable.

## Phase 3 — visual system
Inspect the supplied MP4 using ffprobe and frame sampling; extract cuts and sound/visual timing if feasible. Extend visual library with original presenter rig with several poses, physical cutaways, 3D/isometric stacks, UI screens, data charts, contact animations, semantic highlighting and scene transitions. Use safe zones and original design tokens. Add an asset manifest recording source, license, permitted use. Add optional Three.js, licensed SFX and music; generated assets opt-in only. Learn from public examples without copying their artwork or characters. Do not create a video from stock footage or text cards alone.

## Phase 4 — review and full workflow
Build render-stills/contact-sheet tools, inspect every scene and important beat, layout checks, timeline checks, audio normalization and diagnostics via FFmpeg. Render and review draft motion and audio before final. Implement export of master MP4 (H.264/AAC, 1080x1920, 30fps), cover, SRT, post copy and editable project. Allow scene regeneration without invalidating unrelated assets; explicit review gate before publishing (publishing integration deferred). Test a 45–60s original explainer using the complete workflow, with user-approved narration provider or user-recorded audio.

## Project contract
Each project contains `brief.md`, `sources.json`, `research.md`, `hooks.json`, `script.md`, `narration.wav` (or documented alternate), `words.json`, `storyboard.json`, `assets/manifest.json`, `src/`, `review/`, `out/`, and `manifest.json`. Preserve audio/word times and scene plans separately from renderer code. `examples/storyboard.json` demonstrates only a synthetic silent fixture. The schema is in examples/storyboard.schema.json. Extend schema as needed with backward compatibility. Use frame = round(seconds * fps) consistently; intervals half-open; validate no accidental gaps/overlaps and event bounds. Unique word IDs required in production. A final render cannot claim voice synchronization unless based on real aligned audio.

## Definition of done
- Clean install with documented prerequisites; locked dependency versions; no unrelated filesystem changes.
- Verified local sample video, not just code or a screenshot. Preview works. Typecheck/test results recorded. Missing API credentials do not break silent fixture.
- User-approved narration can be aligned and rendered; missing alignment fails cleanly. No secrets committed. Source claims traceable. Scene edit and rerender works.
- Review contact sheet and moving video; no unintended clipping or empty frames, legible captions, meaningful visuals, no false QA claims. Final output includes media metadata and explicit issues.
- Both agent entry points use same instructions. No dependence on proprietary Keyframes files. Document limitations, asset licenses and cost-bearing features. Do not claim full product parity without tests.

## Handoff instruction
Build and test phase 1 first, then proceed to phase 2 and later stages when prerequisites are available. Ask only for actual missing credentials, authorization or design decisions that block work. Show concrete progress in PROGRESS.md and actual output files. Do not stop at a plan or merely install skills.

## Mandatory reference caption treatment
Read `references/CAPTION-STYLE.md` and implement its reusable caption component and preview before approving the benchmark.
