---
name: fv-viral-research
description: Use before writing hooks or a script for any Full Visual Studio reel, and whenever the user asks for topic ideas, "what's going viral", to model a video, or to analyse a video or account — find short videos that already went viral on the topic (free yt-dlp search of YouTube Shorts, hashtags, channels, TikTok), rank them by views against a per-language threshold, transcribe 3–5 winners and write their hook, pace and structure into references.md so the script is modelled on proof, not guesses.
---
# fv-viral-research — research what already went viral, then write

Method copied from the Viral Shorts Machine's research flow (see `PROGRESS.md`, 2026-12-14). One rule above all:
**no script without real viral references** — at least 3 short videos with links and view counts, found in this session
and shown to the user. Never invent views, links, channels or hooks.

## Tools (`npm run -s fv -- viral …`, free, yt-dlp metadata; folder `R = research/viral/<YYYY-MM-DD>-<slug>/`, git-ignored)
| What | Command |
|---|---|
| Shorts on a topic (most-viewed + relevance, < 4 min, "q" and "q #shorts") | `viral search "<query>" --n 30 --out R/topic-1.json` (`--tags a,b` adds hashtag pages, `--max-dur 90`) |
| Trending Shorts for a hashtag (views looked up) | `viral hashtag <tag> --n 40 --out R/tag.json` |
| A channel's Shorts + **×median** outlier multiple | `viral channel <youtube-url> --n 60 --out R/channel.json` |
| A TikTok profile (+ ×median) | `viral tiktok <profile-url> --n 60 --out R/tiktok.json` |
| Merge + keep the viral ones | `viral top R/topic-*.json R/tag.json --k 5 --lang en --out R/top.json` (or `--min-views N`) |
| Transcribe + measure one reference | `viral ref <url> --dir R/ref1` → `meta.json`, `transcript.json`, `analysis.json` (words/s, 0–3 s hook, blocks split at 0.6 s pauses) |
| Measure a transcript you already have | `viral analyze <transcript.json|words.json>` |

`ref` downloads one audio track for local analysis only — ask the user once per research run before the first `ref`
("I'll download the audio of these N shorts to transcribe them; it stays local"). Search/top/hashtag/channel read
public metadata only.

**Viral thresholds** (minimum views, by script language): EN 300K · PT 100K · ES 150K · FR 100K · NL 30K · PL 50K ·
other 50K. A small niche or rare topic: lower to 30K and **say so**. Instagram search/profiles need a login and do not
work; a single Reel link works with `ref` (no views) — for an Instagram creator, find the same creator on
YouTube/TikTok.

**Filter before choosing.** Topic and hashtag searches mix in off-format hits (memes, music, sport, kids' cartoons,
long talks): keep only **narrated explainer-style shorts on the same subject**. A niche's reference channels
(`viral channel`) usually give the best models; universal topics have far bigger references in English.

## Routines
**A. Suggest topics** (the user picked "Suggest topics" at intake)
1. `search`/`hashtag` with the niche's search terms and proven topics (`references/knowledge/niches/<niche>.md`);
   check the latest Shorts of its reference channels (`channel`, sort by the ×median multiple).
2. Group hits by subject; choose 5 topics, each with proof (a video with lots of views, ideally recent) that the user
   has not made yet (check `projects/`).
3. Show: topic · hook angle · proof (link + views). **The user chooses** — never pick for them.

**B. Research a topic** (required before hooks and script, every reel)
1. `search` with 2–3 queries (the topic, niche term + topic, the English phrasing) → `top --lang <lang>`.
2. Take the 3–5 biggest of the same format. Fewer than 3: try `hashtag` and the niche's reference channels; then lower
   the threshold and say so.
3. `ref` on each → write `projects/<id>/references.md` (or `R/references.md` before the project exists), one block per
   reference: title · link · views · length · words/s · **hook (≤ 15 words)** · structure in timed blocks · turning
   points · ending · CTA · why it works. Never paste a full transcript into the script or the library.
4. **Summary for the script**: what the 3+ have in common — hook type, pace (words/s), length, number and spacing of
   turning points, ending. `fv-scriptwriting` uses it (target words/s and length from the references, hook pattern
   from `references/knowledge/hook-styles.md` matched to what won).
5. Facts in the script still come from `fv-research` (sources.json). A viral video is a model for structure, never a
   factual source.

**C. Model a video** (the user sent a link)
1. `ref <url> --dir R/model` → analysis: hook, timed structure, pace, turning points, ending, CTA, strengths, what to
   improve (the niche's "mistakes that kill the video").
2. Offer: same structure, **different topic or angle** — never the same story in new words.

**D. Analyse an account** (the user's or a competitor's)
1. `channel`/`tiktok` (Instagram: its YouTube/TikTok mirror, or individual reel links).
2. `top --k 5` by views and by ×median → `ref` the 5 → what the winners share vs what the weak ones share.
3. The user's own account: save the summary in `references/knowledge/my-account.md` for later scripts.

**No internet or no results**: use the "Analysed references" in `references/knowledge/niches/<niche>.md` (3+) and tell
the user: "I couldn't research live, so this is modelled on the niche library."

## Niche playbooks (`references/knowledge/niches/<niche>.md`, template `_TEMPLATE.md`)
Sections: why it goes viral · script formula · hooks · proven topics · search terms (per language + hashtags) ·
reference channels · analysed references (title — channel — views — link — length, words/s, short hook, structure;
dated) · caption + hashtags · mistakes that kill the video. After each researched reel, append the references that
were real winners (structure + short hook only) so the library grows.

## Rules
- Never claim views, dates or links that the tool did not return; `views: null` stays unknown.
- No copying: keep a reference's structure, a hook of at most 15 words, link and views — not its text.
- Reference audio and transcripts are analysis input only; never put them in a video.
- Topic choice is the user's call. Offer proof-backed options; do not decide.
