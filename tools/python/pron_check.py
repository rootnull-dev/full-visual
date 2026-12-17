"""Pronunciation check + respelling -> phonemes, using Kokoro's own English G2P (misaki, Apache-2.0).

Usage:
  .venv/bin/python -I tools/python/pron_check.py IN_JSON OUT_JSON

IN_JSON:  {"text": "...", "lang": "a"|"b", "say": ["ZEE-oh-er", ...]}
OUT_JSON: {"lang": "a", "words": [{"word", "count", "reason", "phonemes"}], "phonemes": {"ZEE-oh-er": "zˈiOəɹ"}}

A word is flagged when the voice engine
  * does not know it at all (misaki returns no phonemes -> it would guess), or
  * it looks like a name/brand/code (proper noun, digits, ALL CAPS or inner capitals) that is not in misaki's
    dictionaries, so its reading was derived by rule (e.g. "M4", "TSMC", "iPhone").
Ordinary English words (including inflections like "launches") are not flagged.

Respellings: syllables separated by "-" or spaces; the UPPER-CASE syllable carries the stress
("ZEE-oh-er" -> stress on "zee"). A value starting with "/" is raw IPA and passed through.
Only English (lang a/b) is checked; other languages return no words.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

STRESS = "ˈˌ"
VOWELS = set("aeiouæɑɐɒɔəɛɜɪʊʌᵻɚAIOQWYiu")


def known(lex, w: str) -> bool:
    for v in {w, w.lower(), w.capitalize(), w.upper()}:
        if v in lex.golds or v in lex.silvers:
            return True
    return False


def name_like(text: str, tag: str) -> bool:
    if any(ch.isdigit() for ch in text) and any(ch.isalpha() for ch in text):
        return True
    if len(text) >= 2 and text.isupper() and text.isalpha():
        return True
    if any(ch.isupper() for ch in text[1:]) and any(ch.islower() for ch in text):
        return True  # iPhone, YouTube
    return tag in ("NNP", "NNPS")


# Respelling syllables ("koh", "roh", "zee") are often not words, so G2P can't read them; map them by rule
# (misaki phoneme set: A=eɪ I=aɪ O=oʊ (GB Q=əʊ) W=aʊ Y=ɔɪ). Longest match first.
RESPELL_V_US = {"eer": "ɪɹ", "air": "ɛɹ", "ear": "ɪɹ", "eye": "I", "igh": "I", "oor": "ʊɹ", "ee": "i", "ea": "i", "ay": "A", "ai": "A",
                "oh": "O", "oa": "O", "oo": "u", "ow": "W", "oy": "Y", "oi": "Y", "ah": "ɑ", "aw": "ɔ", "uh": "ʌ", "eh": "ɛ", "ih": "ɪ",
                "er": "ɜɹ", "ur": "ɜɹ", "ir": "ɜɹ", "ar": "ɑɹ", "or": "ɔɹ", "a": "æ", "e": "ɛ", "i": "ɪ", "o": "ɑ", "u": "ʌ", "y": "I"}
RESPELL_V_GB = {**RESPELL_V_US, "eer": "ɪə", "air": "ɛː", "ear": "ɪə", "oor": "ʊə", "ee": "iː", "ea": "iː", "oh": "Q", "oa": "Q", "oo": "uː",
                "ah": "ɑː", "aw": "ɔː", "er": "ɜː", "ur": "ɜː", "ir": "ɜː", "ar": "ɑː", "or": "ɔː", "o": "ɒ"}
RESPELL_C = {"tch": "ʧ", "ch": "ʧ", "sh": "ʃ", "th": "θ", "dh": "ð", "zh": "ʒ", "ng": "ŋ", "ck": "k", "ph": "f", "j": "ʤ", "y": "j", "c": "k",
             "g": "ɡ", "r": "ɹ", "x": "ks", "q": "k"}


def respell_rule(syl: str, british: bool) -> str:
    vt = RESPELL_V_GB if british else RESPELL_V_US
    s, out, i = syl.lower(), [], 0
    while i < len(s):
        for n in (3, 2, 1):
            chunk = s[i : i + n]
            if len(chunk) < n:
                continue
            # "y" is a consonant at the start of a syllable, a vowel elsewhere
            if chunk == "y" and (i == 0 or (i + 1 < len(s) and s[i + 1] in "aeiou")):
                out.append("j"); i += 1; break  # "kyoo", "yah": y before a vowel is the consonant
            if chunk in vt and (chunk not in RESPELL_C or i > 0):
                out.append(vt[chunk]); i += n; break
            if chunk in RESPELL_C:
                out.append(RESPELL_C[chunk]); i += n; break
            if n == 1:
                out.append(chunk if chunk.isalpha() else ""); i += 1; break
    return "".join(out)


def syllable_phonemes(g2p, syl: str, british: bool) -> str:
    ps, _ = g2p(syl.lower())
    ps = (ps or "").replace(" ", "")
    if not ps or "❓" in ps:
        return respell_rule(syl, british)
    return ps


def phonemize(g2p, say: str, british: bool) -> str:
    say = say.strip()
    if say.startswith("/"):
        return say.strip("/")
    parts = [p for p in re.split(r"[-\s]+", say) if p]
    stressed = [p.isupper() and len(p) > 0 and any(c.isalpha() for c in p) for p in parts]
    if (all(stressed) or not any(stressed)) and len(parts) > 1:
        stressed = [i == 0 for i in range(len(parts))]
    if len(parts) == 1:  # a single word or acronym: read it as written (TSMC -> spelled out), rules only as fallback
        ps, _ = g2p(parts[0])
        ps = (ps or "").replace(" ", "")
        return ps if ps and "❓" not in ps else respell_rule(parts[0], british)
    out = []
    for p, s in zip(parts, stressed):
        ps = syllable_phonemes(g2p, p, british)
        if len(parts) == 1:
            return ps
        ps = "".join(ch for ch in ps if ch not in STRESS)
        if s:
            i = next((k for k, ch in enumerate(ps) if ch in VOWELS), 0)
            ps = ps[:i] + "ˈ" + ps[i:]
        else:  # reduce "er"/"uh" in an unstressed syllable; a full vowel keeps secondary stress so it stays audible
            ps = {"ɜɹ": "əɹ", "ɜː": "ə"}.get(ps, ps).replace("ʌ", "ə")
            i = next((k for k, ch in enumerate(ps) if ch in VOWELS), None)
            if i is not None and ps[i] not in "əɚᵻ":
                ps = ps[:i] + "ˌ" + ps[i:]
        out.append(ps)
    return "".join(out)


def main() -> int:
    inp = json.loads(Path(sys.argv[1]).read_text())
    lang = inp.get("lang", "a")
    res = {"lang": lang, "words": [], "phonemes": {}}
    if lang not in ("a", "b"):
        Path(sys.argv[2]).write_text(json.dumps(res, ensure_ascii=False))
        return 0
    from misaki import en

    british = lang == "b"
    g2p = en.G2P(trf=False, british=british, fallback=None)
    seen: dict[str, dict] = {}
    text = inp.get("text", "")
    for para in [p for p in re.split(r"\n\s*\n", text) if p.strip()]:
        _, toks = g2p(re.sub(r"\s+", " ", para))
        for t in toks:
            w = t.text
            if not any(ch.isalpha() for ch in w):
                continue
            reason = None
            if not t.phonemes:
                reason = "unknown"
            elif name_like(w, t.tag) and not known(g2p.lexicon, w):
                reason = "guessed"
            if reason:
                e = seen.setdefault(w, {"word": w, "count": 0, "reason": reason, "phonemes": t.phonemes or None})
                e["count"] += 1
    res["words"] = list(seen.values())
    for s in inp.get("say", []):
        try:
            res["phonemes"][s] = phonemize(g2p, s, british)
        except Exception as e:  # noqa: BLE001
            res["phonemes"][s] = None
            print(f"pron_check: cannot phonemize {s!r}: {e}", file=sys.stderr)
    Path(sys.argv[2]).write_text(json.dumps(res, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
