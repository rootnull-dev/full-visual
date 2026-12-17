# Tool and skill evaluation (read-only research)

Researched: 2026-12-10. Method: unauthenticated GitHub REST API (`/repos/...`, `/git/trees/HEAD?recursive=1`) plus raw README / LICENSE / SKILL.md / source fetches from raw.githubusercontent.com, and the Remotion and GSAP license pages. Nothing was installed, cloned into this project, or executed. The GitHub API rate limit (60/h) ran out near the end, so push dates for Kokoro, faster-whisper and misaki are UNVERIFIED.

Project context used for the recommendations: Remotion 4.0.549 is already in `package.json`; `.claude/skills/full-visual` and `.agents/skills/full-visual` exist as real directories; project venv is Python 3.12; `ffmpeg` is on PATH; `espeak-ng` is NOT on PATH.

Legend: "Install" means put the skill or package into this project. "Ideas only" means we read it and reimplement ourselves, without copying its code or text.

---

## Summary table

| Repo | License (verified) | Last push (API) | Engine | Recommendation |
|---|---|---|---|---|
| remotion-dev/skills | No LICENSE file. Mirrors `remotion-dev/remotion/packages/skills`, which also has none; monorepo root is the Remotion License. Exact terms for the skill text: UNVERIFIED | 2026-12-07 | Remotion | **Install** (official, matches our stack); keep out of git via lock file |
| heygen-com/hyperframes | Apache-2.0 (LICENSE text confirmed) | 2026-12-11 | HTML + GSAP (not Remotion) | **Ideas only.** Do not install into this project |
| heygen-com/hyperframes-launches | Apache-2.0 for code; NOTICE says bundled media, brand assets and fonts are NOT covered | 2026-10-04 | HyperFrames | Ideas only; never reuse its assets |
| jdrurka/explainer-skill | MIT | 2026-10-24 | Remotion + Fish Audio (paid) | Ideas only |
| Marwanenoudouar10/motion-explainer | MIT | 2026-10-24 | Remotion + whisper.cpp | Ideas; maybe vendor specific QA scripts later (MIT notice) |
| Lunamos/paper2video | MIT | 2026-10-24 | Remotion + several TTS backends | Ideas only |
| Remocn/remocn | MIT | 2026-12-06 | Remotion components (shadcn registry) | Optional: cherry-pick reviewed components as source |
| salomonMuriel/media-production-skills | MIT | 2026-11-02 | Remotion | Ideas only |
| cth9191/animate | MIT | 2026-10-05 | Single canvas + Playwright | Ideas only |
| lumtekvn/lumreels | MIT. API says NOASSERTION because the LICENSE file has a third-party section appended after the MIT text | 2026-12-08 | HyperFrames + GSAP + Kokoro | Ideas only |
| joeseesun/opus-video-prompts | **No license.** README says copyright stays with the original authors; the repo is only an index | 2026-09-27 | n/a (prompt collection) | Read for ideas only; do not copy prompts |
| vercel-labs/skills (`skills` npm CLI) | MIT | 2026-12-11 | Node CLI (needs Node >= 22.20) | Use as the installer, with explicit flags |

---

## Per-repo notes

