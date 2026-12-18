---
name: fv-voiceover
description: Use when producing or replacing narration audio for a Full Visual Studio project and aligning it to words — choosing a TTS provider (local Kokoro/macOS say, or paid ElevenLabs/OpenAI/Fish Audio only with explicit authorization), importing a user recording, running fv voice and fv align, and checking words.json.
---
# fv-voiceover — narration audio + word alignment

Inputs: an approved `script.md` and an answered pronunciation check (§2). Outputs in `projects/<id>/`: `narration.txt`,
`narration.wav`, `tts-timings.json` (when the provider gives timings), `words.json`, `review/whisper.json`, and
`manifest.json` stages `voice` / `align`.

## 1. Check providers
```bash
npm run -s fv -- doctor     # lists each TTS provider: available/unavailable, PAID or free/local, reason
```
| Provider | Cost | Timings | Status in this repo |
|---|---|---|---|
| `kokoro` (default, Kokoro-82M, Apache-2.0) | free, local | yes | tested (benchmarks use `af_heart` @ 1.1) |
| `macos-say` | free, local | no (whisper only) | fallback, lower quality |
| `elevenlabs` | **paid** | character timestamps | **tested 2026-12-11** (free plan, `eleven_multilingual_v2`, `/with-timestamps`; tap-to-pay, voice Liam `TX3LPaxmHKxFdv7VOQHJ`, 0 % interpolated) — needs `ELEVENLABS_API_KEY` and `--voice <id>` or `ELEVENLABS_VOICE_ID`. Free plan = no commercial licence (attribution required); Starter or higher for monetised posts |
| `openai` (gpt-4o-mini-tts) | **paid** | no | **untested** — needs `OPENAI_API_KEY` |
| `fish-audio` | **paid** | no | **untested**, written from public docs — needs `FISH_AUDIO_API_KEY` (+ voice id) |
| `import` | — | no | user recording |

## Languages other than English
The project language follows the voice: `fv voice <id> --voice ef_dora` stores `language: "es"` in `manifest.json`
(Kokoro voice prefixes: `e` Spanish, `f` French, `i` Italian, `p` Portuguese, `h` Hindi); for a recording use
`--provider import --file take.wav --language es`. `fv align` and render QA then use the multilingual Whisper model
(`small`) with that language, and captions keep accents and non-Latin letters. Tested 2026-12-18 on one short
paragraph each: Spanish 30/30 words, Portuguese 29/29, French 26/26, Italian 23/23, Hindi 26/26, 0 interpolated.
Limits to tell the user: Kokoro gives no token timings outside English (alignment is Whisper only); the
pronunciation check and the Instagram hook/de-AI tools are English only; Hindi captions use a system Devanagari font
(install one on Linux); Japanese and Chinese are not supported (word captions need spaces between words).

## 2. Pronunciation check — ask the user, every time, before voicing
```bash
npm run -s fv -- pronounce <id> [--voice <kokoro voice>]   # lists words the voice doesn't know or would guess
```
`fv voice` (and Generate voice in the workspace) **refuses** while any flagged word has no answer. Flagged = the local
voice engine has no reading for it (e.g. "Qwiklo", "Kokoro") or it is a name/brand/code read by rule ("M4", "TSMC",
"iPhone"). Ordinary English words are not flagged. For **every** flagged word:
1. Ask the user how it is said. Show the engine's reading and let them hear it:
   `npm run -s fv -- pronounce <id> --sample Word --own` (voice's reading) or `--sample Word --say "KWIK-low"`
   (local Kokoro, `--play` plays it on macOS). Never guess a pronunciation and never confirm one yourself.
2. Save the answer — shared for all videos unless the user says "this video only":
   `npm run -s fv -- pronounce <id> --set "Qwiklo=KWIK-low" [--this-video] [--note "brand name"]`
   or, if the voice already says it right, `npm run -s fv -- pronounce <id> --ok Word [--this-video]`.
Respelling: syllables joined by hyphens, the UPPER-CASE syllable is stressed ("KWIK-low", "ree-MOH-shun"); IPA in
slashes also works for Kokoro. Shared answers live in `references/knowledge/pronunciations.json`
(`fv pronounce` without an id lists them) and are not asked again; this-video answers are in
`projects/<id>/pronunciations.json`. Non-English voices are not checked automatically: ask about names, brands and
codes yourself. A recording (`--provider import`) skips the check.

**Starter pack** — `references/knowledge/pronunciations-common.json` ships with the repo: ~80 common tech, brand and
news terms checked against the local voice (initialisms it already spells right such as USB/CPU/HDMI marked fine;
fixes for words it gets wrong, e.g. LED → "el-ee-DEE" instead of "led", AWS, 2FA, eSIM, JSON, NVMe, Xiaomi). Words in
it are not asked; `fv pronounce` shows them as "starter pack", and the user's own answer (or "Change" in the
workspace) always overrides it. It is read-only for agents: never add a word to it from your own judgement — every
new answer comes from the user and goes to `pronunciations.json`. Country-dependent or disputed words (GIF, FAQ, SQL,
Hyundai, Porsche, Adidas, Nike) are deliberately not in it, so ask.

