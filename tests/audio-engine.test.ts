import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeSamples, decodePcm, fft, spectrum } from "../scripts/lib/audio/analyze";
import { findLag } from "../scripts/lib/audio/compare";
import { checkLicense, licenseInfo } from "../scripts/lib/audio/licence";
import { duckExpr, mixAudio, probeDuration } from "../scripts/lib/audio/mix";
import { applyDensity, classify, mergeSfx, silenceAfter, speechIntervals, wordRef, type AudioPlan, type Cue } from "../scripts/lib/audio/planner";
import { DEFAULT_AUDIO_PREFS, mergeAudioPrefs } from "../src/schemas/audio";
import type { SfxEvent } from "../src/schemas/storyboard";
import type { Word } from "../src/schemas/words";

const SR = 48000;
const word = (id: number, start: number, end: number): Word => ({ id, text: `w${id}`, word: `w${id}`, punct: "", sentence: 0, paragraph: 0, start, end, confidence: 1 });
const cue = (t: number, kind: Cue["kind"], priority: number, scene = "s1"): Cue => ({ t, kind, priority, scene, source: `event:${scene}/${t}`, text: kind, reason: kind });
const sfx = (o: Partial<SfxEvent> & { at: SfxEvent["at"]; sound: string }): SfxEvent => ({ gainDb: -6, fadeIn: 0, fadeOut: 0, loop: false, ...o });

describe("licence policy", () => {
  it("allows original, CC0, public domain and CC BY", () => {
    for (const c of ["original", "cc0", "pdm", "by"]) expect(checkLicense(c).ok).toBe(true);
    expect(checkLicense("by").attributionRequired).toBe(true);
    expect(checkLicense("cc0").attributionRequired).toBe(false);
  });
  it("blocks non-commercial, no-derivatives, share-alike, sampling and unknown", () => {
    expect(checkLicense("by-nc").ok).toBe(false);
    expect(checkLicense("by-nc").reason).toMatch(/non-commercial/);
    expect(checkLicense("by-nd").reason).toMatch(/derivatives/);
    expect(checkLicense("by-sa").reason).toMatch(/share-alike/);
    expect(checkLicense("sampling+").ok).toBe(false);
    expect(checkLicense("mystery").reason).toMatch(/unknown/);
  });
  it("builds a credit line with creator and source", () => {
    const l = licenseInfo({ code: "BY", version: "4.0", title: "Door", creator: "someone", landingUrl: "https://freesound.org/s/1/" });
    expect(l.code).toBe("by");
    expect(l.commercial).toBe(true);
    expect(l.attribution).toContain('"Door" by someone');
    expect(l.attribution).toContain("https://freesound.org/s/1/");
  });
});

describe("audio prefs", () => {
  it("layers brand then project over the defaults without dropping unset keys", () => {
    const p = mergeAudioPrefs({ intensity: "rich", levels: { impact: 6 } }, { levels: { ui: -4 }, music: { enabled: true } });
    expect(p.intensity).toBe("rich");
    expect(p.levels.impact).toBe(6);
    expect(p.levels.ui).toBe(-4);
    expect(p.levels.transition).toBe(DEFAULT_AUDIO_PREFS.levels.transition);
    expect(p.music.enabled).toBe(true);
    expect(p.music.duckDb).toBe(DEFAULT_AUDIO_PREFS.music.duckDb);
    // defaults are not mutated
    expect(DEFAULT_AUDIO_PREFS.intensity).toBe("balanced");
  });
});

describe("planner", () => {
  it("classifies visual events into sound families", () => {
    expect(classify("earbud parts separate").kind).toBe("mechanical");
    expect(classify("title reveal").kind).toBe("reveal");
    expect(classify("counter counts up to 30").kind).toBe("data");
    expect(classify("label appears").kind).toBe("ui");
    expect(classify("nothing in particular").priority).toBe(1);
  });

  it("respects the density budget and the minimum gap", () => {
    const cues = Array.from({ length: 60 }, (_, i) => cue(i * 0.5 + 0.2, "ui", 2, `s${Math.floor(i / 10)}`));
    const out = applyDensity(cues, 30, "minimal"); // 12/min → 6 for 30 s
    const kept = out.filter((c) => c.kept);
    expect(kept.length).toBe(6);
    const ts = kept.map((c) => c.t).sort((a, b) => a - b);
    for (let i = 1; i < ts.length; i++) expect(ts[i] - ts[i - 1]).toBeGreaterThanOrEqual(0.25);
    expect(out.filter((c) => !c.kept).every((c) => c.drop)).toBe(true);
    expect(applyDensity(cues, 30, "off").some((c) => c.kept)).toBe(false);
  });

  it("layers only a priority-3 event on a transition", () => {
    const out = applyDensity([cue(5, "transition", 3), cue(5.1, "impact", 3), cue(5.12, "ui", 2, "s2")], 20, "balanced");
    expect(out.find((c) => c.kind === "impact")!.kept).toBe(true);
    expect(out.find((c) => c.kind === "ui")!.kept).toBe(false);
  });

  it("fills long holes and puts a sound in the first 2 s", () => {
    const cues = [cue(0.8, "ui", 1), cue(1, "transition", 3), cue(6, "ui", 1), cue(11, "transition", 3), cue(16, "ui", 1), cue(19, "transition", 3)];
    // balanced = 8 for 20 s; (at "minimal" the 4-sound budget wins over pacing, by design)
    const out = applyDensity(cues, 20, "balanced");
    const kept = out.filter((c) => c.kept).map((c) => c.t).sort((a, b) => a - b);
    expect(kept[0]).toBeLessThanOrEqual(2);
    expect(out.find((c) => c.t === 16)!.reason).toMatch(/pacing/);
    const times = [0, ...kept, 20];
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeLessThanOrEqual(5.01);
  });

  it("expresses times relative to the preceding word", () => {
    const words = [word(0, 0.5, 0.8), word(1, 1.0, 1.4), word(2, 2.0, 2.3)];
    expect(wordRef(1.0, words)).toBe("w1");
    expect(wordRef(1.234, words)).toBe("w1+0.234");
    expect(wordRef(0.2, words)).toBe(0.2);
    expect(wordRef(9, words)).toBe(9); // > 4 s after the last word: absolute
  });

  it("finds speech intervals and silence", () => {
    const iv = speechIntervals([word(0, 0, 0.4), word(1, 0.5, 0.9), word(2, 2, 2.5)]);
    expect(iv).toEqual([
      [0, 0.9],
      [2, 2.5],
    ]);
    expect(silenceAfter(iv, 1.2)).toBeCloseTo(0.8, 5);
    expect(silenceAfter(iv, 0.5)).toBe(0);
    expect(silenceAfter(iv, 3)).toBe(Infinity);
  });

  it("re-planning keeps hand-placed sounds and replaces auto ones", () => {
    const existing = [sfx({ at: 1, sound: "pop" }), sfx({ at: 2, sound: "tick", auto: true })];
    const plan = { sfx: [sfx({ at: 3, sound: "whoosh", auto: true })] } as unknown as AudioPlan;
    expect(mergeSfx(existing, plan).map((e) => e.sound)).toEqual(["pop", "whoosh"]);
    expect(mergeSfx(existing, plan, "replace-all").map((e) => e.sound)).toEqual(["whoosh"]);
  });

  it("builds a music duck expression that is unity outside speech", () => {
    const e = duckExpr([[1, 2]], -8, [5]);
    expect(e.startsWith("pow(10,(")).toBe(true);
    expect(e).toContain("-8*min(1,");
    expect(e).toContain("-7*min(1,");
    expect(duckExpr([], -8)).toBe("pow(10,(0+0)/20)");
  });
});