### remotion-dev/skills
- URL: https://github.com/remotion-dev/skills (generated mirror of https://github.com/remotion-dev/remotion/tree/main/packages/skills). `package.json` is version 4.0.549, the same as our Remotion.
- License: there is no LICENSE file in the mirror or in `packages/skills`. The monorepo root `LICENSE.md` is the Remotion License (source-available, not OSI). Whether it covers the skill text is UNVERIFIED. Safe reading: use it, don't redistribute it.
- What it is: 14 skills: `remotion-best-practices` (the umbrella), `-create`, `-markup`, `-studio`, `-render`, `-maps`, `-elements`, `-captions`, `-saas`, `-interactivity`, `-docs`, `-license`, `-upgrade`, `-multimedia`.
- Reusable: `remotion-captions` and `remotion-markup` are the official guidance on captions, timing, fonts and audio. `remotion-docs` fetches current docs as Markdown, which helps us cite official docs.
- Recommendation: **install at project level** for Claude Code and Codex (commands below). It is first-party, its version matches ours, and it is free.
- Risks:
  - `remotion-license` tells the agent how to open Stripe checkout through the Remotion MCP server. Under this project's rules no purchase happens without the user. The skill itself says to show the terms and get the user's agreement first.
  - `npx remotion skills add` pins `skills@1.7.0`. The CLI is now at 1.10.1.
  - Remotion's docs say the Remotion command "symlinks `.claude/skills` to `.agents/skills`". Our `.claude/skills` is a real directory that already holds `full-visual`. How it handles that collision is UNVERIFIED, so prefer the `skills` CLI with explicit `-a` flags.

### heygen-com/hyperframes
- URL: https://github.com/heygen-com/hyperframes. Apache-2.0. Pushed 2026-12-11. About 98k stars.
- What it is: HeyGen's open-source HTML/CSS/JS-to-MP4 framework (Puppeteer + FFmpeg, GSAP timelines) plus agent skills. It requires Node 22.19+ and FFmpeg. CREDITS.md says it is independently implemented, inspired by Remotion, and not affiliated with it.
- Published skills (9). Core set: `hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use`, `reverse-any-video`, `style-sampling`. On demand: `figma`, `slideshow`, `remotion-to-hyperframes`. Internal (`.claude/skills`, excluded by default): `captions-overlay`, `changelog-video`, `cut-the-curve`, `motion-doctrine`, `oversized-cursor`, `seam-craft`.
- `reverse-any-video`: rebuilds a video as an editable project, checked frame by frame against the original. **It is a HyperFrames Pro (paid) feature.** It needs a HeyGen sign-in, re-shoots people with HeyGen (credits), and asks to send a usage beacon (`npx hyperframes events`). It does not fit our local-first, no-paid-calls rules. Its method is the valuable part (see techniques).
- `style-sampling`: new episodes in five fixed series styles. Templates are **Pro only** and pulled from HeyGen servers. The skill says creators' names, faces and voices must never appear. Not usable for us.
- Captions guidance (`skills/hyperframes/references/captions.md`, `.claude/skills/captions-overlay`), techniques worth reimplementing in Remotion:
  - Word groups: 2–3 words for high energy, 3–5 conversational, 4–6 calm. Break at a sentence end or a pause of 150 ms or more.
  - One group visible at a time, with a hard "kill" after each exit so stale groups never linger.
  - Match transcript words to caption words by position, not text, so repeated words get the right time.
  - Drop whisper hallucinations that fall inside trailing silence (they use `silencedetect`).
  - Use full-width centered containers, never `left:50%` plus translate. Use `overflow: visible`.
  - Fade the group or its words, not both.
  - 9:16 safe zone: y 288–1248, x 120–888, narrowing to 780 px wide below y 840. Our `references/CAPTION-STYLE.md` baseline (y ≈ 320–360) falls inside it.
  - Caption model: "drop / rail / embed". Embeds are scarce, at most one per beat.
- `reverse-any-video/references/match.md`, reference-analysis method we can do locally with ffmpeg and Python, for `references/reference.mp4`:
  - Measure every cut, including jump cuts.
  - Read consecutive frames around each change, because sampling every second misses 1–3-frame timing.
  - Take caption switch frames from the caption band's pixels (frame difference over an ROI), not from the audio.
  - Size text from its ink box: compare ink bbox height and width between the reference and our render.
  - Write times as floor(frame/fps).
  - CSS recipes that are easy to port to Remotion: clip-path sweep fills, directional SVG blur for motion blur, ghost trails, seeded grain.
