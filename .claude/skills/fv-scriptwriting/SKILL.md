---
name: fv-scriptwriting
description: Use when writing or revising the spoken words of a Full Visual Studio video — the five scored hooks in projects/<id>/hooks.json and the narration in script.md — after research is done and before any voice is generated, or whenever narration text changes.
---
# fv-scriptwriting — hooks and narration

Agent-driven (no LLM API needed). Inputs: `brief.md`, `research.md`, `sources.json`. Outputs: `hooks.json`, `script.md`,
pronunciation answers (`fv pronounce`). Example: `projects/benchmark-noise-canceling/{hooks.json,script.md}`.

## 1. Hooks → `hooks.json`
Start from the hook style the user picked at intake (`references/knowledge/hook-styles.md` holds the styles the user
taught; add any new one they describe), then the `ig-reel` formulas (`hooks.json` in that skill) and, when present,
the niche swipe file `~/.claude/instagram/swipe*.md`. Write **five distinct** spoken hooks (different angles:
paradox, question, surprising fact, stakes, direct "you"), each sayable in under 3 s. Rank them locally with
`python3 ~/.claude/skills/ig-reel/hookscore.py hooks.txt` (one per line; a heuristic, not a view predictor) and note
its result next to your own scores.
Score each 1–5 on the five criteria already in the template and record why.
```json
{
  "criteria": ["curiosity", "specificity", "clarity", "accuracy", "visualizability"],
  "hooks": [ { "id": "h1", "text": "…", "scores": { "curiosity": 5, "specificity": 4, "clarity": 4, "accuracy": 5, "visualizability": 5 }, "notes": "…" } ],
  "selected": "h1",
  "reason": "why this one, and which visual it maps onto"
}
```
- Accuracy is a gate, not a trade-off: a hook that overstates the research (e.g. "delete" for partial reduction)
  cannot be selected even if it scores higher elsewhere. Note the problem in `notes`.
- Visualizability: can the first 2–3 s show a real object or action, not a title card?
- Present the top hooks to the user when the choice is subjective; record their pick.

## 2. Narration → `script.md`
`fv voice` derives the spoken text from `script.md` (`extractNarration` in `scripts/fv.ts`) and writes it to
`narration.txt`. It **drops**: lines starting with `#`, `>`, `|` or `---`; HTML comments; inline
`[visual: …]`, `[v: …]`, `[sfx: …]`, `[note: …]` tags; markdown emphasis markers. A **blank line = paragraph =
audible pause** (`--pause <ms>` at voice time; Kokoro default 260 ms).

```markdown
# Script — <title>
<!-- notes for humans -->
## Hook
Selected hook sentence goes first.

## Stake
Why this matters to the viewer, in one or two lines.

## Body
Mechanism sentence one. [visual: cutaway, mic lights] Mechanism sentence two.
> blockquotes are ignored too — use them for director notes

## Payoff
The visible consequence.

## Loop
A last line that echoes a hook word, so the replay feels continuous.
```
The `##` section headings are not spoken; the workspace Script step shows the script grouped by them (Instagram reel
shape: HOOK 0–2 s, STAKE 2–7 s, BODY, PAYOFF in the last 3 s, LOOP). Before asking for approval: check timing with
`python3 ~/.claude/skills/ig-reel/beats.py narration.txt --target <seconds>`, run
`python3 ~/.claude/skills/ig-human/humanize.py <file> --report` and `detect.py` (before/after), fix structural
AI tells by hand, and write in the user's voice from `~/.claude/instagram/voice.md` when it is filled in. Then open the
workspace at `?step=script` and ask the user to approve; that approval is the go-ahead for the whole run.

### Writing rules
- Open with the selected hook verbatim. No greeting, no "in this video".
- One idea per sentence; each sentence should map to one visual beat (something visibly changes on its key word).
- Length: the benchmark's 37 words end at 11.96 s (12.4 s audio) with Kokoro `af_heart` at speed 1.1 (≈ 3 words/s);
  the reference narration measured ≈ 199 wpm. Budget words ≈ target seconds × 3 and confirm with the real audio duration later.
- Write numbers and symbols the way they must be spoken ("forty percent", "five point one") or add a
  pronunciation entry. Captions show the spoken text, so the spelling in `script.md` is what appears on screen.
- Prefer concrete nouns that can be drawn (engine hum, chip, earcup) over abstractions.
- End on a visible consequence or payoff, not a recap.
- Every factual sentence must correspond to a row in `research.md`. New claim → go back to `fv-research`.
- No invented quotes, statistics or testimonials. No unlicensed lyrics or brand slogans.

### Pronunciations → ask before voicing
After the script is approved, run `npm run -s fv -- pronounce <id>` and ask the user about **every** flagged word
(names, brands, codes the voice doesn't know or would guess) — see `fv-voiceover` §2. Never guess. Answers are saved
for all videos (`references/knowledge/pronunciations.json`) unless the user says this video only
(`projects/<id>/pronunciations.json`, `{ "word": "RESPELL-ing" | "/IPA/" | null }`, null = the voice's reading is right).

## 3. After the script changes
Any edit to narration text invalidates `narration.wav`, `words.json` and every word id in `storyboard.json`.
Re-run voice and align (`fv-voiceover`), then re-check all `wNN` references (`fv-storyboard`).

## Checklist
- [ ] Five hooks, all scored on five criteria, `selected` and `reason` filled.
- [ ] Selected hook is the first line of narration.
- [ ] Every factual sentence traceable to `research.md`; no `UNVERIFIED` claims.
- [ ] Word count fits the target duration (≈ 3 words/s at speed 1.1) — verify after voicing.
- [ ] Numbers written as spoken; `fv pronounce <id>` run and every flagged word answered by the user.
- [ ] Visual notes are in `[visual: …]` tags or `>` lines so they are not spoken.
- [ ] User has approved hook and script before any paid voice is requested.
