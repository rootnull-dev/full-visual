/**
 * Audio QC + A/B comparison of two finished videos (or audio files) of the same project — measurements only.
 *
 * - loudness: integrated LUFS, LRA, true peak (EBU R128, 4x oversampled) on the encoded file
 * - clipping: samples at |x| ≥ 0.999, sample peak
 * - voice clarity: per 400 ms speech window, voice level vs everything else. The background is the residual after a
 *   per-window least-squares fit of the voice reference (robust to dynamic loudness processing), so both versions are
 *   measured the same way. ≥ 12 dB comfortable, 6–12 ok, < 6 masked risk (real-sound audibility bands, inverted).
 * - sync (detected): for every SFX the plan says should land on a visual moment, find it in the residual near the
 *   expected time: onset (≥ 6 dB rise over the 300→20 ms bed) or loudest point; OK ≤ 40 ms, near ≤ 100 ms
 *   (earshot timeline.py). Prominence = level over that bed (≥ 6 clear, 3–6 ok, 0–3 barely, < 0 masked).
 * - design: anchor-to-visual-event error, coverage of transitions/events, machine-gun repeats (≥ 4 uses of one sound
 *   with gain SD < 0.5 dB), first sound, longest silence between sounds.
 * - mono loss, head/tail level, position of the loudest moment (< 85 % of runtime).
 */
import { db, decodePcm, envelopeDb, loudness, monoLossDb, round, SR } from "./analyze";
import type { Interval } from "./planner";

export type Expect = { t: number; anchor: "onset" | "peak"; sound: string; kind: string };

export type SideReport = {
  label: string;
  file: string;
  loudness: { I: number | null; LRA: number | null; TP: number | null; samplePeak: number | null };
  clippedSamples: number;
  clarity: { windows: number; medianDb: number; p10Db: number; maskedPct: number; under12Pct: number } | null;
  /** exact, from stems: voice vs everything else per 400 ms speech window */
  clarityStems: { windows: number; medianDb: number; p10Db: number; maskedPct: number; under12Pct: number } | null;
  sync: { checked: number; ok: number; near: number; missed: number; underVoice: number; globalLagMs: number | null; medianAbsMs: number | null; maxAbsMs: number | null; prominenceMedianDb: number | null; masked: number; details: Array<{ sound: string; kind: string; t: number; errMs: number | null; status: string; promDb: number | null }> };
  design: { sounds: number; perMinute: number; anchorErrMedianMs: number | null; within40msPct: number | null; eventsCoveredPct: number; machineGun: string[]; firstSoundSec: number | null; longestGapSec: number };
  monoLossDb: number;
  headDb: number;
  tailDb: number;
  loudestAtPct: number;
};

const median = (a: number[]) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const pct = (a: number[], p: number) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

/** best lag (samples) of ref inside mix, coarse envelope cross-correlation ±maxMs */
export function findLag(mix: Float32Array, ref: Float32Array, sr: number, maxMs = 300): number {
  const hop = Math.round(sr * 0.002);
  const env = (x: Float32Array) => {
    const n = Math.floor(x.length / hop);
    const e = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = 0; k < hop; k++) s += x[i * hop + k] ** 2;
      e[i] = Math.log(Math.sqrt(s / hop) + 1e-4);
    }
    const m = e.reduce((a, b) => a + b, 0) / Math.max(1, n);
    return e.map((v) => v - m);
  };
  const a = env(mix);
  const b = env(ref);
  const maxL = Math.round(maxMs / 2);
  let best = -Infinity;
  let bestL = 0;
  for (let L = -maxL; L <= maxL; L++) {
    let s = 0;
    let na = 0;
    let nb = 0;
    for (let i = Math.max(0, -L); i < b.length && i + L < a.length; i++) {
      s += a[i + L] * b[i];
      na += a[i + L] ** 2;
      nb += b[i] ** 2;
    }
    const c = s / Math.sqrt(na * nb + 1e-12);
    if (c > best) {
      best = c;
      bestL = L;
    }
  }
  return bestL * hop;
}