- Install: `npx skills add heygen-com/hyperframes` (the README says pick "Core Skills"). Non-interactive: `npx hyperframes skills update`. One skill: `npx skills add heygen-com/hyperframes --skill <name>`. Claude plugin: `claude plugin marketplace add heygen-com/hyperframes` then `claude plugin install hyperframes@hyperframes`.
- Recommendation: **do not install into this project.**
  1. The skills direct the agent to build HTML/GSAP compositions, which conflicts with our Remotion engine.
  2. Every command goes through `plugin-cli.mjs`, which runs "the newest compatible published CLI" from npm. That is remote code we haven't reviewed.
  3. The skills send telemetry and push HeyGen sign-in and credits.
  4. Key features are Pro-gated.
- Risks: as above, plus GSAP's license (below) if we ever adopted it.

### heygen-com/hyperframes-launches
- URL: https://github.com/heygen-com/hyperframes-launches. Apache-2.0 for code. Pushed 2026-10-04.
- What it is: about 20 launch-video compositions (HTML) using Git LFS media.
- License: NOTICE says bundled media, brand assets, fonts and third-party software are not licensed under Apache unless expressly identified otherwise.
- Reusable: patterns only (scene structure, pacing of launch films).
- Recommendation: ideas only. **Never copy assets**: they are brand material such as HeyGen, Stripe, Claude and SpaceX.

### jdrurka/explainer-skill
- URL: https://github.com/jdrurka/explainer-skill. MIT. Pushed 2026-10-24. Very small: SKILL.md, a Fish Audio script and `check-video.sh`.
- What it is: topic → 30–90 s vertical 1080x1920 Remotion explainer, with the voice from Fish Audio "Drama 3" (**paid API**) and word-by-word captions.
- Reusable techniques:
  - Script length budget: about 2.4 spoken words per second plus a 1.5 s end card.
  - Composition duration = last caption `endMs` + tail.
  - An `at(phrase)` helper that starts each scene on the first word of its line.
  - Captions JSON as `{text,startMs,endMs}` per word.
  - Re-time phrases where the TTS timing slipped, using audio pauses.
  - Two ffmpeg checks: a 4-across contact sheet, and a spec check that the output is 1080x1920 with an audio track.
- Recommendation: ideas only. Its TTS path is paid and not local.
- Risks: README links are affiliate links (`?fpr=`). Its install line `npx skills add ... -g` installs globally.

### Marwanenoudouar10/motion-explainer
- URL: https://github.com/Marwanenoudouar10/motion-explainer. MIT. Pushed 2026-10-24.
- What it is: a Remotion explainer pipeline (research, fact-check, script, VO, chapters, captions, SFX/music, master, QA). Its rules were distilled from a real 2.5-min, 17-chapter film.
- Reusable techniques:
  - **VO splitting and alignment** (`vo_split.py`): normalizes to −16 LUFS with two-pass linear loudnorm. It uses whisper.cpp DTW word times only as guides, because base.en "drifts 0.2-0.6 s" and runs about 0.14 s late. It then refines with 3-band RMS envelopes (broadband, voiced 80–1200 Hz, fricative > 3.5 kHz).
  - **QA probes**: `caption_contrast.py`, `handoff_diff.py`, `luma_steps.py`, `sync_drift.py`, `retime_guard.py`, `clicks.py`, `phone_mix.py`.
  - **Handoff "END contract"** across chapter joins, with a numeric threshold: mean ≤ 2/255 and max ≤ 20/255.
  - Caption paging: at most 2 rows, split at phrase starts.
  - A `CaptionShade` screen-space shade instead of an opaque bar.
  - A parallax `<Camera>` with depth layers.
  - Renders run under `nice`, one at a time.
- Recommendation: ideas first. Its Python QA scripts are standard-library-only and MIT, so they are good candidates to vendor *after code review*, with the copyright notice kept. Do not install the whole skill, because it duplicates our orchestration.
- Risks: its 9:16 caption band (y 1300–1560) differs from our reference spec (top-of-frame captions), so don't copy layout constants blindly. Needs whisper.cpp plus a downloaded model.

