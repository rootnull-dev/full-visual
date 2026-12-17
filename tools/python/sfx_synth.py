"""Procedural, ORIGINAL sound-effect library (no third-party samples).

Usage: .venv/bin/python -I tools/python/sfx_synth.py OUT_DIR [--music OUT_MUSIC_DIR]

Every sound is synthesized from noise/oscillators with deterministic seeds, so the library is
reproducible and free of licensing obligations. Writes 48 kHz mono 16-bit WAVs plus manifest.json.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 48000


def t_axis(dur: float) -> np.ndarray:
    return np.arange(int(SR * dur)) / SR


def env_adsr(n: int, a: float, d: float, s: float, r: float, sustain_level: float = 0.6) -> np.ndarray:
    a_n, d_n, r_n = int(a * SR), int(d * SR), int(r * SR)
    s_n = max(0, n - a_n - d_n - r_n)
    e = np.concatenate([
        np.linspace(0, 1, a_n, endpoint=False) ** 1.5,
        np.linspace(1, sustain_level, d_n, endpoint=False),
        np.full(s_n, sustain_level),
        np.linspace(sustain_level, 0, r_n) ** 1.8,
    ])
    return np.pad(e, (0, max(0, n - len(e))))[:n]


def exp_decay(n: int, tau: float) -> np.ndarray:
    return np.exp(-np.arange(n) / (tau * SR))


def one_pole_lp(x: np.ndarray, cutoff_hz) -> np.ndarray:
    """Time-varying one-pole low-pass (cutoff can be array)."""
    cutoff = np.broadcast_to(np.asarray(cutoff_hz, dtype=float), x.shape)
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.zeros_like(x)
    prev = 0.0
    for i in range(len(x)):
        prev = (1 - a[i]) * x[i] + a[i] * prev
        y[i] = prev
    return y


def bandpass_sweep(noise: np.ndarray, f_from: float, f_to: float, q: float = 1.2) -> np.ndarray:
    """Cheap swept band-pass: difference of two time-varying low-passes."""
    f = np.geomspace(f_from, f_to, len(noise))
    hi = one_pole_lp(noise, f * (1 + 1 / q))
    lo = one_pole_lp(noise, f / (1 + 1 / q))
    return hi - lo


def norm(x: np.ndarray, peak_db: float = -1.0) -> np.ndarray:
    m = np.max(np.abs(x)) or 1.0
    return x / m * (10 ** (peak_db / 20))


def fade(x: np.ndarray, ms_in: float = 2, ms_out: float = 8) -> np.ndarray:
    n_in, n_out = int(SR * ms_in / 1000), int(SR * ms_out / 1000)
    x = x.copy()
    if n_in:
        x[:n_in] *= np.linspace(0, 1, n_in)
    if n_out:
        x[-n_out:] *= np.linspace(1, 0, n_out)
    return x


rng = np.random.default_rng(20261210)


def whoosh(dur=0.6, f0=260, f1=3200, peak_at=0.55) -> np.ndarray:
    n = int(SR * dur)
    noise = rng.standard_normal(n)
    x = bandpass_sweep(noise, f0, f1, q=0.9)
    t = np.linspace(0, 1, n)
    e = np.where(t < peak_at, (t / peak_at) ** 2.2, ((1 - t) / (1 - peak_at)) ** 1.6)
    return fade(norm(x * e, -3))


def click(freq=2200, dur=0.045, noise_amt=0.6) -> np.ndarray:
    n = int(SR * dur)
    t = t_axis(dur)
    x = np.sin(2 * np.pi * freq * t) * exp_decay(n, 0.006)
    x += noise_amt * rng.standard_normal(n) * exp_decay(n, 0.0015)
    return fade(norm(x, -2), 0.3, 6)


def tick(freq=5200, dur=0.03) -> np.ndarray:
    n = int(SR * dur)
    t = t_axis(dur)
    x = np.sin(2 * np.pi * freq * t) * exp_decay(n, 0.003) + 0.3 * rng.standard_normal(n) * exp_decay(n, 0.0008)
    return fade(norm(x, -4), 0.2, 4)


def pop(f_from=380, f_to=950, dur=0.09) -> np.ndarray:
    n = int(SR * dur)
    f = np.geomspace(f_from, f_to, n)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * exp_decay(n, 0.022)
    return fade(norm(x, -3), 0.5, 10)


def thump(dur=0.35, f_from=120, f_to=48) -> np.ndarray:
    n = int(SR * dur)
    f = np.geomspace(f_from, f_to, n)
    ph = 2 * np.pi * np.cumsum(f) / SR
    body = np.sin(ph) * exp_decay(n, 0.09)
    knock = one_pole_lp(rng.standard_normal(n), 1800) * exp_decay(n, 0.008) * 2.5
    return fade(norm(body + knock, -2), 0.5, 30)


def impact_reveal(dur=1.6) -> np.ndarray:
    n = int(SR * dur)
    t = t_axis(dur)
    low = thump(0.5)
    low = np.pad(low, (0, n - len(low)))
    shimmer = np.zeros(n)
    for k, (f, a) in enumerate([(1046.5, 0.5), (1568.0, 0.35), (2093.0, 0.25), (3136.0, 0.12)]):
        shimmer += a * np.sin(2 * np.pi * f * t + k) * exp_decay(n, 0.35 + 0.1 * k)
    air = bandpass_sweep(rng.standard_normal(n), 6000, 2500) * exp_decay(n, 0.25) * 0.6
    return fade(norm(0.9 * low + 0.35 * shimmer + air, -1.5), 0.5, 60)


def riser(dur=1.4) -> np.ndarray:
    n = int(SR * dur)
    noise = bandpass_sweep(rng.standard_normal(n), 300, 6000, q=1.4)
    f = np.geomspace(180, 900, n)
    tone = 0.25 * np.sin(2 * np.pi * np.cumsum(f) / SR)
    e = np.linspace(0, 1, n) ** 2.4
    return fade(norm((noise + tone) * e, -3), 5, 15)


def key_tap(seed: int) -> np.ndarray:
    r = np.random.default_rng(seed)
    dur = 0.06
    n = int(SR * dur)
    t = t_axis(dur)
    base = 1600 + r.uniform(-300, 400)
    x = 0.6 * np.sin(2 * np.pi * base * t) * exp_decay(n, 0.004)
    x += r.standard_normal(n) * exp_decay(n, 0.002)
    x += 0.4 * np.sin(2 * np.pi * 240 * t) * exp_decay(n, 0.012)
    return fade(norm(one_pole_lp(x, 7000), -6 - r.uniform(0, 3)), 0.2, 8)


def mech_clack(dur=0.22) -> np.ndarray:
    n = int(SR * dur)
    t = t_axis(dur)
    x = np.zeros(n)
    for f, tau, a in [(1240, 0.03, 1.0), (2710, 0.02, 0.6), (4330, 0.012, 0.4), (610, 0.05, 0.5)]:
        x += a * np.sin(2 * np.pi * f * t) * exp_decay(n, tau)
    x += rng.standard_normal(n) * exp_decay(n, 0.002) * 1.2
    return fade(norm(x, -3), 0.2, 10)


def data_blips(dur=0.5, count=7) -> np.ndarray:
    n = int(SR * dur)
    x = np.zeros(n)
    for i in range(count):
        start = int(i * n / count)
        f = 1800 + 450 * ((i * 5) % 4)
        b = np.sin(2 * np.pi * f * t_axis(0.03)) * exp_decay(int(SR * 0.03), 0.006)
        x[start:start + len(b)] += b[: max(0, min(len(b), n - start))] * (0.6 + 0.4 * (i % 2))
    return fade(norm(x, -6), 0.5, 10)


def hum_engine(dur=4.0) -> np.ndarray:
    """Low engine/airplane cabin rumble: harmonics of ~95 Hz + low-passed noise, loopable."""
    n = int(SR * dur)
    t = t_axis(dur)
    x = np.zeros(n)
    for k, a in [(1, 1.0), (2, 0.55), (3, 0.3), (4, 0.18), (6, 0.08)]:
        x += a * np.sin(2 * np.pi * 95 * k * t + k * 0.7) * (1 + 0.06 * np.sin(2 * np.pi * 0.5 * t * k))
    rumble = one_pole_lp(rng.standard_normal(n), 220) * 2.2
    y = x * 0.5 + rumble
    # make loopable with a short crossfade
    xf = int(0.08 * SR)
    y[:xf] = y[:xf] * np.linspace(0, 1, xf) + y[-xf:] * np.linspace(1, 0, xf)
    return norm(y[:-xf], -3)


def room_tone(dur=6.0) -> np.ndarray:
    n = int(SR * dur)
    y = one_pole_lp(rng.standard_normal(n), 900) * 0.5 + one_pole_lp(rng.standard_normal(n), 120)
    return norm(y, -20)


def chime(dur=1.0) -> np.ndarray:
    n = int(SR * dur)
    t = t_axis(dur)
    x = np.sin(2 * np.pi * 880 * t) * exp_decay(n, 0.3) + 0.6 * np.sin(2 * np.pi * 1318.5 * t) * exp_decay(n, 0.22)
    return fade(norm(x * env_adsr(n, 0.004, 0.05, 0.6, 0.4), -4), 1, 40)


def ambient_pad(dur=24.0) -> np.ndarray:
    """Soft evolving pad (Am9 – Fmaj7 – Cmaj7 – G6), loopable. Original composition."""
    n = int(SR * dur)
    t = t_axis(dur)
    chords = [[220.0, 261.63, 329.63, 493.88], [174.61, 220.0, 261.63, 329.63], [130.81, 196.0, 246.94, 329.63], [196.0, 246.94, 293.66, 329.63]]
    seg = n // len(chords)
    y = np.zeros(n)
    for ci, ch in enumerate(chords):
        s0 = ci * seg
        tt = t[: seg + int(SR * 1.5)]
        e = env_adsr(len(tt), 1.2, 0.5, 0, 1.5, 0.8)
        part = np.zeros(len(tt))
        for k, f in enumerate(ch):
            det = 1 + 0.0025 * (k - 1.5)
            part += np.sin(2 * np.pi * f * det * tt) + 0.3 * np.sin(2 * np.pi * f * 2.001 * tt)
        part = one_pole_lp(part, 1400) * e
        end = min(n, s0 + len(part))
        y[s0:end] += part[: end - s0]
    y += one_pole_lp(rng.standard_normal(n), 400) * 0.05
    xf = int(1.5 * SR)
    y[:xf] = y[:xf] * np.linspace(0, 1, xf) + y[-xf:] * np.linspace(1, 0, xf)
    return norm(y[:-xf], -6)


LIBRARY = {
    "whoosh": (lambda: whoosh(), "transition", "Swept band-pass noise, 0.6 s"),
    "whoosh-soft": (lambda: whoosh(0.45, 400, 2200, 0.5) * 0.6, "transition", "Gentle swept noise"),
    "swish": (lambda: whoosh(0.22, 900, 5200, 0.4), "transition", "Short fast swish for whips"),
    "click-soft": (lambda: click(2100), "ui", "Soft UI click"),
    "tick": (lambda: tick(), "ui", "High selection tick"),
    "pop": (lambda: pop(), "ui", "Rising pop for small reveals"),
    "thump": (lambda: thump(), "impact", "Low card-landing thump"),
    "impact-reveal": (lambda: impact_reveal(), "impact", "Hit + shimmer for big reveals"),
    "riser": (lambda: riser(), "build", "Noise + tone riser"),
    "key-1": (lambda: key_tap(1), "typing", "Keyboard tap variant 1"),
    "key-2": (lambda: key_tap(2), "typing", "Keyboard tap variant 2"),
    "key-3": (lambda: key_tap(3), "typing", "Keyboard tap variant 3"),
    "mech-clack": (lambda: mech_clack(), "mechanical", "Metallic latch / snap"),
    "data-blips": (lambda: data_blips(), "ui", "Digital data blips"),
    "hum-engine": (lambda: hum_engine(), "ambience", "Low engine rumble loop (noise demo)"),
    "room-tone": (lambda: room_tone(), "ambience", "Quiet room tone"),
    "chime": (lambda: chime(), "ui", "Soft two-partial chime"),
}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("--music", default=None)
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    manifest = {"license": "Original procedural audio generated by tools/python/sfx_synth.py; owned by this project; no third-party samples.", "sampleRate": SR, "sounds": {}}
    for name, (fn, cat, desc) in LIBRARY.items():
        x = fn().astype(np.float32)
        sf.write(out / f"{name}.wav", x, SR, subtype="PCM_16")
        manifest["sounds"][name] = {"file": f"{name}.wav", "category": cat, "description": desc, "durationSec": round(len(x) / SR, 3)}
    (out / "manifest.json").write_text(json.dumps(manifest, indent=1))
    if args.music:
        m = Path(args.music)
        m.mkdir(parents=True, exist_ok=True)
        sf.write(m / "ambient-pad.wav", ambient_pad().astype(np.float32), SR, subtype="PCM_16")
        (m / "manifest.json").write_text(json.dumps({"ambient-pad.wav": {"license": "Original procedural composition (sfx_synth.py)", "loop": True}}, indent=1))
    print(f"wrote {len(LIBRARY)} sounds to {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