/** residual = mix − g_w·ref per window (least squares per 100 ms block, smooth enough for any loudness processing) */
export function residual(mix: Float32Array, ref: Float32Array, lag: number, sr: number): { res: Float32Array; voice: Float32Array } {
  const res = new Float32Array(mix.length);
  const voice = new Float32Array(mix.length);
  const blk = Math.round(sr * 0.1);
  for (let o = 0; o < mix.length; o += blk) {
    let mn = 0;
    let nn = 0;
    const end = Math.min(mix.length, o + blk);
    for (let i = o; i < end; i++) {
      const j = i - lag;
      const r = j >= 0 && j < ref.length ? ref[j] : 0;
      mn += mix[i] * r;
      nn += r * r;
    }
    const g = nn > 1e-9 ? Math.max(0, mn / nn) : 0;
    for (let i = o; i < end; i++) {
      const j = i - lag;
      const r = j >= 0 && j < ref.length ? ref[j] : 0;
      voice[i] = g * r;
      res[i] = mix[i] - g * r;
    }
  }
  return { res, voice };
}

function rmsDb(x: Float32Array, a: number, b: number) {
  let s = 0;
  const lo = Math.max(0, a);
  const hi = Math.min(x.length, b);
  for (let i = lo; i < hi; i++) s += x[i] * x[i];
  return db(Math.sqrt(s / Math.max(1, hi - lo)));
}