### Lunamos/paper2video
- URL: https://github.com/Lunamos/paper2video. MIT. Pushed 2026-10-24.
- What it is: paper/repo → 3Blue1Brown-style Remotion explainer. EN and ZH cuts plus a 9:16 cut, a publishing kit, and editor handoff (stems, SRT, EDL).
- Reusable techniques:
  - **Pluggable TTS backends** (`elevenlabs`, `edge`, `gpt-sovits`, `fish`, `recorded`), each producing audio plus word timings. When a backend gives no timings, faster-whisper forced alignment fills them in. Its docs name Kokoro as an option to add the same way.
  - **`voice_qa.py`**: ASR round-trip diff against the script, plus pitch and pause stats. It catches silently skipped clauses.
  - A `claims.md` fact ledger and a `data_report.md`.
  - Extracting exact numbers from vector figure PDFs (`figdata.py`).
  - `caption_layout.mjs`, `contact_sheet.py`, `srt.py`, `export_handoff.py`.
- Recommendation: ideas only. The backend abstraction plus ASR round-trip QA is the strongest pattern for our narration layer.
- Risks: `edge-tts` calls Microsoft's online service, so it is not local. ElevenLabs and Fish are paid.

### Remocn/remocn
- URL: https://github.com/Remocn/remocn. MIT. Pushed 2026-12-06.
- What it is: a shadcn-style registry of about 790 Remotion components in `registry/remocn` (the README says 935), plus a Claude plugin, skill and hosted MCP.
- Caption components: there are about 30, including `caption-core`, `caption-karaoke`, `caption-highlight-box`, `caption-marker`, `caption-stack` and `caption-teleprompter`. `caption-core` builds pages on Remotion's `Caption`/`TikTokPage` types, with a 600 ms hold and a 300 ms silence break, plus `useCaptionWordRects`. `@remotion/captions` is not yet in our `package.json`.
- "Craft rules" list worth adopting:
  - seeded randomness only
  - no clipped animations (a Sequence is never shorter than its component)
  - one accent color
  - staggered entrances
  - no gradient text or glow halos
- Install: `npx skills add Remocn/remocn`. Claude plugin: `/plugin install remocn --marketplace Remocn/remocn`. One component: `npx shadcn@latest add @remocn/<name>`. Hosted MCP: `https://remocn.dev/mcp`.
- Recommendation: optional. If useful, pull single components (for example `caption-highlight-box` as a reference for our keyword box) as source with `shadcn add`, review them, and keep the MIT notice. Don't install the plugin, skill or MCP: they steer toward its component catalogue, and the MCP sends queries to a third-party host.
- Risks: `shadcn add` fetches from a remote registry and writes files, so review the diff. Components may pull in extra deps.

### salomonMuriel/media-production-skills
- URL: https://github.com/salomonMuriel/media-production-skills. MIT. Pushed 2026-11-02.
- What it is: five skills (`video-director`, `scriptwriting`, `voice-direction`, `image-generation`, `sound-design`). It defers to the official Remotion skills.
- Reusable techniques:
  - **"One timeline drives everything"**: picture, captions, SFX cues and the offline mix all read the same seconds-based data.
  - Master to −14 LUFS / −1 dBTP.
  - Springs with damping ratio ≥ 0.7 unless the brief is explicitly playful.
  - One review pass by three read-only critics (Director, Picture, Taste), which confirm motion on frame strips rather than by eye.
  - An anti-AI-copy pass.
  - Measured noise-floor gates for TTS static.
- Its CREDITS.md is a model for license-aware idea reuse. It records each source's license and takes only ideas from restrictive ones.
- Install: `npx skills add salomonMuriel/media-production-skills`, or the plugin `/plugin marketplace add salomonMuriel/media-production-skills`.
- Recommendation: ideas only.
- Risks: sound depends on separate repos (Leonxlnx/cinetic, earshot), whose licenses are UNVERIFIED. Image generation is paid (OpenAI and others).

