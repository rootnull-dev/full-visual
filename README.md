<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/logo-dark.png">
  <img src="docs/media/logo-light.png" alt="Full Visual Studio" height="72">
</picture>

<h3>Turn a topic into a finished, narrated vertical video. Real 3D, word-synced captions, sound and QA. On your own computer.</h3>

<p>
  <img src="https://img.shields.io/badge/tested%20on-macOS-56C98B?style=flat-square&logo=apple&logoColor=white" alt="Tested on macOS">
  <img src="https://img.shields.io/badge/node-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node 20+">
  <img src="https://img.shields.io/badge/python-3.12-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.12">
  <img src="https://img.shields.io/badge/Remotion-4-0B84F3?style=flat-square" alt="Remotion 4">
  <img src="https://img.shields.io/badge/three.js-3D-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js">
  <img src="https://img.shields.io/badge/cost-%240%20by%20default-2EA043?style=flat-square" alt="$0 by default">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-555555?style=flat-square" alt="MIT license"></a>
</p>

<p>
  <a href="#quick-start"><b>Quick start</b></a> ·
  <a href="#showcase"><b>Showcase</b></a> ·
  <a href="#features"><b>Features</b></a> ·
  <a href="#how-it-works"><b>How it works</b></a> ·
  <a href="#the-workspace"><b>Workspace</b></a> ·
  <a href="#commands"><b>Commands</b></a> ·
  <a href="#safety-and-honesty"><b>Safety</b></a> ·
  <a href="#faq"><b>FAQ</b></a> ·
  <a href="docs/HANDBOOK.md"><b>Handbook</b></a>
</p>

<br>

<img src="docs/media/hero.png" alt="Five 1080×1920 frames made with Full Visual Studio: a keyboard-matrix diagram with the presenter, a 3D exploded phone, 3D headphones with the presenter, a 3D battery cutaway with a live chart, and a GitHub-repo reel" width="100%">
<sub>Real frames rendered by Full Visual Studio. Every pixel is code: React, SVG and Three.js.</sub>

</div>

<br>

Full Visual Studio (FV) is a local video production system for **Instagram Reels, YouTube Shorts and TikTok**
(1080×1920). You give an AI coding agent, **Claude Code** or **Codex**, a topic or a GitHub repo. It researches it,
writes a hook and script, waits for your approval, then voices, animates, mixes, renders and checks the video, and
writes the caption.

The narration is real speech aligned to every word. Each animation, caption, camera move, presenter pose and sound
effect is pinned to a word, so the picture always lands on what is being said. Physical things (devices, parts,
mechanisms) are built in **real 3D**; data, UI and diagrams are drawn in vector. A QA pass measures loudness, sync and
caption contrast before you ever see the file.

