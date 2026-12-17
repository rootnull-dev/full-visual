/**
 * Audio measurement (no dependencies beyond ffmpeg): decode to float PCM, then pure functions for envelopes,
 * onset / peak timing, spectral centroid, band energy, clipping and EBU R128 loudness.
 * Timing rules follow earshot timeline.py (MIT): 5 ms hop, attack = first point within 20 dB of the peak.
 */
import { spawnSync } from "node:child_process";
import type { SoundAnalysis } from "../../../src/schemas/audio";
import { ROOT } from "../util";

export const SR = 48000;

/** Decode any audio/video file to interleaved float32 PCM. */
export function decodePcm(file: string, opts: { sr?: number; channels?: 1 | 2; start?: number; dur?: number } = {}): Float32Array {
  const args = ["-v", "error"];
  if (opts.start !== undefined) args.push("-ss", String(opts.start));
  args.push("-i", file);
  if (opts.dur !== undefined) args.push("-t", String(opts.dur));
  args.push("-vn", "-ac", String(opts.channels ?? 1), "-ar", String(opts.sr ?? SR), "-f", "f32le", "-");
  const r = spawnSync("ffmpeg", args, { cwd: ROOT, maxBuffer: 1024 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`ffmpeg decode failed for ${file}: ${r.stderr?.toString().slice(-400)}`);
  const buf = r.stdout as Buffer;
  return new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength - (buf.byteLength % 4)));
}

export const db = (x: number) => 20 * Math.log10(Math.max(1e-10, x));
export const fromDb = (d: number) => Math.pow(10, d / 20);

/** RMS envelope in dBFS: window `winMs`, hop `hopMs`. */
export function envelopeDb(x: Float32Array, sr: number, winMs = 10, hopMs = 5): Float32Array {
  const win = Math.max(1, Math.round((sr * winMs) / 1000));
  const hop = Math.max(1, Math.round((sr * hopMs) / 1000));
  const n = Math.max(0, Math.floor((x.length - win) / hop) + 1);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const o = i * hop;
    for (let k = 0; k < win; k++) s += x[o + k] * x[o + k];
    out[i] = db(Math.sqrt(s / win));
  }
  return out;
}

/** In-place radix-2 FFT (re, im length = power of two). */
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const ai = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k + len / 2] = re[i + k] - ar;
        im[i + k + len / 2] = im[i + k] - ai;
        re[i + k] += ar;
        im[i + k] += ai;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

/** Energy-weighted spectral centroid (Hz) and the fraction of energy inside each band, over Hann frames. */
export function spectrum(x: Float32Array, sr: number, bands: Array<[number, number]> = [], n = 2048): { centroidHz: number; bandShare: number[] } {
  if (x.length < n) {
    const p = new Float32Array(n);
    p.set(x);
    x = p;
  }
  const hop = n / 2;
  let wSum = 0;
  let cSum = 0;
  let total = 0;
  const bandE = bands.map(() => 0);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  const frames = Math.floor((x.length - n) / hop) + 1;
  const step = Math.max(1, Math.floor(frames / 400)); // cap work on long files
  for (let f = 0; f < frames; f += step) {
    for (let k = 0; k < n; k++) {
      re[k] = x[f * hop + k] * (0.5 - 0.5 * Math.cos((2 * Math.PI * k) / (n - 1)));
      im[k] = 0;
    }
    fft(re, im);
    for (let k = 1; k < n / 2; k++) {
      const e = re[k] * re[k] + im[k] * im[k];
      const hz = (k * sr) / n;
      cSum += hz * e;
      wSum += e;
      bands.forEach(([lo, hi], b) => {
        if (hz >= lo && hz < hi) bandE[b] += e;
      });
    }
  }
  total = wSum;
  return { centroidHz: wSum > 0 ? cSum / wSum : 0, bandShare: bandE.map((e) => (total > 0 ? e / total : 0)) };
}

