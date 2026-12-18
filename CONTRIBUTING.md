# Contributing

Thanks for wanting to make Full Visual Studio better. Bug reports, example videos, new scene components, voices,
docs fixes and platform testing are all welcome.

## Ground rules

- **Local and free by default.** Nothing may call a paid service unless the user passes `--allow-paid`.
- **No invented facts.** Tests, timings, measurements and citations in code, docs and commit messages must be real.
- **Original or properly licensed assets only.** No footage, audio, artwork or transcripts from other creators.
  New sounds must be original, CC0, public domain or CC BY (see `sound-library/index.json`); record every asset's
  licence in the project's `assets/manifest.json`.
- **Seek-safe animation.** Every frame is a pure function of the frame number: no CSS transitions, timers, wall
  clock, `Math.random` (use `rand(seed)`) or R3F `useFrame` in scene code.
- **Word-pinned timing.** Narration-driven events use word refs (`"w12"`, `"w12.end+0.1"`), never guessed seconds.

## Set up

```bash
git clone https://github.com/rootnull-dev/full-visual.git && cd full-visual && bash install.sh
```

## Before you open a pull request

```bash
npm run typecheck
```
```bash
npm test
```

For anything visual, also render and look at it:

```bash
npm run -s fv -- stage visual-benchmarks && npm run -s fv -- stills visual-benchmarks
```

Attach the stills sheet (`projects/<id>/review/stills/sheet.jpg`) or a short clip to the pull request, and say which
operating system you ran it on.

## Where things live

| You want to… | Look at |
|---|---|
| add a CLI command | `scripts/fv.ts`, helpers in `scripts/lib/` |
| add a scene component | `src/components/`, 3D kit in `src/three/`, examples in `projects/visual-benchmarks/scenes/` |
| change captions | `src/components/captions/`, spec in `references/CAPTION-STYLE.md` |
| change the sound engine | `scripts/lib/audio/` |
| change what the agent does | `skills/<name>/SKILL.md`, then `bash scripts/sync-skills.sh` |
| add a voice provider | `src/providers/tts/` |
| change the workspace UI | `workspace/` (UI) and `scripts/workspace/` (server) |

## The website

`site/index.html` is the whole page. `bash scripts/build-site.sh <dir>` assembles it with fonts and media; run it on
a checkout of the `gh-pages` branch to update the live site. Gallery videos are kept only on
`gh-pages` under `videos/` (720×1280 H.264, a few MB each) so the main branch stays small; their posters are in
`site/posters/`.

## Style

TypeScript, strict. Keep functions small and comment the *why*. Add a unit test in `tests/` for logic that can be
tested without rendering. Keep commits focused; describe what you actually ran and saw.

## Share what you made

Made a video with FV? Open a "Showcase" issue with a link. The best ones get added to the gallery.