The default voice (Kokoro), alignment (faster-whisper), sound effects and rendering all run **on your machine for
free**. Paid voices are optional, and never used without an explicit `--allow-paid` flag. Nothing is ever posted for you.

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/media/icons/timing.svg" width="28" height="28" alt=""><br>
      <b>Word-pinned timing</b><br>
      Events, camera keys, captions and sounds are tied to word ids (<code>"w12"</code>,
      <code>"w12.end+0.1"</code>) from real alignment. Change the voice and everything follows.
    </td>
    <td width="50%" valign="top">
      <img src="docs/media/icons/cube.svg" width="28" height="28" alt=""><br>
      <b>Real 3D, in code</b><br>
      A Three.js kit with PBR materials, image lighting, contact shadows, exploded views, cutaways, particles and
      callouts that track 3D points. Blender only for volumetrics and simulations.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/media/icons/research.svg" width="28" height="28" alt=""><br>
      <b>Research and hooks</b><br>
      Every claim is sourced in <code>sources.json</code>. <code>fv viral</code> finds short videos that already went
      viral on your topic (free public metadata), and hooks are scored before you pick one.
    </td>
    <td valign="top">
      <img src="docs/media/icons/captions.svg" width="28" height="28" alt=""><br>
      <b>Captions that read</b><br>
      Phrase-by-phrase captions with keyword highlights, light/dark aware colours and a contrast check.
      Exported as SRT too.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/media/icons/sound.svg" width="28" height="28" alt=""><br>
      <b>Sound design engine</b><br>
      Event-driven SFX on visual beats, a licence-checked sound library, voice ducking and a −14 LUFS / −1 dBTP
      master. Remix the sound without re-rendering.
    </td>
    <td valign="top">
      <img src="docs/media/icons/qa.svg" width="28" height="28" alt=""><br>
      <b>Automated QA</b><br>
      Loudness, true peak, clipping, caption/voice sync, caption contrast and frame checks, written to a report
      with contact sheets. Measurements, not made-up scores.
    </td>
  </tr>
  <tr>
    <td valign="top">
      <img src="docs/media/icons/workspace.svg" width="28" height="28" alt=""><br>
      <b>Visual workspace</b><br>
      A local web app to follow and steer production: approve the script, edit scene text and colours, drag
      overlays, retime events on a word-snapped timeline, and watch a live production board.
    </td>
    <td valign="top">
      <img src="docs/media/icons/local.svg" width="28" height="28" alt=""><br>
      <b>Local, portable, yours</b><br>
      Every step is a plain file in <code>projects/&lt;id&gt;/</code>, so work is restartable and identical from
      Claude Code or Codex. Brands, voices and presenters are yours to set.
    </td>
  </tr>
</table>

## Showcase

<table>
  <tr>
    <td width="300" valign="top"><img src="docs/media/strix-preview.gif" width="270" alt="The first seconds of the Strix reel: a GitHub repo card, star count and an app under attack"></td>
    <td valign="top">
      <b>“This free GitHub repo lets Claude Code hack your app before hackers do”</b><br><br>
      A 49 s reel about <a href="https://github.com/usestrix/strix">usestrix/strix</a>, made end to end with FV in the
      <i>GitHub repo</i> format: repo card and star count hook, the pain, the reveal, three numbered features acted
      out in UI and 3D, and a comment-keyword call to action. Made for
      <a href="https://www.instagram.com/zeoerdotcom/">@zeoerdotcom</a>.<br><br>
      Final QA: 0 fail, 0 warn · −14.1 LUFS · −1.4 dBTP · 155/155 words in sync (p95 20 ms).<br><br>
      Everything that made it is in <a href="projects/strix-ai-pentest"><code>projects/strix-ai-pentest</code></a>:
      brief, sources, research ledger, hooks, script, aligned words, storyboard and scene code.
      More examples: <code>visual-benchmarks</code> (six 3D benchmark scenes), <code>demo-noise-canceling</code>,
      <code>keyboard-matrix</code>.
    </td>
  </tr>
</table>

## Quick start

### Requirements