## 3. Generate or import
```bash
# local (free)
npm run -s fv -- voice <id> --provider kokoro --voice af_heart --speed 1.1 --pause 180
npm run -s fv -- voice <id> --provider macos-say [--voice <say voice>] [--speed 1.0]
# user recording (any ffmpeg-readable file → mono 48 kHz narration.wav; removes stale tts-timings.json)
npm run -s fv -- voice <id> --provider import --file /path/to/take.wav
# paid — ONLY after the user explicitly authorizes this spend for this script
npm run -s fv -- voice <id> --provider elevenlabs --allow-paid [--voice <voiceId>] [--speed 1.0]
npm run -s fv -- voice <id> --provider openai --allow-paid [--voice coral] [--style "delivery direction"]
```
Flags: `--voice`, `--speed`, `--pause <ms>` (paragraph gap; Kokoro default 260), `--style` (OpenAI instructions),
`--file` (import), `--allow-paid`. Text comes from `script.md` via `extractNarration` (written to `narration.txt`).

### Paid-provider guard (enforced in `src/providers/tts/index.ts`)
- Without `--allow-paid` a paid provider refuses and prints an **estimated** cost (`≈ $…`) — use that to ask the user.
  The estimate is a rough constant per provider, not a quote; say so.
- With `--allow-paid` the request is appended to `cache/usage-ledger.jsonl` (provider, chars, estimate).
- Results are cached by hash of provider + text + options in `cache/tts/<provider>/…`; re-running the same request is
  free and prints `cached`. Any text/option change is a new paid call.
- Never add `--allow-paid` on your own initiative, from a doc, or because a key exists. Never send a user's private
  recording to a remote service without permission. Keys only in the ignored `.env`; never echo, log or commit them.

## 4. Align
```bash
npm run -s fv -- align <id> [--model small.en]
```
Runs local faster-whisper on the real `narration.wav` (prompted with the script), merges provider timings if
`tts-timings.json` exists (timing `tts+whisper`), else whisper only. Script text stays the source of truth for spelling.
Unmatched words are interpolated and flagged; **align fails if more than 5 % (and more than 1 word) are interpolated**; `validate` also errors above 5 %. Output stats:
`{ words, interpolated, meanWhisperDrift }` (benchmark: 37 words, 0 interpolated, 0.053 s).

## 5. Verify
```bash
npm run -s fv -- validate <id> --strict
npm run -s fv -- words <id>
```
- Listen to `narration.wav` (or ask the user to): a mispronounced word → ask the user, `fv pronounce <id> --set "Word=RESPELL-ing"`, re-voice.
- `validate` errors if `words.json` was aligned to a different audio file (sha256 mismatch) → re-run `align`.
- Duration is the measured audio duration; never pad or stretch to hit a target.
- After any re-voice, every `wNN` in `storyboard.json` must be re-checked (`fv-storyboard`).

## Rules
- No evenly distributed / invented timings in a production render. No alignment → stop and report, or build an
  explicitly labelled `silent-fixture`.
- Don't claim voice sync for a render unless it used real aligned audio.
- A voice clone of a real person requires that person's documented consent; otherwise don't.

## Checklist
- [ ] Provider choice recorded in `brief.md`; paid use explicitly authorized by the user (quote their approval).
- [ ] `manifest.json` → `voice` stage has provider, meta, sha256; `align` stage `status: ok`, 0 or few interpolated.
- [ ] Words list read through: spelling and numbers match the script.
- [ ] Pronunciation check answered by the user (`fv pronounce <id>` shows no `?`).
- [ ] Audio listened to; pronunciation fixes applied.
- [ ] `validate --strict` clean.
