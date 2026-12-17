"""Estimate the time offset of a source audio file inside a rendered mix.

Usage: python audio_offset.py SOURCE RENDER [--max-ms 500]
Prints JSON: {"lagMs": <render - source>, "corr": <normalized peak correlation 0..1>}

Method: decode both to 8 kHz mono via ffmpeg, build 2 ms RMS envelopes, remove the mean,
and find the lag that maximizes normalized cross-correlation within ±max-ms.
"""
import argparse
import json
import subprocess
import sys

import numpy as np

SR = 8000
HOP = 16  # 2 ms


def load(path: str) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def envelope(x: np.ndarray) -> np.ndarray:
    n = len(x) // HOP
    e = np.sqrt((x[: n * HOP].reshape(n, HOP) ** 2).mean(axis=1) + 1e-12)
    e = np.log(e + 1e-4)
    return e - e.mean()


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("source")
    ap.add_argument("render")
    ap.add_argument("--max-ms", type=float, default=500)
    a = ap.parse_args()
    s, r = envelope(load(a.source)), envelope(load(a.render))
    max_lag = int(a.max_ms / 1000 * SR / HOP)
    best, best_lag = -2.0, 0
    for lag in range(-max_lag, max_lag + 1):
        if lag >= 0:
            x, y = s[: len(r) - lag], r[lag : lag + len(s)]
        else:
            x, y = s[-lag:], r[: len(s) + lag]
        n = min(len(x), len(y))
        if n < 50:
            continue
        x, y = x[:n], y[:n]
        c = float(np.dot(x, y) / (np.linalg.norm(x) * np.linalg.norm(y) + 1e-12))
        if c > best:
            best, best_lag = c, lag
    json.dump({"lagMs": round(best_lag * HOP / SR * 1000, 1), "corr": round(best, 3)}, sys.stdout)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