export function measureSide(o: {
  label: string;
  file: string;
  voiceRef: string | null;
  speech: Interval[];
  expects: Expect[];
  visualEvents: number[];
  sounds: Array<{ sound: string; anchorT: number; gainDb: number; ambience: boolean }>;
  durationSec: number;
  /** this design's stems from the engine mixer (exact clarity + template-matched placement) */
  stems?: { voice: string | null; fx: string | null; bed: string | null };
}): SideReport {
  const L = loudness(o.file);
  const st = decodePcm(o.file, { channels: 2 });
  let clipped = 0;
  for (let i = 0; i < st.length; i++) if (Math.abs(st[i]) >= 0.999) clipped++;
  const mono = new Float32Array(st.length / 2);
  for (let i = 0; i < mono.length; i++) mono[i] = (st[2 * i] + st[2 * i + 1]) / 2;

  let clarity: SideReport["clarity"] = null;
  let bg: Float32Array = mono;
  if (o.voiceRef) {
    const ref = decodePcm(o.voiceRef, { channels: 1 });
    const lag = findLag(mono, ref, SR);
    const { res, voice } = residual(mono, ref, lag, SR);
    bg = res;
    const w = Math.round(SR * 0.4);
    const vals: number[] = [];
    for (const [a, b] of o.speech) {
      for (let t = a; t + 0.4 <= b + 0.001; t += 0.4) {
        const i0 = Math.round(t * SR);
        const v = rmsDb(voice, i0, i0 + w);
        if (v < -60) continue;
        vals.push(v - rmsDb(res, i0, i0 + w));
      }
    }
    clarity = {
      windows: vals.length,
      medianDb: round(median(vals) ?? 0, 1),
      p10Db: round(pct(vals, 10), 1),
      maskedPct: round((100 * vals.filter((v) => v < 6).length) / Math.max(1, vals.length), 1),
      under12Pct: round((100 * vals.filter((v) => v < 12).length) / Math.max(1, vals.length), 1),
    };
  }

  // exact clarity from stems
  let clarityStems: SideReport["clarityStems"] = null;
  let fxStem: Float32Array | null = null;
  let voiceStem: Float32Array | null = null;
  if (o.stems?.voice) {
    const v = decodePcm(o.stems.voice, { channels: 1 });
    const f = o.stems.fx ? decodePcm(o.stems.fx, { channels: 1 }) : null;
    const b = o.stems.bed ? decodePcm(o.stems.bed, { channels: 1 }) : null;
    fxStem = f;
    voiceStem = v;
    const w = Math.round(SR * 0.4);
    const bgw = new Float32Array(w);
    const vals: number[] = [];
    for (const [a, e] of o.speech)
      for (let t = a; t + 0.4 <= e + 0.001; t += 0.4) {
        const i0 = Math.round(t * SR);
        const V = rmsDb(v, i0, i0 + w);
        if (V < -60) continue;
        for (let k = 0; k < w; k++) bgw[k] = (f?.[i0 + k] ?? 0) + (b?.[i0 + k] ?? 0);
        vals.push(V - rmsDb(bgw, 0, w));
      }
    clarityStems = {
      windows: vals.length,
      medianDb: round(Math.min(60, median(vals) ?? 0), 1),
      p10Db: round(Math.min(60, pct(vals, 10)), 1),
      maskedPct: round((100 * vals.filter((x) => x < 6).length) / Math.max(1, vals.length), 1),
      under12Pct: round((100 * vals.filter((x) => x < 12).length) / Math.max(1, vals.length), 1),
    };
  }

  // placement in the delivered file: template-match the design's fx stem around each cue against the render's
  // background residual (1 ms log-envelopes, ±150 ms) — robust to layered sounds; falls back to onset/peak detection
  const hopMs = 5;
  const env = envelopeDb(bg, SR, 10, hopMs);
  const at = (sec: number) => Math.max(0, Math.min(env.length - 1, Math.round((sec * 1000) / hopMs)));
  const env1 = (x: Float32Array, a: number, n: number) => {
    const hop = SR / 1000;
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s2 = 0;
      const o0 = Math.round((a + i) * hop);
      for (let k = 0; k < hop; k++) s2 += (x[o0 + k] ?? 0) ** 2;
      out[i] = Math.log(Math.sqrt(s2 / hop) + 1e-5);
    }
    return out;
  };
  const details: SideReport["sync"]["details"] = [];
  for (const e of o.expects) {
    const bed = Array.from(env.slice(at(e.t - 0.3), at(e.t - 0.02)));
    const bedDb = median(bed) ?? -90;
    let pk = -Infinity;
    for (let i = at(e.t - 0.25); i <= at(e.t + 0.25); i++) pk = Math.max(pk, env[i]);
    const promDb = round(pk - bedDb, 1);
    let errMs: number | null = null;
    if (fxStem) {
      // template = the mixed SFX where it is within 30 dB of its own peak (short pops/ticks are 30–130 ms long; a fixed
      // window would be mostly silence and lock onto voice leakage), floor-clipped log envelope, ±150 ms search
      const full = env1(fxStem, Math.round(e.t * 1000) - 60, 360);
      const mx = Math.max(...full);
      let lo = full.findIndex((v) => v > mx - 3.45); // ln: 30 dB ≈ 3.45 nepers of amplitude
      let hi = full.length - 1 - [...full].reverse().findIndex((v) => v > mx - 3.45);
      lo = Math.max(0, lo - 15);
      hi = Math.min(full.length - 1, Math.max(hi + 15, lo + 40));
      const n = hi - lo + 1;
      const floor = mx - 4.6; // 40 dB below the template peak
      const T0 = Array.from(full.slice(lo, hi + 1), (v) => Math.max(v, floor));
      const tm = T0.reduce((a, b) => a + b, 0) / n;
      const T = T0.map((v) => v - tm);
      // a sound buried far under the voice can't be located in a finished mix: report it, don't score it
      const a0 = Math.round(((e.t * 1000 - 60 + lo) / 1000) * SR);
      const a1 = a0 + Math.round((n / 1000) * SR);
      const overVoice = voiceStem ? rmsDb(fxStem, a0, a1) - rmsDb(voiceStem, a0, a1) : 0;
      if (overVoice < -6) {
        details.push({ sound: e.sound, kind: e.kind, t: round(e.t, 3), errMs: null, promDb, status: "under voice" });
        continue;
      }
      const segStart = Math.round(e.t * 1000) - 60 + lo - 150;
      const seg = env1(bg, segStart, n + 300);
      let best = -Infinity;
      let bestL = 0;
      for (let L = -150; L <= 150; L++) {
        let sxy = 0;
        let sxx = 0;
        let syy = 0;
        let ym = 0;
        for (let i = 0; i < n; i++) ym += Math.max(seg[i + 150 + L], floor);
        ym /= n;
        for (let i = 0; i < n; i++) {
          const y = Math.max(seg[i + 150 + L], floor) - ym;
          sxy += T[i] * y;
          sxx += T[i] * T[i];
          syy += y * y;
        }
        const r = sxy / Math.sqrt(sxx * syy + 1e-12);
        if (r > best) [best, bestL] = [r, L];
      }
      errMs = best >= 0.4 ? bestL : null;
    } else if (e.anchor === "peak") {
      let pkI = at(e.t - 0.25);
      for (let i = at(e.t - 0.25); i <= at(e.t + 0.25); i++) if (env[i] > env[pkI]) pkI = i;
      if (pk - bedDb >= 3) errMs = pkI * hopMs - e.t * 1000;
    } else {
      for (let i = at(e.t - 0.15); i <= at(e.t + 0.15); i++)
        if (env[i] - bedDb >= 6) {
          errMs = i * hopMs - e.t * 1000;
          break;
        }
    }
    const a = errMs === null ? null : Math.abs(errMs);
    details.push({ sound: e.sound, kind: e.kind, t: round(e.t, 3), errMs: errMs === null ? null : Math.round(errMs), promDb, status: a === null ? "missed" : a <= 40 ? "ok" : a <= 100 ? "near" : "off" });
  }
  const errs = details.filter((d) => d.errMs !== null).map((d) => Math.abs(d.errMs!));
  const proms = details.map((d) => d.promDb ?? 0);

  // design-level: does each sound's anchor land on a visual moment?
  const oneShots = o.sounds.filter((s) => !s.ambience);
  const anchorErr = oneShots.map((s) => Math.min(...o.visualEvents.map((v) => Math.abs(v - s.anchorT) * 1000), 1e9));
  const covered = o.visualEvents.filter((v) => oneShots.some((s) => Math.abs(s.anchorT - v) <= 0.1)).length;
  const bySound = new Map<string, number[]>();
  for (const s of oneShots) bySound.set(s.sound, [...(bySound.get(s.sound) ?? []), s.gainDb]);
  const machineGun = [...bySound.entries()]
    .filter(([, g]) => g.length >= 4)
    .filter(([, g]) => {
      const m = g.reduce((a, b) => a + b, 0) / g.length;
      return Math.sqrt(g.reduce((a, b) => a + (b - m) ** 2, 0) / g.length) < 0.5;
    })
    .map(([k, g]) => `${k}×${g.length}`);
  const times = oneShots.map((s) => s.anchorT).sort((a, b) => a - b);
  let gap = times.length ? times[0] : o.durationSec;
  for (let i = 1; i < times.length; i++) gap = Math.max(gap, times[i] - times[i - 1]);
  if (times.length) gap = Math.max(gap, o.durationSec - times[times.length - 1]);

  // loudest 400 ms moment
  const w4 = Math.round(SR * 0.4);
  let loud = -Infinity;
  let loudI = 0;
  for (let i = 0; i + w4 <= mono.length; i += Math.round(SR * 0.1)) {
    const v = rmsDb(mono, i, i + w4);
    if (v > loud) [loud, loudI] = [v, i];
  }
  return {
    label: o.label,
    file: o.file,
    loudness: L,
    clippedSamples: clipped,
    clarity,
    clarityStems,
    sync: {
      checked: details.filter((d) => d.status !== "under voice").length,
      underVoice: details.filter((d) => d.status === "under voice").length,
      globalLagMs: fxStem ? Math.round((findLag(bg, fxStem, SR, 200) / SR) * 1000) : null,
      ok: details.filter((d) => d.status === "ok").length,
      near: details.filter((d) => d.status === "near").length,
      missed: details.filter((d) => d.status === "missed" || d.status === "off").length,
      medianAbsMs: errs.length ? Math.round(median(errs)!) : null,
      maxAbsMs: errs.length ? Math.round(Math.max(...errs)) : null,
      prominenceMedianDb: proms.length ? round(median(proms)!, 1) : null,
      masked: proms.filter((p) => p < 0).length,
      details,
    },
    design: {
      sounds: oneShots.length,
      perMinute: round((oneShots.length / o.durationSec) * 60, 1),
      anchorErrMedianMs: anchorErr.length ? Math.round(median(anchorErr)!) : null,
      within40msPct: anchorErr.length ? round((100 * anchorErr.filter((e) => e <= 40).length) / anchorErr.length, 1) : null,
      eventsCoveredPct: round((100 * covered) / Math.max(1, o.visualEvents.length), 1),
      machineGun,
      firstSoundSec: times.length ? round(times[0], 2) : null,
      longestGapSec: round(gap, 2),
    },
    monoLossDb: monoLossDb(st),
    headDb: round(rmsDb(mono, 0, Math.round(SR * 0.005)), 1),
    tailDb: round(rmsDb(mono, mono.length - Math.round(SR * 0.05), mono.length), 1),
    loudestAtPct: round((100 * (loudI + w4 / 2)) / mono.length, 1),
  };
}

