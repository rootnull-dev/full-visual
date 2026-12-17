# Niche — GitHub repo videos

A video about one open-source repository: what it lets the viewer (or their AI assistant) do, shown as if you were using it.
Format reference: `references/library/ig-dgiucn-mfpg` (user-supplied 2026-12-16: "learn in this way to make the video when i give you a github repo").

## Why it goes viral
- "Free + your AI gets a new ability" is a strong promise; the star count is instant proof.
- A numbered list (3 things) tells viewers how long to stay; each item is acted out in a real-looking UI.
- Comment-a-keyword CTA turns viewers into comments (reach) and DMs (the link).

## Inputs to gather from the repo (free, no paid APIs)
- `gh api repos/<owner>/<repo>` → name, description, topics, language, licence, stars, forks, homepage, last push.
- README: install command, the 3 strongest features with concrete examples, whether it runs locally / self-hosts,
  integrations (Claude Code, MCP, Cursor …). Every claim in the script must come from the README, docs or repo data → `sources.json`.
- Star count: say a rounded figure that is true on the day ("over 200,000"); show the exact count on screen.
- Real logos for every product named (`fv logo add`), unaltered.

## Script formula (≈ 50–55 s, ~185–210 words/min)
1. **Hook (0–7 s)**: free repo + the ability it gives + star count. Pick from `hook-styles.md` first.
2. **Pain (7–14 s)**: what goes wrong without it, shown as a pile-up / meter in the familiar UI.
3. **Reveal (14–19 s)**: repo/product name, one-line what it does, shown working once.
4. **"Here are three things it does"** → numbered cards.
5. **Feature 1, 2, 3 (≈ 10 s each)**: each acted out (typed prompt, tree that lights up, table that fills, terminal).
   The third is usually "open source / runs on your laptop / connects to <tool>".
6. **CTA (last 3 s)**: "Comment <KEYWORD> and I'll send you the link" (keyword = the repo's one-word name). Then "Follow Qwiklo".

## Visual recipe (original Qwiklo versions)
- Repo hero card over a blurred wall of repo cards; star counter + rising line (CountUp).
- Dark stage for problems, cream paper world for the product; cut or circle iris only at chapter changes.
- Numbered cards 1-2-3 fan; small chapter tab in the header afterwards.
- Product UIs rebuilt as clean React components (not screen recordings): chat box with typed prompt, log rows with
  checks, sitemap/tree, results table, terminal with the install command, isometric laptop (Three.js) for "run locally".
- Captions: reference preset, top band, keyword box with an italic serif keyword.
- Guide: the brand presenter (not the reference's mascot); handle `@yourhandle` bottom-centre on every frame (brand default).
- Post caption: hook line + 3 features as bullets + "Comment <KEYWORD> and I'll send you the link".

## Voice
- Kokoro **af_heart** at the brand speed (1.15). User compared 8 Kokoro voices against the reference on 2026-12-16 and kept af_heart.
- Pace target ~185–210 wpm; fill pauses with the transitions/SFX layer (the reference has almost no true silence).

## Search terms
- EN: "github repo", "open source ai tool", "claude code mcp", "free alternative"
- Hashtags: #github #opensource #ai #claudecode #developer
