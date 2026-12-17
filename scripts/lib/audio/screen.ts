/**
 * Model-free audit of one sound before it may be approved (the agent cannot listen; a human still should).
 * Thresholds: earshot `sfx check` / real-sound process.md §4 (MIT) and real-sfx output rules.
 *   fail: clipping (any sample ≥ 0.999), chopped tail (last 10 ms > −35 dB re peak), mono loss > 6 dB
 *   warn: harsh (centroid > 6.5 kHz), noisy floor (10th-percentile 10 ms level > −50 dBFS on a one-shot),
 *         head silence > 120 ms on a one-shot (anchoring still works, but it wastes headroom in the timeline),
 *         one-shot longer than 3 s, very quiet (peak < −24 dBFS)
 */
import path from "node:path";
import type { SoundEntry } from "../../../src/schemas/audio";
import { PUBLIC_DIR } from "../util";
import { db, decodePcm, envelopeDb, monoLossDb, round, SR } from "./analyze";

export type Screen = { id: string; verdict: "pass" | "warn" | "fail"; issues: string[]; metrics: Record<string, number> };

export function screenSound(e: SoundEntry): Screen {
  const st = decodePcm(path.join(PUBLIC_DIR, e.file), { channels: 2 });
  const mono = new Float32Array(st.length / 2);
  let peak = 0;
  let clipped = 0;
  for (let i = 0; i < mono.length; i++) {
    mono[i] = (st[2 * i] + st[2 * i + 1]) / 2;
    peak = Math.max(peak, Math.abs(st[2 * i]), Math.abs(st[2 * i + 1]));
    if (Math.abs(st[2 * i]) >= 0.999 || Math.abs(st[2 * i + 1]) >= 0.999) clipped++;
  }
  const peakDb = db(peak);
  const env = envelopeDb(mono, SR, 10, 5);
  const sorted = Array.from(env).sort((a, b) => a - b);
  const floor = sorted[Math.floor(sorted.length * 0.1)] ?? -120;
  let t = 0;
  for (let i = Math.max(0, mono.length - Math.round(SR * 0.01)); i < mono.length; i++) t = Math.max(t, Math.abs(mono[i]));
  const tailRel = db(t) - peakDb;
  const loss = monoLossDb(st);
  const a = e.analysis;
  const oneShot = e.category !== "ambience" && e.category !== "music";
  const fails: string[] = [];
  const warns: string[] = [];
  if (clipped) fails.push(`clipped: ${clipped} sample(s) at full scale`);
  if (!e.loopable && tailRel > -35) fails.push(`chopped tail: last 10 ms at ${round(tailRel, 1)} dB re peak (needs ≤ −35)`);
  if (loss > 6) fails.push(`mono loss ${loss} dB (phasey; > 6 dB)`);
  if (a && a.centroidHz > 6500) warns.push(`harsh: centroid ${a.centroidHz} Hz (> 6.5 kHz) — keep it low in the mix`);
  if (oneShot && floor > -50) warns.push(`noisy floor ${round(floor, 1)} dBFS`);
  if (oneShot && a && a.silenceHeadSec > 0.12) warns.push(`head silence ${a.silenceHeadSec} s`);
  if (oneShot && a && a.durationSec > 3) warns.push(`long one-shot ${a.durationSec} s`);
  if (peakDb < -24) warns.push(`quiet: peak ${round(peakDb, 1)} dBFS`);
  return {
    id: e.id,
    verdict: fails.length ? "fail" : warns.length ? "warn" : "pass",
    issues: [...fails, ...warns],
    metrics: { peakDb: round(peakDb, 2), floorDb: round(floor, 1), tailRelDb: round(tailRel, 1), monoLossDb: loss, clipped },
  };
}
