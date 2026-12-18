"""Build canonical words.json from a known script + measured timings.

Usage:
  .venv/bin/python -I tools/python/align.py SCRIPT_TXT WHISPER_JSON OUT_WORDS_JSON \
      [--tts TTS_TIMINGS_JSON] [--audio narration.wav]

Inputs
  SCRIPT_TXT     the narration text (source of truth for spelling/punctuation)
  WHISPER_JSON   output of transcribe.py run on the *actual* narration audio
  --tts          optional provider timings (Kokoro tokens / ElevenLabs alignment) for the same audio

Algorithm
  1. Tokenize script into words (punctuation attached to words, kept separately).
  2. Sequence-align normalized script words to whisper words (difflib, exact token matches).
  3. If TTS timings exist, also align them; TTS start times are preferred (they describe the
     generated audio exactly), with end = min(tts_end, whisper_end + 0.08) to drop trailing pauses.
  4. Unmatched words are interpolated between neighbours and flagged `"interpolated": true`
     with confidence 0. QA reports them; a render is blocked if > 5 % are interpolated.

Output: see src/schemas/words.ts (WordsFile).
"""
from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import re
import sys
import unicodedata
from pathlib import Path

WORD_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9'’\-.%$]*[A-Za-z0-9%]|[A-Za-z0-9]")


def norm(s: str) -> str:
    """Comparison key: letters, marks and digits of any script (plus % $ '), lower-cased, NFC."""
    s = unicodedata.normalize("NFC", s).lower().replace("’", "'")
    return "".join(ch for ch in s if ch in "%$'" or unicodedata.category(ch)[0] in "LMN")


def tokenize_script(text: str):
    """Return list of dicts {text, punct, sentence, paragraph}."""
    out = []
    sentence = 0
    paragraphs = [p for p in re.split(r"\n\s*\n", text.strip()) if p.strip()]
    for pi, para in enumerate(paragraphs):
        raw_tokens = para.split()
        for raw in raw_tokens:
            m = re.match(r"^([\"'“«¿¡(\[]*)(.*?)([\"'”»)\],.;:!?…।—–-]*)$", raw)
            lead, core, trail = (m.group(1), m.group(2), m.group(3)) if m else ("", raw, "")
            if not core:
                if out:
                    out[-1]["punct"] += trail
                continue
            out.append({"text": core, "lead": lead, "punct": trail, "sentence": sentence, "paragraph": pi})
            if re.search(r"[.!?…।]", trail):
                sentence += 1
        if out and not re.search(r"[.!?…।]", out[-1]["punct"]):
            sentence += 1
    return out


def align_times(script_norm: list[str], timed: list[dict]):
    """Map script index -> timed index using exact-match opcodes; handles splits like "it's"."""
    t_norm = [norm(t["text"]) for t in timed]
    sm = difflib.SequenceMatcher(a=script_norm, b=t_norm, autojunk=False)
    mapping: dict[int, int] = {}
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i2 - i1):
                mapping[i1 + k] = j1 + k
        elif tag == "replace" and (i2 - i1) == (j2 - j1):
            # same length substitution (e.g. homophone / number formatting) – accept positionally
            for k in range(i2 - i1):
                mapping[i1 + k] = j1 + k
    return mapping


def merge_tts_tokens(tokens: list[dict]) -> list[dict]:
    """Kokoro emits punctuation as separate tokens; keep word-like tokens only."""
    return [t for t in tokens if any(c.isalnum() for c in t["text"])]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("script")
    ap.add_argument("whisper")
    ap.add_argument("out")
    ap.add_argument("--tts", default=None)
    ap.add_argument("--audio", default=None)
    args = ap.parse_args()

    script_text = Path(args.script).read_text()
    words = tokenize_script(script_text)
    s_norm = [norm(w["text"]) for w in words]
    wh = json.loads(Path(args.whisper).read_text())
    wh_words = wh["words"]
    wmap = align_times(s_norm, wh_words)

    tts = None
    tmap: dict[int, int] = {}
    if args.tts:
        tts_meta = json.loads(Path(args.tts).read_text())
        tts = merge_tts_tokens(tts_meta.get("tokens", []))
        tmap = align_times(s_norm, tts)

    out = []
    for i, w in enumerate(words):
        rec = {
            "id": i,
            "text": w["lead"] + w["text"] + w["punct"],
            "word": w["text"],
            "punct": w["punct"],
            "sentence": w["sentence"],
            "paragraph": w["paragraph"],
            "start": None,
            "end": None,
            "confidence": 0.0,
            "source": None,
        }
        if i in tmap:
            t = tts[tmap[i]]
            rec["start"], rec["end"], rec["source"] = float(t["start"]), float(t["end"]), "tts"
            rec["confidence"] = 0.9
            if i in wmap:
                ww = wh_words[wmap[i]]
                rec["end"] = round(min(rec["end"], float(ww["end"]) + 0.08), 3)
                drift = abs(float(ww["start"]) - rec["start"])
                rec["whisperDrift"] = round(drift, 3)
                rec["confidence"] = round(min(1.0, float(ww["probability"]) * (1.0 if drift < 0.15 else 0.7)), 3)
                rec["source"] = "tts+whisper"
        elif i in wmap:
            ww = wh_words[wmap[i]]
            rec["start"], rec["end"] = float(ww["start"]), float(ww["end"])
            rec["confidence"] = round(float(ww["probability"]), 3)
            rec["source"] = "whisper"
        out.append(rec)

    # interpolate gaps
    n = len(out)
    for i, r in enumerate(out):
        if r["start"] is not None:
            continue
        prev_end = next((out[j]["end"] for j in range(i - 1, -1, -1) if out[j]["end"] is not None), 0.0)
        nxt = next((j for j in range(i + 1, n) if out[j]["start"] is not None), None)
        next_start = out[nxt]["start"] if nxt is not None else prev_end + 0.3 * (n - i)
        span = (nxt - i) if nxt is not None else (n - i)
        step = max(0.05, (next_start - prev_end) / max(1, span + 0))
        r["start"] = round(prev_end, 3)
        r["end"] = round(prev_end + step, 3)
        r["interpolated"] = True
        r["source"] = "interpolated"

    # enforce monotonic, non-overlapping
    for i in range(1, n):
        if out[i]["start"] < out[i - 1]["end"]:
            out[i - 1]["end"] = round(max(out[i - 1]["start"] + 0.02, out[i]["start"]), 3)
    for r in out:
        r["start"] = round(r["start"], 3)
        r["end"] = round(max(r["end"], r["start"] + 0.02), 3)

    interp = sum(1 for r in out if r.get("interpolated"))
    audio_hash = None
    if args.audio:
        audio_hash = hashlib.sha256(Path(args.audio).read_bytes()).hexdigest()
    result = {
        "version": 1,
        "source": {
            "script": str(args.script),
            "audio": args.audio,
            "audioSha256": audio_hash,
            "timing": "tts+whisper" if tts else "whisper",
            "whisperModel": wh.get("model"),
        },
        "duration": wh.get("duration"),
        "stats": {
            "words": n,
            "interpolated": interp,
            "meanWhisperDrift": round(sum(r.get("whisperDrift", 0) for r in out) / max(1, sum(1 for r in out if "whisperDrift" in r)), 3),
        },
        "words": out,
    }
    Path(args.out).write_text(json.dumps(result, indent=1))
    print(f"align: {n} words, {interp} interpolated -> {args.out}", file=sys.stderr)
    return 0 if interp <= max(1, n * 0.05) else 2


if __name__ == "__main__":
    raise SystemExit(main())
