---
name: fv-research
description: Use when a Full Visual Studio project needs its brief filled in and its factual claims researched and cited — writing projects/<id>/brief.md, sources.json and research.md before hooks or script are written, or when a script edit introduces a new factual claim that must be traced to a source.
---
# fv-research — brief, sources and claim table

Research is agent-driven: there is no `fv` command that searches or writes research. You produce three files by hand;
the CLI only scaffolds them. Worked example: `projects/benchmark-noise-canceling/{brief.md,sources.json,research.md}`.

## Inputs
- The user's topic, URL, transcript or audio recording, audience and target length.
- A project folder. If none exists:
  ```bash
  npm run -s fv -- new <id> --title "Human title"     # copies templates/project → projects/<id>
  ```
  `<id>` must match `^[a-z0-9-]+$` and is also the storyboard `id`.

## Outputs
| File | Shape |
|---|---|
| `brief.md` | Topic, audience (what they already know), format (1080x1920 · 30 fps · target s), one-sentence core message, style preset, brand, voice, constraints / do-not-say, call to action |
| `sources.json` | `{ "sources": [ { "id": "s1", "title", "publisher", "url", "accessed": "YYYY-MM-DD", "used_for": ["claim it supports", …] } ] }` |
| `research.md` | Table: `# · Claim (as narrated / shown) · Source id(s) · Confidence · Notes`, then a paragraph listing accepted simplifications and claims deliberately NOT made |

## Procedure
1. Fill `brief.md` from the user's request. Ask only for what blocks work (audience, length, do-not-say). Do not
   invent a call to action or brand claims.
2. List every claim the video will state or *show* (a number on a chart, a labelled part in a cutaway, a UI that
   implies a product behaves a certain way). Visual claims count.
3. For each claim, find a source you actually opened and read. Prefer primary sources (standards, papers, official
   docs, vendor documentation) and use encyclopedias for general mechanisms. Record:
   - `accessed` = the real date you read it, never a guessed date.
   - `used_for` = the specific statement the source supports, in your words.
4. Write the claim table. Confidence: `high` (stated directly in the source), `medium` (implied / needs
   simplification), `low` (contested or only one weak source — rewrite or drop the claim).
5. Write the simplifications paragraph: what the animation idealises (e.g. "perfect cancellation shown visually;
   real ANC is partial") and which numeric claims are intentionally omitted.
6. Hand off to `fv-scriptwriting`. Every sentence in `script.md` that asserts a fact must map to a row here.

## Rules
- **Never invent citations, URLs, titles, quotes, dates or numbers.** If you cannot reach a source (no network, paywall),
  write the claim with Source id `UNVERIFIED`, tell the user, and do not let it into the final script until it is
  sourced or removed.
- If the user supplies a document or transcript, cite it as a source (`"publisher": "user-supplied"`, `url` = relative
  file path) and say so in the brief.
- A URL in a page you read is not a source until you open it yourself.
- Keep numbers exactly as the source states them, with units and the year/context they apply to.
- Do not use paid search or data APIs without explicit user authorization. Keys live only in the ignored `.env`;
  never print or commit them.
- Do not copy long passages: summarise in your own words; quotes under 15 words and attributed.
- `references/reference.mp4` is a style reference only — it is never a factual source for a new topic.

## Checklist
- [ ] `brief.md` has audience, target length, one-sentence core message and constraints.
- [ ] Every row in `research.md` has at least one source id present in `sources.json` (or is marked `UNVERIFIED`).
- [ ] Every source in `sources.json` has a real URL/path, publisher, actual access date and non-empty `used_for`.
- [ ] Visual claims (labels, chart values, UI states) are in the table, not only spoken ones.
- [ ] Simplifications and omitted claims are written down.
- [ ] No `UNVERIFIED` claim remains in the script you hand to voice.