### cth9191/animate
- URL: https://github.com/cth9191/animate. MIT. Pushed 2026-10-05. About 2.9k stars.
- What it is: procedural single-canvas animation with 7 styles, three user check-ins (story, look, storyboard) and measured review checks. It renders via Playwright + ffmpeg, not Remotion.
- Reusable techniques:
  - **Style as a plug-in** folder (`STYLE.md` rules/palette/motion, `kit.js`, `sample.png`, demo).
  - A **new-look-from-references procedure**: measure palette, line weight, texture, motion and cut rhythm, then show side-by-side comparison frames (`tools/compare.mjs`) before approval.
  - A **frame-hash regression check**, so kit changes leave existing pieces pixel-identical. This maps well to Remotion `renderStill` hashes.
  - Beat mapping for music cuts.
  - Loudness checks for phone playback.
  - The same piece laid out natively per aspect ratio.
- Install: `/plugin marketplace add cth9191/animate` then `/plugin install animate@animate`. It needs `npm i -g playwright`.
- Recommendation: ideas only. Different engine; it is already installed for this user as a separate skill.
- Risks: needs a global Playwright install. Its voice path uses an ElevenLabs connector, which is paid.

### lumtekvn/lumreels
- URL: https://github.com/lumtekvn/lumreels. Pushed 2026-12-08.
- License: the LICENSE file contains the full MIT text (© 2026 Lumtek) followed by a "Third-party components keep their own licenses" section, which is why the API says NOASSERTION. The repo's own code is MIT.
  - Vendored `edit/askeditor/` is MIT (© AskEditor).
  - Fonts are OFL-1.1.
  - Dependencies installed from npm or pip keep their licenses: HyperFrames (Apache-2.0), GSAP (standard "no charge" license), Kokoro (Apache-2.0), edge-tts (LGPL-3.0, uses a Microsoft online service), and opencv/PyAV wheels with bundled LGPL FFmpeg.
- What it is: a full app (web UI, CLI, REST, MCP) that turns text into a 9:16 video in 100+ styles. Each style is a written text file (palette, fonts, layout, beat timing). Claude writes a fresh HTML/SVG/WebGL scene per video.
- Reusable techniques:
  - **Styles as text specs** rather than templates.
  - **Local Kokoro English TTS with edge-tts fallback.**
  - Mix to −14 LUFS.
  - Swap music or voice without re-rendering the picture.
  - Flag missing glyphs, overflowing text and tiny type before render.
  - Every frame a pure function of time.
- Recommendation: ideas only. Different engine (HyperFrames).
- Risks:
  - The Windows install pipes a remote script into PowerShell (`irm ... | iex`).
  - It has an Anthropic API mode, which is paid.
  - Downloading long videos via yt-dlp.

### joeseesun/opus-video-prompts
- URL: https://github.com/joeseesun/opus-video-prompts. **No LICENSE.** Pushed 2026-09-27.
- The README (Chinese) says all prompts and videos remain the property of their original authors, and the repo only indexes them.
- What it is: 18 prompt files plus `cases.json` indexing 54 public code-rendered video cases (canvas, p5, Three.js, Remotion, Manim). It is in effect a list of who did what.
- Reusable: high-level observations only. Recurring themes in the index: code-rendered video suits motion graphics, line-art and explainers but not photoreal footage; use only commercially licensed music and SFX; 3D-transform fade pitfalls.
- Recommendation: read for inspiration. **Do not copy prompt text** into our repo or skills: no license, third-party authorship.

### vercel-labs/skills (`skills` CLI)
- URL: https://github.com/vercel-labs/skills. MIT. Pushed 2026-12-11. `package.json` version 1.10.1; engines `node >= 22.20.0`.
- Telemetry: it sends anonymous telemetry and skills.sh security-audit requests. Disable with `DISABLE_TELEMETRY=1` or `DO_NOT_TRACK=1` (README).
- Lock file: project installs are recorded in `skills-lock.json` (v2, with content hash and commit). `npx skills install` restores them, and `--frozen-lockfile` is supported.

