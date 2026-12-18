<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/logo-dark.png">
  <img src="docs/media/logo-light.png" alt="Full Visual Studio" height="72">
</picture>

<h3>Turn a topic into a finished, narrated vertical video. Real 3D, word-synced captions, sound and QA. On your own computer.</h3>

<p>
  <a href="https://github.com/rootnull-dev/full-visual/releases"><img src="https://img.shields.io/github/v/release/rootnull-dev/full-visual?style=flat-square&color=56C98B" alt="Latest release"></a>
  <a href="https://github.com/rootnull-dev/full-visual/actions/workflows/ci.yml"><img src="https://github.com/rootnull-dev/full-visual/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/made%20on-macOS-56C98B?style=flat-square&logo=apple&logoColor=white" alt="Made on macOS">
  <img src="https://img.shields.io/badge/node-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node 20+">
  <img src="https://img.shields.io/badge/python-3.12-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3.12">
  <img src="https://img.shields.io/badge/Remotion-4-0B84F3?style=flat-square" alt="Remotion 4">
  <img src="https://img.shields.io/badge/three.js-3D-000000?style=flat-square&logo=threedotjs&logoColor=white" alt="Three.js">
  <img src="https://img.shields.io/badge/cost-%240%20by%20default-2EA043?style=flat-square" alt="$0 by default">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-555555?style=flat-square" alt="MIT license"></a>
</p>

<p>
  <a href="https://rootnull-dev.github.io/full-visual/"><b>Website</b></a> ·
  <a href="#quick-start"><b>Quick start</b></a> ·
  <a href="#gallery"><b>Gallery</b></a> ·
  <a href="#features"><b>Features</b></a> ·
  <a href="#how-it-works"><b>How it works</b></a> ·
  <a href="#the-workspace"><b>Workspace</b></a> ·
  <a href="#commands"><b>Commands</b></a> ·
  <a href="#safety-and-honesty"><b>Safety</b></a> ·
  <a href="#roadmap"><b>Roadmap</b></a> ·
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

## Gallery