- macOS (tested). Linux should work but is untested; on Windows use WSL2 (untested).
- [Node](https://nodejs.org) 20+, [FFmpeg](https://ffmpeg.org) and [uv](https://docs.astral.sh/uv/) (for Python 3.12).
  On macOS: `brew install node ffmpeg uv`.
- An agent: [Claude Code](https://claude.com/claude-code) or [Codex](https://openai.com/codex). FV's instructions
  for both are in the repo (`CLAUDE.md`, `AGENTS.md`, skills in `.claude/skills/` and `.agents/skills/`).

### Install

```bash
git clone https://github.com/rootnull-dev/full-visual.git
```
```bash
cd full-visual && bash install.sh
```

`install.sh` checks your tools, runs `npm install`, puts Kokoro and faster-whisper in a local `.venv`, and runs
`npm run doctor`. The first voice and alignment also download their model weights once.

### Make your first video

Open the folder in Claude Code or Codex and ask:

> Make a reel about how passkeys work

or give it a repo: *"Make a video on this GitHub repo: https://github.com/owner/repo"*. In Claude Code you can also
start with `/full-visual`. The agent asks a few intake questions, researches, shows you hooks and a script, and stops
for your approval. After that it runs to the end and hands you:

```text
projects/<id>/out/<id>-final.mp4     1080×1920, 30 fps, H.264/AAC
projects/<id>/out/<id>.srt           captions
projects/<id>/post.md                caption + hashtags
projects/<id>/review/qa-report.md    measured QA
```

Full walkthrough, rebranding and troubleshooting: **[GETTING-STARTED.md](GETTING-STARTED.md)**.

## How it works

<img src="docs/media/pipeline.png" alt="Idea → Script (you approve) → Voice → Build → Final" width="100%">

1. **Idea.** Intake questions, free web research with every claim sourced, viral reference videos, scored hooks.
2. **Script.** Hook, stake, body, payoff and loop, with a de-AI pass. **You approve it** (the only required stop).
3. **Voice.** Names and brands the voice might misread are flagged and you choose how each is said. Then Kokoro (or your
   own recording) and word-level alignment.
4. **Build.** A storyboard where every scene says what the viewer sees, what changes and why, pinned to words;
   React and Three.js scenes; captions; a sound plan; stills the agent inspects and fixes.
5. **Final.** Render, mix and master, automated QA, caption and SRT. Optionally copied to Google Drive for posting
   from your phone.

## The workspace

```bash
npm run workspace
```

Open http://127.0.0.1:4310. It works on the same files as the agent, so you can watch and steer at the same time.

<img src="docs/media/board.png" alt="The live production board: twelve stations from Brief to Post, all done for the Strix reel, with the caption and an activity feed" width="100%">
<sub>The live production board for the showcase reel (<code>/project/&lt;id&gt;/board</code>).</sub>

- **Steps:** Idea → Script → Voice → Build → Final, with approvals that go stale when something changes.
- **Live preview** in the browser (no render needed), keyframes per scene, a word-snapped timeline.
- **Inspector:** scene text, colours, overlays, camera and presenter keys, captions and audio.
- **Requests:** queue changes for the agent; the workspace never calls a model or a paid API itself.
- **Brands:** colours, caption style, watermark handle, default voice and presenter, with a live preview.

## Commands

The agent runs these for you. All of them are `npm run -s fv -- <command>`; run it with no command for the full list.

| Command | What it does |
|---|---|
| `new <id> --title "…"` | start a project in `projects/<id>/` |
| `viral search "<topic>"` | find short videos that already went viral on a topic |
| `pronounce <id>` | flag words the voice may misread; `--sample W --say "…" --play` to hear one |
| `voice <id> --provider kokoro --voice af_heart` | generate the narration locally (or `--provider import --file take.wav`) |
| `align <id>` | word-level timing → `words.json` |
| `validate <id> --strict` | check the storyboard |
| `stage <id>` · `stills <id>` | prepare the timeline · render review stills |
| `render <id> --quality final` | render, mix, master and run QA |
| `audio remix <id> --from storyboard --replace` | redo only the sound, no re-render |
| `srt <id>` | export captions |
| `logo add <name>` | add a real product logo (free CC0/MIT icon sets) |
| `deliver <id>` | copy video, cover, caption and SRT to Google Drive for desktop |

## Configuration

- **Your brand:** `brands/default.json`: name, colours, caption colours, watermark `handle`, default voice, presenter
  and a `look` (background, line weight, keyword style, drawing style). Or edit it on the workspace Brands page.
- **Presenter:** `nova` is the built-in, code-drawn presenter. Add your own as a sprite character in
  `public/characters/<id>/`, or turn it off with `"presenter": {"enabled": false}`.
- **Voices:** any Kokoro voice (`af_heart`, `af_bella`, `am_michael`, `bf_emma`, `bm_george` …), US or UK English.
- **Paid voices (optional):** copy `.env.example` to `.env` and add ElevenLabs, OpenAI or Fish Audio keys.
  Calls show a cost estimate and need `--allow-paid`.
- **Delivery:** `FV_DELIVER_DIR=/any/folder` or Google Drive for desktop (found automatically on macOS; Windows drive letters are checked too, untested);
  `FV_AUTO_DELIVER=0` turns auto-delivery off.

## Safety and honesty

- **No surprise costs.** Local by default. Paid providers need a key in `.env` *and* `--allow-paid` on that call, and
  every paid call is logged.
- **Sourced claims.** Facts in the script and on screen trace back to `sources.json`. The agent is told never to
  invent numbers, quotes, timestamps or test results.
- **Never posts.** There is no publishing integration: you get files and decide.
- **Reference videos are for study.** `fv ref-ingest` keeps frames, audio and transcripts in git-ignored `raw/`
  folders; only written analysis is kept, and nothing from a reference appears in your videos.
- **Real logos, unaltered,** only to identify a product the narration names.

## Limitations

- Tested on macOS (Apple Silicon). Linux and Windows/WSL2 have not been tested yet.
- The free voice is Kokoro: English (US/UK) only. Bring your own recording for other languages.
- Rendering is CPU/GPU heavy: expect a full reel to take minutes, not seconds.
- Covers are made by hand for now (there is no `fv cover` command yet).
- The agent does the creative work, so results depend on the model you use.

## FAQ

<details>
<summary><b>Do I need to pay for anything?</b></summary>

No. Voice, alignment, sound, rendering and QA run locally for free. You need an AI coding agent (Claude Code or Codex),
which has its own plan. Paid voices are optional.
</details>

<details>
<summary><b>Can I use my own voice?</b></summary>

Yes: record the script and run `fv voice <id> --provider import --file take.wav`, then `fv align <id>`. Everything
re-times to your words.
</details>

<details>
<summary><b>Can I use it for client or company work?</b></summary>

FV's own code is MIT. It renders with [Remotion](https://www.remotion.dev/license), which is free for individuals,
non-profits and companies of up to 3 people; larger companies need a Remotion company licence. Other third-party
licences are listed in [THIRD_PARTY.md](THIRD_PARTY.md).
</details>

<details>
<summary><b>Does it work without an agent?</b></summary>

The pipeline is a normal CLI, so you can write `script.md`, `storyboard.json` and scene components yourself and run the
commands by hand. See the [handbook](docs/HANDBOOK.md). The agent skills just do that work for you.
</details>

<details>
<summary><b>Why vertical only?</b></summary>

Reels/Shorts/TikTok come first. The compositions are 1080×1920 today; other aspect ratios are not built yet.
</details>

## Project layout

```text
scripts/fv.ts          the CLI (scripts/lib: pipeline, audio engine, QA, delivery…)
src/                   Remotion compositions, captions, presenter, 3D kit (src/three), components
workspace/             the local web app
skills/                agent skills (mirrored to .claude/skills and .agents/skills)
references/            caption style, design rules, learned techniques, hook styles, niche playbooks
projects/<id>/         one video: brief → research → script → words → storyboard → scenes → out/
tools/python/          Kokoro TTS, alignment, SFX synthesis, frame QA
```

## Development

```bash
npm run typecheck
```
```bash
npm test
```

Edit skills in `skills/<name>/SKILL.md`, then `bash scripts/sync-skills.sh`. Record what you ran and the real results
in `PROGRESS.md`.

## Credits and license

FV is released under the [MIT license](LICENSE). It is built on [Remotion](https://www.remotion.dev),
[Three.js](https://threejs.org), [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) and
[faster-whisper](https://github.com/SYSTRAN/faster-whisper). Fonts are OFL, sounds are original or CC0/CC BY, and
logos come from CC0/MIT icon sets; brand marks belong to their owners. Details: [THIRD_PARTY.md](THIRD_PARTY.md).