---

## Skill install commands (verified)

Verified from `vercel-labs/skills` README, `docs/commands.md`, `docs/agents.md`, and source (`src/commands/add/add.ts`, `src/commands/add/targets.ts`, `src/agents/installer.ts`). None of these were run.

**`skills add` flags** (from `docs/commands.md`):
- `-g, --global`: install to the user directory. The default is the project.
- `-a, --agent <agents...>`: for example `claude-code`, `codex`.
- `-s, --skill <skills...>`: names or globs. `'*'` means all.
- `-l, --list`: list without installing.
- `--copy`: copy instead of symlink.
- `--rename <name>`.
- `-y, --yes`: skip prompts.
- `--all`.
- `-q, --quiet`.
- `--exclude <skills...>`.
- `--bypass-audit`.
- `--gitignore` / `--no-gitignore`.

**Behaviour that matters:**
- **`--all` sets `--skill '*'`, `--agent '*'` and `-y`** (`add.ts`). It installs into *every supported agent's* directory. **Avoid `--all`.** Use `--skill '*' -a claude-code -a codex -y` instead.
- When the CLI detects it is running inside an AI agent, it forces `-y` and auto-selects the detected agent plus the "universal" agents, unless you pass `-a` (`add.ts`). Always pass `-a` explicitly.
- Install mode (`installer.ts`): `symlink` copies into the canonical dir and symlinks agent dirs to it. `copy` copies into each agent dir. The interactive picker labels Symlink "Recommended". With `-y` and no `--copy`, the inferred default is used without a prompt; in a project install with Claude Code that default is UNVERIFIED (likely symlink).
- Paths:
  - The canonical dir is `<project>/.agents/skills/<name>` (`getCanonicalSkillsDir` → `AGENTS_DIR`/`SKILLS_SUBDIR`; the README says the lock hash covers files in `.agents/skills/<name>`).
  - Claude Code project path: `.claude/skills/`. Global path: `~/.claude/skills/`.
  - Codex project path: `.agents/skills/`. Global path: `~/.agents/skills/`. Codex is a "universal" agent that reads the canonical dir directly.
- **Yes, it writes into `.agents/skills`, and in symlink mode `.claude/skills/<name>` becomes a symlink to `.agents/skills/<name>`.** Use `--copy` if symlinks are undesirable.
- Remotion's own wrapper `npx remotion skills add` runs `npx skills@1.7.0 add remotion-dev/skills <extra args> --yes` (`packages/cli/src/skills.ts`). It pins an older CLI version.

**Recommended project-level commands** (run from the project root; not executed):

```bash
# Remotion official skills, project scope, Claude Code + Codex, no prompts
DISABLE_TELEMETRY=1 npx skills add remotion-dev/skills --skill '*' -a claude-code -a codex -y
# preview first without installing
npx skills add remotion-dev/skills --list
# copies instead of symlinks
DISABLE_TELEMETRY=1 npx skills add remotion-dev/skills --skill '*' -a claude-code -a codex -y --copy
# restore on another machine from skills-lock.json
npx skills install --frozen-lockfile
```

**Documented commands from each repo** (as written upstream):
- Remotion:
  - `npx remotion skills add`
  - `npx skills add remotion-dev/skills`
  - `gh skill install remotion-dev/skills`
  - `npx create-video@latest --skills`
- HyperFrames:
  - `npx skills add heygen-com/hyperframes`
  - `npx skills add heygen-com/hyperframes --skill <name>`
  - `npx hyperframes skills update`
  - `claude plugin marketplace add heygen-com/hyperframes` then `claude plugin install hyperframes@hyperframes`
  - The README warns that a non-interactive `skills add` without `--skill` installs all 9 skills.