describe("analysis", () => {
  it("measures onset, peak and level of a synthetic click", () => {
    const x = new Float32Array(SR * 0.5);
    const at = Math.round(SR * 0.1);
    for (let i = 0; i < SR * 0.05; i++) x[at + i] = 0.5 * Math.exp(-i / (SR * 0.008)) * Math.sin((2 * Math.PI * 2000 * i) / SR);
    const a = analyzeSamples(x, SR);
    expect(a.durationSec).toBeCloseTo(0.5, 3);
    expect(a.peakDb).toBeGreaterThan(-7);
    expect(a.peakDb).toBeLessThan(-5.9);
    expect(Math.abs(a.onsetSec - 0.1)).toBeLessThanOrEqual(0.01);
    expect(a.clippedSamples).toBe(0);
    expect(a.silenceHeadSec).toBeGreaterThan(0.08);
  });

  it("finds the centroid of a sine and inverts an FFT", () => {
    const n = 4096;
    const x = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = Math.sin((2 * Math.PI * 1000 * i) / SR);
    expect(Math.abs(spectrum(x, SR).centroidHz - 1000)).toBeLessThan(60);
    const re = new Float64Array(8).map((_, i) => i);
    const im = new Float64Array(8);
    fft(re, im);
    expect(re[0]).toBeCloseTo(28, 6); // DC = sum of 0..7
  });

  it("finds the lag of a delayed signal", () => {
    const ref = new Float32Array(SR);
    for (let k = 0; k < 6; k++) for (let i = 0; i < 2000; i++) ref[k * 7000 + 1000 + i] = Math.exp(-i / 300) * (i % 2 ? 1 : -1);
    const lag = Math.round(SR * 0.05);
    const mix = new Float32Array(SR + lag);
    mix.set(ref, lag);
    expect(Math.abs(findLag(mix, ref, SR) - lag)).toBeLessThanOrEqual(Math.round(SR * 0.002));
  });
});

describe("mixer (ffmpeg)", () => {
  it("places a one-shot on its sample and keeps the bus the video's length", () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), "fv-mix-"));
    try {
      const words = [word(0, 0.5, 0.9)];
      const r = mixAudio(
        { id: "test", durationSec: 3, narration: null, sfx: [sfx({ at: "w0+0.5", sound: "pop", gainDb: -6 })], music: null, words, clarity: false, target: { lufs: -14, truePeakDb: -1 } },
        out,
      );
      const fx = path.resolve(r.stems.fx!.startsWith("/") ? r.stems.fx! : path.join(process.cwd(), r.stems.fx!));
      expect(Math.abs(probeDuration(fx) - 3)).toBeLessThan(0.002);
      const x = decodePcm(fx, { channels: 1 });
      const pop = decodePcm(path.join(process.cwd(), "public/sfx/pop.wav"), { channels: 1 });
      let popOn = 0;
      const popMax = pop.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      while (popOn < pop.length && Math.abs(pop[popOn]) < popMax * 0.05) popOn++;
      let on = 0;
      const max = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      while (on < x.length && Math.abs(x[on]) < max * 0.05) on++;
      // w0 (0.5 s) + 0.5 s → the file starts at exactly 1.000 s
      expect(Math.abs((on - popOn) / SR - 1.0)).toBeLessThan(0.001);
      expect(r.master_.I).not.toBeNull();
      // a lone transient is limiter-bound: never louder than the target, true peak under the ceiling
      expect(r.master_.I!).toBeLessThanOrEqual(-13.7);
      expect(r.master_.TP!).toBeLessThanOrEqual(-1);
    } finally {
      fs.rmSync(out, { recursive: true, force: true });
    }
  }, 60000);
});