Rendered from this repository exactly as it ships: the built-in presenter, the free local voice, no extra assets.
**[Watch them with sound on the website →](https://rootnull-dev.github.io/full-visual/#gallery)**

<table>
  <tr>
    <td width="25%" valign="top" align="center"><a href="https://rootnull-dev.github.io/full-visual/#gallery"><img src="docs/media/gallery/strix-ai-pentest.gif" width="200" alt="A GitHub repo explained: agents attacking an app"></a><br><b>A GitHub repo, explained</b><br><sub>49 s · <a href="projects/strix-ai-pentest"><code>strix-ai-pentest</code></a></sub></td>
    <td width="25%" valign="top" align="center"><a href="https://rootnull-dev.github.io/full-visual/#gallery"><img src="docs/media/gallery/visual-benchmarks.gif" width="200" alt="A phone exploding into labelled layers in 3D"></a><br><b>Six 3D benchmark scenes</b><br><sub>36 s · <a href="projects/visual-benchmarks"><code>visual-benchmarks</code></a></sub></td>
    <td width="25%" valign="top" align="center"><a href="https://rootnull-dev.github.io/full-visual/#gallery"><img src="docs/media/gallery/demo-noise-canceling.gif" width="200" alt="How noise canceling works, with the presenter"></a><br><b>How noise canceling works</b><br><sub>39 s · <a href="projects/demo-noise-canceling"><code>demo-noise-canceling</code></a></sub></td>
    <td width="25%" valign="top" align="center"><a href="https://rootnull-dev.github.io/full-visual/#gallery"><img src="docs/media/gallery/keyboard-matrix.gif" width="200" alt="A keyboard matrix being scanned"></a><br><b>How a keyboard finds your key</b><br><sub>53 s · <a href="projects/keyboard-matrix"><code>keyboard-matrix</code></a></sub></td>
  </tr>
</table>

Each project folder holds everything that made the video: brief, sources, hooks, script, aligned words, storyboard
and scene code. Measured on these renders: QA 0 fail and 0 warn on all four; −14.1 to −14.2 LUFS; narration in sync
on 155/155, 113/113 and 167/169 words. Each took 45 to 77 seconds to render on an Apple M5.

The Strix reel is a real one: *“This free GitHub repo lets Claude Code hack your app before hackers do”*, about
[usestrix/strix](https://github.com/usestrix/strix), made end to end with FV in the *GitHub repo* format for
[@zeoerdotcom](https://www.instagram.com/zeoerdotcom/).

## Quick start

### Requirements

- macOS (Apple Silicon) is where FV is built and used every day. CI runs typecheck and tests on macOS, Linux and
  Windows and renders stills on Linux; a full voiced video has not been rendered on Linux or Windows yet (on
  Windows, WSL2 is the safer route). See [Platforms](#platforms).
- [Node](https://nodejs.org) 20+, [FFmpeg](https://ffmpeg.org) and [uv](https://docs.astral.sh/uv/) (for Python 3.12).
  On macOS: `brew install node ffmpeg uv`.
- An agent: [Claude Code](https://claude.com/claude-code) or [Codex](https://openai.com/codex). FV's instructions
  for both are in the repo (`CLAUDE.md`, `AGENTS.md`, skills in `.claude/skills/` and `.agents/skills/`).

### Install

```bash
git clone https://github.com/rootnull-dev/full-visual.git && cd full-visual && bash install.sh
```

`install.sh` checks your tools, runs `npm install`, puts Kokoro and faster-whisper in a local `.venv`, and runs
`npm run doctor`. The first voice and alignment also download their model weights once.

### See a render first (no agent needed)

```bash
npm run demo
```

This renders the bundled 12-second example to `projects/benchmark-noise-canceling/out/` with voice, captions, sound
and a QA report, so you know the machine is set up before you involve an agent.

### Make your first video

Open the folder in Claude Code or Codex and ask:

> Make a reel about how passkeys work

or give it a repo: *"Make a video on this GitHub repo: https://github.com/owner/repo"*. In Claude Code you can also
start with `/full-visual`. The agent asks a few intake questions, researches, shows you hooks and a script, and stops
for your approval. After that it runs to the end and hands you:

```text
projects/<id>/out/<id>-final.mp4     1080×1920, 30 fps, H.264/AAC
projects/<id>/out/cover/<id>-cover.png   cover image (1080×1920) + grid-crop check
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
5. **Final.** Render, mix and master, automated QA, a cover image, caption and SRT. Optionally copied to Google Drive for posting
   from your phone.

## The workspace

```bash
npm run workspace
```

Open http://127.0.0.1:4310. It works on the same files as the agent, so you can watch and steer at the same time.

<img src="docs/media/board.png" alt="The live production board: twelve stations from Brief to Post, all done for the Strix reel, with the caption and an activity feed" width="100%">
<sub>The live production board for the showcase reel (<code>/project/&lt;id&gt;/board</code>).</sub>

<img src="docs/media/editor.png" alt="The editor: a project panel, the live preview with transport controls, an inspector, a timeline with a keyframe filmstrip, a scenes list and a dock with an ask-your-agent box" width="100%">
<sub>The editor on the Build step (<code>/project/&lt;id&gt;?step=build</code>), light theme; there is a dark one too.</sub>

- **Steps:** Idea → Script → Voice → Build → Final, with approvals that go stale when something changes.
- **Editor:** preview, timeline with a keyframe filmstrip, scenes list, inspector, undo/redo and keyboard transport
  in one window; an "ask your agent" box queues a change request for Claude Code or Codex.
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
| `cover <id> --title "…" --highlight word` | cover image from a real frame, with headline, plus a 3:4 grid-crop check |
| `logo add <name>` | add a real product logo (free CC0/MIT icon sets) |
| `deliver <id>` | copy video, cover, caption and SRT to Google Drive for desktop |

## Configuration

- **Your brand:** `brands/default.json`: name, colours, caption colours, watermark `handle`, default voice, presenter
  and a `look` (background, line weight, keyword style, drawing style). Or edit it on the workspace Brands page.
- **Presenter:** `nova` is the built-in, code-drawn presenter. Add your own as a sprite character in
  `public/characters/<id>/`, or turn it off with `"presenter": {"enabled": false}`.
- **Voices:** any Kokoro voice (`af_heart`, `af_bella`, `am_michael`, `bf_emma`, `bm_george` …). See
  [Languages](#languages) for non-English voices.
- **Renderer:** `FV_GL=angle|swangle|egl|vulkan` picks Chromium's GL backend. The default is `angle` (GPU) on macOS
  and Windows and `swangle` (software, works without a GPU) on Linux.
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

## Languages

The narration language follows the voice you choose (`fv voice <id> --voice ef_dora`), or `--language <code>` for an
imported recording. Alignment then uses the multilingual Whisper model and captions keep accents and non-Latin letters.

| Language | Example voice | Status |
|---|---|---|
| English (US, UK) | `af_heart`, `bm_george` | used for every example in this repo |
| Spanish | `ef_dora` | tested: voice, alignment (30/30 words) and rendered captions |
| Portuguese | `pf_dora` | tested: voice and alignment (29/29 words) |
| French | `ff_siwis` | tested: voice and alignment (26/26 words, elisions like *l'onde* handled) |
| Italian | `if_sara` | tested: voice and alignment (23/23 words) |
| Hindi | `hf_alpha` | tested: voice, alignment (26/26 words) and captions, using a system Devanagari font on macOS |
| Japanese, Chinese | | not supported yet: word captions need spaces between words |

Tests were one short paragraph per language, not a full production. The pronunciation check (`fv pronounce`) and the
hook-scoring tools only understand English; in other languages the voice reads words by its own rules.

## Platforms

| | Status |
|---|---|
| macOS (Apple Silicon) | built and used daily; every example here was rendered on it |
| Linux | CI: typecheck, tests, storyboard validation, stills and a cover image with software GL (`FV_GL=swangle`, no GPU). Voice + full render: weekly e2e job, not run yet |
| Windows | CI: typecheck and tests. Rendering not tried yet; WSL2 is the safer route |

CI runs on every push to `main` ([workflow](.github/workflows/ci.yml)).

## Limitations

- Vertical 1080×1920 only. 16:9 and 1:1 layouts are not built yet.
- Rendering uses the GPU where it can. On a machine without one it falls back to software GL, which is slower.
- The first voice and alignment download their models once (a few hundred MB).
- The agent does the creative work, so results depend on the model you use.
- Full voiced renders have only been run on macOS; Linux renders stills in CI, Windows only runs the tests.

## Roadmap

- [ ] 16:9 and 1:1 layouts from the same storyboard
- [ ] Japanese and Chinese captions
- [ ] A Docker image for Linux servers
- [ ] More presenters and brand starter packs
- [ ] A `fv doctor --fix` that repairs common setup problems
- [x] CI on macOS, Linux and Windows, with a render smoke test

Want one of these sooner, or something else? Open an
[issue](https://github.com/rootnull-dev/full-visual/issues/new/choose). Changes are listed in
[CHANGELOG.md](CHANGELOG.md).

## Where FV fits

| If you want… | Use |
|---|---|
| stock clips with a voice and subtitles, in bulk | a template generator; FV is slower and more deliberate |
| a video framework to code against by hand | Remotion directly; FV is built on it |
| an agent that researches, explains a mechanism in real 3D, times everything to the words and measures the result | FV |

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

Reels/Shorts/TikTok come first. The compositions are 1080×1920 today; other aspect ratios are on the roadmap.
</details>

<details>
<summary><b>Can it make videos in my language?</b></summary>

Spanish, Portuguese, French, Italian and Hindi voices were tested for voice and word alignment; see
[Languages](#languages). For any other language, record the narration yourself and import it with
`fv voice <id> --provider import --file take.wav --language <code>`.
</details>

<details>
<summary><b>How do I get help or share what I made?</b></summary>

Open an [issue](https://github.com/rootnull-dev/full-visual/issues/new/choose): there are forms for bugs, ideas and
showcase videos. Contributions are welcome; start with [CONTRIBUTING.md](CONTRIBUTING.md).
</details>

## Project layout

```text
scripts/fv.ts          the CLI (scripts/lib: pipeline, audio engine, QA, delivery…)
src/                   Remotion compositions, captions, presenter, 3D kit (src/three), components
workspace/             the local web app
site/                  the website (GitHub Pages; build with scripts/build-site.sh)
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
in `PROGRESS.md`. Contribution rules are in [CONTRIBUTING.md](CONTRIBUTING.md); to report a vulnerability see
[SECURITY.md](SECURITY.md).

## Credits and license

FV is released under the [MIT license](LICENSE). It is built on [Remotion](https://www.remotion.dev),
[Three.js](https://threejs.org), [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) and
[faster-whisper](https://github.com/SYSTRAN/faster-whisper). Fonts are OFL, sounds are original or CC0/CC BY, and
logos come from CC0/MIT icon sets; brand marks belong to their owners. Details: [THIRD_PARTY.md](THIRD_PARTY.md).