/** Timing + level metrics of a single sound (mono samples). */
export function analyzeSamples(x: Float32Array, sr: number, channels = 1): Omit<SoundAnalysis, "lufs"> {
  let peak = 0;
  let sum = 0;
  let clipped = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
    if (a >= 0.999) clipped++;
    sum += x[i] * x[i];
  }
  const rms = Math.sqrt(sum / Math.max(1, x.length));
  const hopMs = 5;
  const env = envelopeDb(x, sr, 10, hopMs);
  let pk = -Infinity;
  let pkI = 0;
  env.forEach((v, i) => {
    if (v > pk) {
      pk = v;
      pkI = i;
    }
  });
  let onI = 0;
  while (onI < pkI && env[onI] < pk - 20) onI++;
  const quiet = -50;
  let head = 0;
  while (head < env.length && env[head] < quiet) head++;
  let tail = env.length - 1;
  while (tail > 0 && env[tail] < quiet) tail--;
  const { centroidHz } = spectrum(x, sr);
  const durationSec = x.length / sr;
  return {
    durationSec: round(durationSec, 3),
    sampleRate: sr,
    channels,
    peakDb: round(db(peak), 2),
    rmsDb: round(db(rms), 2),
    onsetSec: round((onI * hopMs) / 1000, 3),
    peakTimeSec: round((pkI * hopMs) / 1000 + 0.005, 3),
    attackMs: round((pkI - onI) * hopMs, 1),
    centroidHz: Math.round(centroidHz),
    clippedSamples: clipped,
    crestDb: round(db(peak) - db(rms), 2),
    silenceHeadSec: round(Math.min(durationSec, (head * hopMs) / 1000), 3),
    silenceTailSec: round(Math.max(0, durationSec - ((tail + 1) * hopMs) / 1000 - 0.005), 3),
  };
}

export type Loudness = { I: number | null; LRA: number | null; TP: number | null; samplePeak: number | null };

/** EBU R128 integrated loudness, loudness range and true peak via ffmpeg ebur128 (4x oversampled true peak). */
export function loudness(file: string, opts: { start?: number; dur?: number } = {}): Loudness {
  const args = ["-hide_banner", "-nostats"];
  if (opts.start !== undefined) args.push("-ss", String(opts.start));
  args.push("-i", file);
  if (opts.dur !== undefined) args.push("-t", String(opts.dur));
  args.push("-vn", "-af", "ebur128=peak=true+sample", "-f", "null", "-");
  const r = spawnSync("ffmpeg", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1024 * 1024 * 256 });
  const s = r.stderr.slice(r.stderr.lastIndexOf("Summary:"));
  const num = (re: RegExp) => {
    const m = re.exec(s);
    if (!m) return null;
    const v = parseFloat(m[1]);
    return Number.isFinite(v) && v > -69.9 ? v : null;
  };
  const tp = /True peak:\s*Peak:\s*(-?[\d.]+|-inf) dBFS/.exec(s);
  const sp = /Sample peak:\s*Peak:\s*(-?[\d.]+|-inf) dBFS/.exec(s);
  return {
    I: num(/I:\s*(-?[\d.]+) LUFS/),
    LRA: num(/LRA:\s*(-?[\d.]+) LU/),
    TP: tp && tp[1] !== "-inf" ? parseFloat(tp[1]) : null,
    samplePeak: sp && sp[1] !== "-inf" ? parseFloat(sp[1]) : null,
  };
}

/** Full analysis of a sound file. */
export function analyzeFile(file: string): SoundAnalysis {
  const st = decodePcm(file, { channels: 2 });
  const mono = new Float32Array(st.length / 2);
  for (let i = 0; i < mono.length; i++) mono[i] = (st[2 * i] + st[2 * i + 1]) / 2;
  const a = analyzeSamples(mono, SR, 2);
  // level metrics from the louder channel (a downmix under-reads panned or decorrelated material)
  let peak = 0;
  let clipped = 0;
  for (let i = 0; i < st.length; i++) {
    const v = Math.abs(st[i]);
    if (v > peak) peak = v;
    if (v >= 0.999) clipped++;
  }
  const L = a.durationSec >= 0.4 ? loudness(file).I : null;
  return { ...a, peakDb: round(db(peak), 2), crestDb: round(db(peak) - a.rmsDb, 2), clippedSamples: clipped, lufs: L };
}

/** Mono-compatibility: loss (dB) of the mid signal vs the stereo pair's mean channel energy. */
export function monoLossDb(stereo: Float32Array): number {
  let eLR = 0;
  let eM = 0;
  for (let i = 0; i < stereo.length; i += 2) {
    const l = stereo[i];
    const r = stereo[i + 1];
    eLR += (l * l + r * r) / 2;
    const m = (l + r) / 2;
    eM += m * m;
  }
  return eLR > 0 ? round(db(Math.sqrt(eLR)) - db(Math.sqrt(eM)), 2) : 0;
}

export const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