type Row = { metric: string; a: string; b: string; better: "A" | "B" | "=" | "—"; target: string };

export function compareRows(A: SideReport, B: SideReport, target: { lufs: number; tp: number }): Row[] {
  const f = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "—" : String(round(v, d)));
  const closer = (a: number | null, b: number | null, t: number) => (a === null || b === null ? "—" : Math.abs(a - t) + 0.05 < Math.abs(b - t) ? "A" : Math.abs(b - t) + 0.05 < Math.abs(a - t) ? "B" : "=");
  const hi = (a: number | null, b: number | null, eps = 0.05) => (a === null || b === null ? "—" : a > b + eps ? "A" : b > a + eps ? "B" : "=");
  const lo = (a: number | null, b: number | null, eps = 0.05) => hi(b, a, eps) as Row["better"];
  const rows: Row[] = [
    { metric: "Integrated loudness (LUFS)", a: f(A.loudness.I), b: f(B.loudness.I), better: closer(A.loudness.I, B.loudness.I, target.lufs), target: `${target.lufs} ±0.5` },
    { metric: "True peak (dBTP, after AAC)", a: f(A.loudness.TP), b: f(B.loudness.TP), better: A.loudness.TP !== null && B.loudness.TP !== null ? ((A.loudness.TP <= target.tp) === (B.loudness.TP <= target.tp) ? "=" : B.loudness.TP <= target.tp ? "B" : "A") : "—", target: `≤ ${target.tp}` },
    { metric: "Loudness range (LU)", a: f(A.loudness.LRA), b: f(B.loudness.LRA), better: "—", target: "4–10" },
    { metric: "Clipped samples", a: String(A.clippedSamples), b: String(B.clippedSamples), better: lo(A.clippedSamples, B.clippedSamples, 0), target: "0" },
    { metric: "Voice-to-background, median (dB, stems)", a: f(A.clarityStems?.medianDb), b: f(B.clarityStems?.medianDb), better: hi(A.clarityStems?.medianDb ?? null, B.clarityStems?.medianDb ?? null, 0.5), target: "≥ 12" },
    { metric: "Voice-to-background, worst 10 % (dB, stems)", a: f(A.clarityStems?.p10Db), b: f(B.clarityStems?.p10Db), better: hi(A.clarityStems?.p10Db ?? null, B.clarityStems?.p10Db ?? null, 0.5), target: "≥ 6" },
    { metric: "Speech windows under 12 dB / under 6 dB (stems)", a: `${f(A.clarityStems?.under12Pct)} % / ${f(A.clarityStems?.maskedPct)} %`, b: `${f(B.clarityStems?.under12Pct)} % / ${f(B.clarityStems?.maskedPct)} %`, better: lo(A.clarityStems?.under12Pct ?? null, B.clarityStems?.under12Pct ?? null, 0.5), target: "≤ 10 % / ≤ 2 %" },
    { metric: "Voice-to-background in the render (residual est.)", a: f(A.clarity?.medianDb), b: f(B.clarity?.medianDb), better: "—", target: "estimate; leakage-limited" },
    { metric: "SFX bus offset in the file (global, ms)", a: f(A.sync.globalLagMs, 0), b: f(B.sync.globalLagMs, 0), better: lo(Math.abs(A.sync.globalLagMs ?? 0), Math.abs(B.sync.globalLagMs ?? 0), 2), target: "0 ± 2" },
    { metric: "SFX placed on time in the file (≤ 40 ms; measurable)", a: `${A.sync.ok}/${A.sync.checked} (+${A.sync.underVoice} under voice)`, b: `${B.sync.ok}/${B.sync.checked} (+${B.sync.underVoice} under voice)`, better: hi(A.sync.ok / Math.max(1, A.sync.checked), B.sync.ok / Math.max(1, B.sync.checked), 0.02), target: "all" },
    { metric: "SFX placement error in the file, median |ms|", a: f(A.sync.medianAbsMs, 0), b: f(B.sync.medianAbsMs, 0), better: lo(A.sync.medianAbsMs, B.sync.medianAbsMs, 2), target: "≤ 40" },
    { metric: "SFX prominence over bed, median (dB)", a: f(A.sync.prominenceMedianDb), b: f(B.sync.prominenceMedianDb), better: "—", target: "≥ 6" },
    { metric: "Sound anchor → visual event, median (ms)", a: f(A.design.anchorErrMedianMs, 0), b: f(B.design.anchorErrMedianMs, 0), better: lo(A.design.anchorErrMedianMs, B.design.anchorErrMedianMs, 2), target: "≤ 40" },
    { metric: "Anchors within 40 ms of a visual event", a: `${f(A.design.within40msPct)} %`, b: `${f(B.design.within40msPct)} %`, better: hi(A.design.within40msPct, B.design.within40msPct, 1), target: "≥ 90 %" },
    { metric: "Visual events with a sound (±100 ms)", a: `${f(A.design.eventsCoveredPct)} %`, b: `${f(B.design.eventsCoveredPct)} %`, better: "—", target: "budgeted" },
    { metric: "One-shot SFX per minute", a: f(A.design.perMinute), b: f(B.design.perMinute), better: "—", target: "6–22 by intensity" },
    { metric: "Machine-gun repeats (≥ 4×, same gain)", a: A.design.machineGun.join(", ") || "none", b: B.design.machineGun.join(", ") || "none", better: lo(A.design.machineGun.length, B.design.machineGun.length, 0), target: "none" },
    { metric: "Longest gap between sounds (s)", a: f(A.design.longestGapSec), b: f(B.design.longestGapSec), better: "—", target: "≤ 5 (non-voice)" },
    { metric: "Mono loss (dB)", a: f(A.monoLossDb, 2), b: f(B.monoLossDb, 2), better: lo(A.monoLossDb, B.monoLossDb, 0.1), target: "≤ 3.5" },
    { metric: "Head 5 ms / tail 50 ms (dBFS)", a: `${f(A.headDb)} / ${f(A.tailDb)}`, b: `${f(B.headDb)} / ${f(B.tailDb)}`, better: (A.headDb <= -40 && A.tailDb <= -45) === (B.headDb <= -40 && B.tailDb <= -45) ? "=" : B.headDb <= -40 && B.tailDb <= -45 ? "B" : "A", target: "≤ −40 / ≤ −45" },
    { metric: "Loudest moment (% of runtime)", a: `${f(A.loudestAtPct)} %`, b: `${f(B.loudestAtPct)} %`, better: "—", target: "< 85 %" },
  ];
  return rows;
}