- Remocn:
  - `npx skills add Remocn/remocn`
  - `/plugin install remocn --marketplace Remocn/remocn`
  - `npx shadcn@latest add @remocn/<name>`
- paper2video: `npx skills add Lunamos/paper2video`
- media-production-skills:
  - `npx skills add salomonMuriel/media-production-skills`
  - `/plugin marketplace add salomonMuriel/media-production-skills` then `/plugin install media-production@media-production-skills`
- explainer-skill: `npx skills add jdrurka/explainer-skill -g -a claude-code` (global)
- motion-explainer: `git clone ... ~/.claude/skills/motion-explainer` (global)
- animate: `/plugin marketplace add cth9191/animate` then `/plugin install animate@animate`

---

## Remotion licensing obligations

Sources: `remotion-dev/remotion/LICENSE.md`, https://www.remotion.dev/docs/license/faq.md, https://www.remotion.dev/docs/license/5-0-changes.md.

**Free License.** Remotion is free, including commercial use and automation, for:
- individuals
- for-profit organizations with up to 3 people. LICENSE.md says "up to 3 employees"; the FAQ says total headcount of 3 or less, and single-person companies qualify.
- non-profits. Government, educational institutions, commercial subsidiaries and trade associations need written permission.
- anyone evaluating it before commercial use.

**Company License.** Any for-profit organization with 4 or more people needs one, even if only one person uses Remotion. Pricing in the FAQ:
- "Remotion for Creators": $25/month per person making videos, whether by code, agentic tools or Studio.
- "Remotion for Automators": $0.01 per render, $100/month minimum.
- Both are bought through the Remotion Dashboard.

**Restrictions for everyone.**
- You may not copy or modify Remotion code to sell, rent, license or sublicense your own derivative of Remotion.
- Per the FAQ, commercial use is fine as long as you are not selling Remotion itself or helping others avoid a license they would need. Letting users render personalized videos from your template is given as an accepted case.

**Remotion 5.0 changes** (they apply only after upgrading to 5.0):
- Contractors and founders count toward headcount.
- Automators must set up usage reporting (telemetry) or another way to report render counts.
- A formal Terms and Conditions applies.
- We are on 4.0.549, so the 4.0 terms apply until we upgrade. Re-check before upgrading.

**Implications for this project:**
1. Record in PROGRESS.md which license tier the user operates under. A sole individual or a team of 3 or fewer is free.
2. If the framework is shared with others, each user's own organization must check its eligibility. Don't describe the framework as "free for everyone".
3. Don't fork or repackage Remotion source.
4. The `remotion-license` skill can open paid checkout via MCP. Never let it buy anything; purchases are the user's to make.

## GSAP license (relevant only if we adopt GSAP)

- `greensock/GSAP` README: GSAP is "100% FREE", including all formerly Club plugins (SplitText, MorphSVG and others), and free for commercial use thanks to Webflow. The repo has no SPDX license.
- The license is the "Standard 'No Charge' License" at https://gsap.com/standard-license. It is **not an OSI open-source license.**
- Restrictions (verified from that page):
  - No "Prohibited Uses": using GSAP in tools that let users build visual animations without code, where that helps create a solution competing with Webflow's visual animation builder.
  - No reverse-engineering GSAP to build competing products.
  - No removing GSAP's branding or proprietary notices.
  - Webflow may revise the license. You can keep using older versions under the prior terms.
- For us: we use Remotion's own `interpolate`/`spring` and don't need GSAP. If a future version of this framework gains a visual no-code animation editor, GSAP would be a license risk. lumreels documents the same caveat.

## Local narration and alignment stack

