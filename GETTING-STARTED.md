# Getting started

Full Visual Studio (FV) makes original, narrated vertical videos (1080×1920 Reels / Shorts / TikToks) on your own
computer. You talk to an AI coding agent (Claude Code or Codex) and it runs the pipeline: research → hook → script →
voice → storyboard → animated scenes → render → QA → caption. Everything runs locally and is free; paid voices are
optional and never used unless you pass `--allow-paid`.

Built and used daily on macOS (Apple Silicon). CI runs the tests on macOS, Linux and Windows and renders stills on
Linux; a full voiced video has only been rendered on macOS so far. On Windows, WSL2 is the safer route.

---

## 1. Install the tools (one time)

You need **Node 20+**, **FFmpeg** and **uv** (it installs Python 3.12 for the voice tools), plus **git**.
With [Homebrew](https://brew.sh) on macOS:

```bash
brew install node ffmpeg uv git
```

On Debian/Ubuntu: `sudo apt install ffmpeg git`, Node from https://nodejs.org, uv from https://docs.astral.sh/uv/.

Optional extras:

| Tool | Used for | Install |
|---|---|---|
| `yt-dlp` | `fv viral …` (finding viral reference videos from free public metadata) | `brew install yt-dlp` |
| GitHub CLI `gh` | the "make a video about this GitHub repo" format reads repo stats | `brew install gh`, then `gh auth login` |
| Blender 4+ | only for volumetrics/simulations (`fv blender`); most videos never need it | blender.org |
| Google Drive for desktop | auto-copy finished videos to Drive so you can post from your phone | google.com/drive/download |

And an agent: **Claude Code** (CLI, or the Claude desktop app's Code tab) or **Codex**. The project instructions for
both are already in the repo (`CLAUDE.md`, `AGENTS.md`, `.claude/skills/`, `.agents/skills/`).

## 2. Get the code and install

```bash
git clone https://github.com/rootnull-dev/full-visual.git
```
```bash
cd full-visual && bash install.sh
```

`install.sh` checks the tools above, runs `npm install`, creates a local `.venv` with Kokoro (the free voice) and
faster-whisper (word timing), and runs `npm run doctor`. The Python step downloads PyTorch, so it takes a while; the
first voice and first alignment also download their model weights once.

`doctor` should show ✔ for node, ffmpeg, ffprobe, remotion, python venv, faster-whisper, kokoro and fonts. To check
the code itself:

```bash
npm run typecheck && npm test
```

Prefer doing it by hand? `npm install`, then `npm run -s fv -- setup-python`, then `npm run doctor`.

## 3. Install the Remotion agent skills (optional, one time)

These help the agent write Remotion code. They come from Remotion's own repository (no licence file there, so they are
not bundled here):

```bash
DISABLE_TELEMETRY=1 npx skills add remotion-dev/skills --skill '*' -a claude-code -a codex -y --copy
```

## 4. Make it yours

1. **Brand:** edit `brands/default.json`, or run `npm run workspace` and open **Brands**:
   - `name`: your channel name (also the Drive folder name, "<name> Reels"),
   - `handle`: add `{"text": "@yourhandle", "position": "bottom-center"}` for a watermark on every video,
   - `colors` / `captions`: your colours; `look`: background, line weight, keyword style, drawing style.
2. **Presenter:** `nova` is the built-in, code-drawn presenter. Use your own character by adding a sprite sheet in
   `public/characters/<name>/` (see `tools/python/cut_sprites.py`), or set `"presenter": {"enabled": false}`.
3. **Voice:** the default is Kokoro `af_heart`. The workspace **Brands** page plays samples of the local Kokoro
   voices and saves your pick as the brand's default voice.
4. **Pronunciations:** when a script has names or brands the voice might misread, FV asks you how to say each one and
   remembers the answer in `references/knowledge/pronunciations.json`.

## 5. Make a video

Open the folder in Claude Code (or Codex) and ask, for example:

- "Make a reel about how passkeys work"
- "Make a video on this GitHub repo: https://github.com/owner/repo" (uses the GitHub-repo format)
- `/full-visual` in Claude Code to start the full guided flow

The agent will:

1. ask a few intake questions (topic, audience, call to action, length, hook style),
2. research (free web search; every claim gets a source in `sources.json`),
3. write hooks and a script, then **stop and wait for you to approve the script** (the only required stop),
4. ask how to pronounce any names or brands it isn't sure about,
5. then run to the end: voice, alignment, storyboard, scenes, stills, render, QA and caption.

You get `projects/<id>/out/<id>-final.mp4`, the SRT captions, `post.md` (caption + hashtags) and
`review/qa-report.md`. Nothing is posted for you.

### Watch it live

```bash
npm run workspace
```

Open http://127.0.0.1:4310 to follow every step (Idea → Script → Voice → Build → Final), approve the script, edit
scene text and colours, queue change requests, and open the live production board at `/project/<id>/board`.

## 6. Try an example first

The repo includes finished projects (their renders are not in git). Re-render one to check your setup:

```bash
npm run -s fv -- stage strix-ai-pentest
```
```bash
npm run -s fv -- render strix-ai-pentest --quality draft
```

The video appears in `projects/strix-ai-pentest/out/`. Other examples: `visual-benchmarks` (six 3D scenes),
`demo-noise-canceling`, `keyboard-matrix`. (`cassette-exploded` needs Blender and a CC0 model download.)

## 7. Everyday commands (the agent runs these for you)

All commands are `npm run -s fv -- <command>`; run it with no command for the full list.

| Command | What it does |
|---|---|
| `new <id> --title "…"` | start a project in `projects/<id>/` |
| `pronounce <id>` | flag words the voice may misread; `--sample W --say "…" --play` to hear one |
| `voice <id> --provider kokoro --voice af_heart --speed 1.1` | generate the narration (free, local) |
| `align <id>` | word-level timing → `words.json` |
| `validate <id> --strict` | check the storyboard (0 errors / 0 warnings) |
| `stage <id>` then `stills <id>` | prepare + render review stills |
| `render <id> --quality final` | render the MP4 (sound mix + QA run automatically) |
| `audio remix <id> --from storyboard --replace` | redo only the sound, no re-render |
| `srt <id>` | export captions |
| `cover <id> --title "…" --highlight word` | make the cover image from a real frame (plus a grid-crop check) |
| `deliver <id>` | copy the video, cover, caption and SRT to Google Drive |
| `logo add <name>` | add a real app/company logo (free CC0/MIT icon sets) |
| `viral search "<topic>"` | find short videos that already went viral on a topic |

## 8. Optional: auto-copy finished videos to Google Drive

Install Google Drive for desktop and sign in, then check that FV finds it:

```bash
npm run -s fv -- deliver --where
```

From then on every finished video is copied to `My Drive/<brand name> Reels/<date> <title>/` (video, cover, caption,
SRT). Turn it off with `FV_AUTO_DELIVER=0`; send it anywhere else with `FV_DELIVER_DIR=/some/folder`.

## 9. Optional: Instagram writing tools

The agent can also use the free, MIT-licensed `ig-*` skills (hook scoring, beat sheets, caption checks) from
https://github.com/Jakeschincariol/instagram-agent-skill. Follow its README to install them into `~/.claude/skills/`
(Claude Code) or `~/.agents/skills/` (Codex). Without them the agent applies the same rules by hand.

## 10. Optional: paid voices

Copy `.env.example` to `.env` and fill in only the providers you want (ElevenLabs, OpenAI, Fish Audio). `.env` is
git-ignored: never commit it or paste keys into chat. Paid calls only happen with `--allow-paid`, after the agent asks.

---

## Rules worth knowing

- **Remotion licence:** free for individuals, non-profits and companies of up to 3 people; bigger companies need a
  Remotion company licence (https://www.remotion.dev/license). Other licences: [THIRD_PARTY.md](THIRD_PARTY.md).
- **Reference videos are for study only.** Anything you ingest with `fv ref-ingest` stays in git-ignored `raw/` folders;
  never put other creators' footage, audio or artwork in your videos.
- **Real logos** are shown unaltered, only to identify the product being talked about.
- **Don't commit** `.env`, `out/`, `cache/` or downloaded research media; `.gitignore` already handles them.
- **Editing skills:** change `skills/<name>/SKILL.md`, then run `bash scripts/sync-skills.sh`.

## Where to look

| File | What's in it |
|---|---|
| [README.md](README.md) | overview, features, showcase |
| [docs/HANDBOOK.md](docs/HANDBOOK.md) | every step by hand, the workspace, reference library, providers, styles, layout |
| `skills/full-visual/SKILL.md` | the full production pipeline the agent follows |
| `references/knowledge/hook-styles.md` | hook styles to choose from |
| `references/knowledge/niches/` | playbooks (cybersecurity, GitHub-repo videos) |
| `references/library/TECHNIQUES.md` | learned visual techniques (`fv ref-search <words>`) |

## Troubleshooting

- `doctor` says python venv missing → `npm run -s fv -- setup-python`.
- `fv voice` refuses → answer the flagged words with `fv pronounce <id>` first.
- Typecheck can't find `public/_projects/…/resolved.json` → `npm run -s fv -- registry` (`npm install` runs it for you).
- Render has no sound or a gap → `npm run -s fv -- audio remix <id> --from storyboard --replace`.
- Workspace won't open → something else uses port 4310: `FV_WORKSPACE_PORT=4311 npm run workspace`.
- `fv deliver` finds no Drive → Google Drive for desktop isn't installed or signed in; use `--dir <folder>`.
