"""Measure simple traits of a voice sample (used to tag voices in the workspace voice picker).

Usage:
  .venv/bin/python -I tools/python/voice_traits.py SAMPLE_WAV TIMINGS_JSON [WORD_COUNT]

Prints JSON: median fundamental frequency (Hz, autocorrelation over voiced frames), its spread (semitones, IQR),
speech duration and words per second (from the TTS token timings). Measurements only — no judgement.
"""
from __future__ import annotations

import json
import sys

import numpy as np
import soundfile as sf


def f0_track(x: np.ndarray, sr: int) -> np.ndarray:
    frame = int(sr * 0.04)
    hop = int(sr * 0.01)
    lo, hi = int(sr / 400), int(sr / 65)  # 65..400 Hz
    rms_all = np.sqrt(np.mean(x**2)) + 1e-9
    out = []
    for i in range(0, len(x) - frame, hop):
        f = x[i : i + frame] * np.hanning(frame)
        if np.sqrt(np.mean(f**2)) < 0.3 * rms_all:
            continue
        ac = np.correlate(f, f, "full")[frame - 1 :]
        if ac[0] <= 0:
            continue
        seg = ac[lo:hi]
        k = int(np.argmax(seg)) + lo
        if ac[k] / ac[0] > 0.45:  # voiced
            out.append(sr / k)
    return np.array(out)


def main() -> int:
    wav, timings = sys.argv[1], sys.argv[2]
    x, sr = sf.read(wav, dtype="float32")
    if x.ndim > 1:
        x = x.mean(axis=1)
    f0 = f0_track(x, sr)
    toks = json.load(open(timings)).get("tokens", [])
    words = [t for t in toks if any(ch.isalnum() for ch in t.get("text", ""))]
    if words:
        speech = words[-1]["end"] - words[0]["start"]
        n_words = len(words)
    else:
        # no token timings (non-English G2P): voiced span of the signal and the caller's word count
        env = np.abs(x) > 0.02 * (np.max(np.abs(x)) + 1e-9)
        idx = np.nonzero(env)[0]
        speech = (idx[-1] - idx[0]) / sr if len(idx) else len(x) / sr
        n_words = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    res = {
        "f0MedianHz": round(float(np.median(f0)), 1) if len(f0) else None,
        "f0SpreadSemitones": round(float(12 * np.log2(np.percentile(f0, 75) / np.percentile(f0, 25))), 2) if len(f0) > 4 else None,
        "speechSec": round(float(speech), 2),
        "wordsPerSec": round(n_words / speech, 2) if n_words and speech > 0 else None,
        "durationSec": round(len(x) / sr, 2),
    }
    print(json.dumps(res))
    return 0


if __name__ == "__main__":
    sys.exit(main())