**Kokoro (Python): `hexgrad/kokoro`.** Apache-2.0 (LICENSE confirmed; the README says the weights are Apache-licensed). Push date UNVERIFIED (rate limit).
- Install per the README: `pip install kokoro>=0.9.4 soundfile` plus the system package `espeak-ng`, used as the English out-of-dictionary fallback and for some languages. The README shows `apt-get install espeak-ng` and a Windows MSI. **macOS install of espeak-ng (for example Homebrew) is not documented there: UNVERIFIED.** `espeak-ng` is currently not on PATH here.
- `pyproject.toml`: version 0.9.4; `requires-python >=3.10, <3.14` (our venv's 3.12 is OK); depends on `misaki[en]>=0.9.4` (hexgrad's G2P) and `torch`. Japanese needs `misaki[ja]`, Mandarin `misaki[zh]`.
- Usage: `KPipeline(lang_code='a')` for American English (`'b'` British), then `pipeline(text, voice='af_heart', speed=1, split_pattern=r'\n+')`, which yields `(graphemes, phonemes, audio)` at 24 kHz. On Apple Silicon the README suggests `PYTORCH_ENABLE_MPS_FALLBACK=1`.
- **Word timestamps:** verified in `kokoro/pipeline.py`. For English (`lang_code` in `'ab'`), `KPipeline.join_timestamps(tokens, pred_dur)` sets `token.start_ts` / `token.end_ts` in seconds on each `MToken`. The `Result` carries `tokens`. Non-English paths do not appear to set them. These are model-predicted durations, not measured alignment, so a verification pass is still advisable.

**kokoro-js (npm): `hexgrad/kokoro/kokoro.js`.** Apache-2.0. Repo `package.json` version 1.2.1; depends on `@huggingface/transformers ^3.5.1`.
- Usage: `KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8"|"fp32"|..., device: "cpu" })` for Node, then `tts.generate(text, { voice: "af_heart" })` → `RawAudio`, then `.save("x.wav")`. There is also `tts.stream(...)`, which yields `{text, phonemes, audio}` per sentence.
- **No word-timestamp API was found** in `kokoro.js/src/kokoro.js` (no duration or timestamp output; `generate` returns only `RawAudio`). Pair it with forced alignment (faster-whisper) or use the Python package.
- Model weights download from Hugging Face on first use.

**faster-whisper: `SYSTRAN/faster-whisper`.** MIT. Push date UNVERIFIED.
- Install: `pip install faster-whisper`. GPU needs CUDA 12 + cuDNN 9; CPU works with `WhisperModel(size, device="cpu", compute_type="int8")`.
- Word timestamps: `segments, _ = model.transcribe("audio.mp3", word_timestamps=True)`, then iterate `segment.words` (`word.start`, `word.end`, `word.word`). The README also documents `vad_filter=True` (Silero VAD).
- Caveats from the repos above:
  - Whisper word times drift by about 0.1–0.6 s on small models (motion-explainer).
  - Whisper hallucinates text over silence (hyperframes).
  - Use `medium` or larger for take-picking QA (paper2video).

**Recommended local pipeline** (synthesis of the sources above; not yet implemented or tested):
1. Kokoro (Python) generates the audio and its predicted token timestamps.
2. faster-whisper `word_timestamps=True` on the generated WAV gives measured times plus an ASR round-trip diff against the script.
3. Reconcile the two by word position, not by text.
4. Write one seconds-based timeline JSON that drives Remotion picture, captions and the audio mix.

---

## Cross-cutting risks
- Most recommendations come from README and docs claims by the repo authors, not from tests we ran. Numbers they quote (drift, thresholds, LUFS) are their claims.
- Skill installers and `npx` launchers execute remote code. Review the code before running anything, per AGENTS.md. The HyperFrames skills fetch and run the latest published CLI on every call.
- Several repos push paid services by default (HeyGen Pro and credits, Fish Audio, ElevenLabs, OpenAI images, Anthropic API mode in lumreels). Each would need explicit user authorization.
- Asset licensing: never reuse media, fonts or brand assets from hyperframes-launches or showcase repos. `references/reference.mp4` stays analysis-only.