export function compareMarkdown(title: string, A: SideReport, B: SideReport, rows: Row[], notes: string[]): string {
  const out = [`# ${title}`, "", `- **A** = ${A.label}: \`${A.file}\``, `- **B** = ${B.label}: \`${B.file}\``, "", "| Metric | A | B | Better | Target |", "|---|---|---|---|---|"];
  for (const r of rows) out.push(`| ${r.metric} | ${r.a} | ${r.b} | ${r.better} | ${r.target} |`);
  out.push("", "Measured by `fv audio compare` (scripts/lib/audio/compare.ts). Clarity (stems) is exact: each design's voice stem vs its SFX + bed stems, rendered by the same engine mixer (A rebuilt from its storyboard without clarity processing). Placement = each design's SFX stem template-matched against its own render's background (render minus a per-window voice fit), so it measures where the sounds actually are in the delivered file. The residual clarity row is leakage-limited and only indicative.", "");
  if (notes.length) out.push("## Notes", "", ...notes.map((n) => `- ${n}`), "");
  for (const s of [A, B]) {
    out.push(`## ${s.label}: per-SFX placement in the file`, "", "| t (s) | sound | kind | error (ms) | status | prominence (dB) |", "|---|---|---|---|---|---|");
    for (const d of s.sync.details) out.push(`| ${d.t} | ${d.sound} | ${d.kind} | ${d.errMs ?? "—"} | ${d.status} | ${d.promDb ?? "—"} |`);
    out.push("");
  }
  return out.join("\n");
}
