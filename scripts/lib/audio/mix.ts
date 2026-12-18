/**
 * Audio-only mixer and mastering, independent of the visual render.
 *
 *   voice bus  narration → clarity chain (HPF 80 Hz, −2 dB @ 250 Hz mud, +2 dB @ 3.2 kHz presence, 2.5:1 comp)
 *              → gain-compensated back to the narration's own loudness (so planner levels stay valid)
 *   fx bus     one-shot SFX at sample-accurate times (time refs resolved in seconds, not frames)
 *   bed bus    ambience loops + music, music ducked by a word-timed envelope and stopped down before big hits
 *   master     sum → HPF 28 Hz → 2:1 glue comp above −14 dBFS → gain to target LUFS → true-peak limiter
 *              (lookahead, ceiling TP − 0.8 dB) → 3 ms head fade / tail fade → verify; AAC overshoot → dip and redo.
 * (chain values: real-sound master.py, real-sfx output gate; see THIRD_PARTY.md)
 *
 * Buses are cached by content hash in cache/audio-mix, so changing one SFX re-renders only the fx bus.
 * `remux` swaps the audio of an existing MP4 with `-c:v copy` — Three.js / Blender / Remotion visuals are untouched.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { SfxEvent } from "../../../src/schemas/storyboard";
import type { Word } from "../../../src/schemas/words";
import { resolveSeconds } from "../../../src/storyboard/timeline";
import { CACHE_DIR, PUBLIC_DIR, ROOT, sha256, writeJson } from "../util";
import { loudness, round } from "./analyze";
import { speechIntervals, type Interval } from "./planner";

export type MixInput = {
  id: string;
  durationSec: number;
  narration: { file: string; gainDb: number } | null;
  sfx: SfxEvent[];
  music: { src: string; gainDb: number; duckDb: number } | null;
  words: Word[];
  clarity: boolean;
  target: { lufs: number; truePeakDb: number };
  /** hits (seconds) before which the music stops down */
  hits?: number[];
};

export type MixResult = {
  dir: string;
  master: string;
  stems: { voice: string | null; fx: string | null; bed: string | null };
  voiceLufs: number | null;
  premix: { I: number | null; TP: number | null; LRA: number | null };
  master_: { I: number | null; TP: number | null; LRA: number | null; samplePeak: number | null };
  gainDb: number;
  items: Array<{ sound: string; start: number; dur: number | null; gainDb: number; bus: "fx" | "bed" }>;
  cached: string[];
};

const MIX_CACHE = path.join(CACHE_DIR, "audio-mix");

function ff(args: string[], what: string) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-v", "error", "-y", ...args], { cwd: ROOT, encoding: "utf8", maxBuffer: 1024 * 1024 * 64 });
  if (r.status !== 0) throw new Error(`ffmpeg (${what}) failed: ${r.stderr.slice(-800)}`);
}

const fileKey = (f: string) => {
  const s = fs.statSync(f);
  return `${path.relative(ROOT, f)}:${s.size}:${Math.round(s.mtimeMs)}`;
};

/** run a filter graph (written to a script file — avoids argv/escaping limits) into a cached 48 kHz stereo WAV */
function renderGraph(inputs: Array<{ file: string; loop?: boolean }>, graph: string, outLabel: string, key: string, cached: string[], name: string, expectSec?: number): string {
  fs.mkdirSync(MIX_CACHE, { recursive: true });
  const h = sha256(JSON.stringify({ v: 4, key, graph, inputs: inputs.map((i) => [fileKey(i.file), i.loop ?? false]) })).slice(0, 20);
  const out = path.join(MIX_CACHE, `${name}-${h}.wav`);
  if (fs.existsSync(out)) {
    cached.push(name);
    return out;
  }
  const script = path.join(MIX_CACHE, `${name}-${h}.graph.txt`);
  fs.writeFileSync(script, graph);
  const args: string[] = [];
  for (const i of inputs) {
    if (i.loop) args.push("-stream_loop", "-1");
    args.push("-i", i.file);
  }
  ff([...args, "-/filter_complex", script, "-map", `[${outLabel}]`, "-ac", "2", "-ar", "48000", "-c:a", "pcm_f32le", out + ".tmp.wav"], name);
  // a bus that comes out shorter/longer than the video has lost its timing (e.g. a dropped leading gap) — never cache it
  const got = probeDuration(out + ".tmp.wav");
  if (expectSec !== undefined && Math.abs(got - expectSec) > 0.002) {
    fs.rmSync(out + ".tmp.wav", { force: true });
    throw new Error(`${name} bus is ${got.toFixed(4)} s, expected ${expectSec.toFixed(4)} s — timing would be shifted`);
  }
  fs.renameSync(out + ".tmp.wav", out);
  return out;
}

const norm = "aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo";

export function probeDuration(f: string): number {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" });
  if (r.error || r.status !== 0) throw new Error(`ffprobe failed on ${f}: ${r.error?.message ?? r.stderr?.toString().trim()} (is FFmpeg installed?)`);
  return parseFloat(String(r.stdout).trim());
}

/** exact seconds of an sfx time ref (word refs keep sub-frame precision) */
export function refSeconds(ref: SfxEvent["at"], words: Map<number, Word>): number {
  return resolveSeconds(ref, { words });
}

/** volume expression: −duckDb while speaking (80 ms attack, 300 ms release), −stopDb in the 0.4 s before each hit */
export function duckExpr(speech: Interval[], duckDb: number, hits: number[] = [], stopDb = -7): string {
  const sp = speech.map(([a, b]) => `clip((t-${(a - 0.08).toFixed(3)})/0.08,0,1)*clip((${(b + 0.3).toFixed(3)}-t)/0.3,0,1)`);
  const hs = hits.map((h) => `clip((t-${(h - 0.45).toFixed(3)})/0.08,0,1)*clip((${h.toFixed(3)}-t)/0.02,0,1)`);
  const s = sp.length ? `${duckDb}*min(1,${sp.join("+")})` : "0";
  const p = hs.length ? `${stopDb}*min(1,${hs.join("+")})` : "0";
  return `pow(10,(${s}+${p})/20)`;
}

export function mixAudio(m: MixInput, outDir: string): MixResult {
  fs.mkdirSync(outDir, { recursive: true });
  const cached: string[] = [];
  const words = new Map(m.words.map((w) => [w.id, w]));
  const D = m.durationSec;
  const items: MixResult["items"] = [];

  // ---------------- voice
  let voice: string | null = null;
  let voiceLufs: number | null = null;
  if (m.narration) {
    const raw = loudness(m.narration.file).I;
    voiceLufs = raw !== null ? raw + m.narration.gainDb : null;
    const chain = m.clarity
      ? "highpass=f=80:p=2,equalizer=f=250:t=q:w=1.0:g=-2,equalizer=f=3200:t=q:w=1.2:g=2,acompressor=threshold=-24dB:ratio=2.5:attack=8:release=120:knee=4"
      : "anull";
    const pass1 = renderGraph([{ file: m.narration.file }], `[0:a]${norm},${chain},volume=${m.narration.gainDb}dB,apad,atrim=0:${D.toFixed(4)}[v]`, "v", `voice:${m.clarity}`, cached, "voice-proc", D);
    // gain-compensate the chain so the voice keeps its measured loudness (planner levels are relative to it)
    const after = loudness(pass1).I;
    const comp = raw !== null && after !== null ? round(raw + m.narration.gainDb - after, 2) : 0;
    voice = renderGraph([{ file: pass1 }], `[0:a]volume=${comp}dB[v]`, "v", `voicecomp:${comp}`, cached, "voice");
  }

  // ---------------- fx + bed buses
  const fxIn: Array<{ file: string; loop?: boolean }> = [];
  const fxG: string[] = [];
  const bedIn: Array<{ file: string; loop?: boolean }> = [];
  const bedG: string[] = [];
  for (const e of m.sfx) {
    const file = path.join(PUBLIC_DIR, "sfx", `${e.sound}.wav`);
    if (!fs.existsSync(file)) throw new Error(`sfx "${e.sound}" not found at public/sfx/${e.sound}.wav`);
    const at = refSeconds(e.at, words);
    const until = e.until !== undefined ? refSeconds(e.until, words) : null;
    const isBed = e.loop || e.role === "ambience";
    const ins = isBed ? bedIn : fxIn;
    const g = isBed ? bedG : fxG;
    const k = ins.length;
    ins.push({ file, loop: e.loop });
    const headTrim = at < 0 ? -at : 0;
    const start = Math.max(0, at);
    let len = until !== null ? until - start : e.loop ? D - start : null;
    if (len !== null) len = Math.max(0.01, Math.min(len, D - start));
    const parts = [norm];
    if (headTrim > 0 || len !== null) parts.push(`atrim=${headTrim.toFixed(4)}${len !== null ? `:${(headTrim + len).toFixed(4)}` : ""}`, "asetpts=PTS-STARTPTS");
    if (e.fadeIn > 0) parts.push(`afade=t=in:st=0:d=${e.fadeIn}`);
    if (len !== null) {
      // trims always end on a fade (≥ 30 ms) so nothing is chopped with a click
      const fo = Math.min(len, Math.max(e.fadeOut, 0.03));
      parts.push(`afade=t=out:st=${(len - fo).toFixed(4)}:d=${fo.toFixed(4)}`);
    } else {
      // untrimmed one-shot: always end on a fade (≥ 10 ms) — some library files stop abruptly (screen: chopped tail).
      // (not areverse: with amix it drops the leading timestamp gap and shifts the whole bus early)
      const fd = probeDuration(file) - headTrim;
      const fo = Math.min(fd, Math.max(0.01, e.fadeOut));
      parts.push(`afade=t=out:st=${Math.max(0, fd - fo).toFixed(4)}:d=${fo.toFixed(4)}`);
    }
    parts.push(`volume=${e.gainDb}dB`, `adelay=${Math.round(start * 48000)}S:all=1`);
    g.push(`[${k}:a]${parts.join(",")}[${isBed ? "b" : "f"}${k}]`);
    items.push({ sound: e.sound, start: round(start, 4), dur: len !== null ? round(len, 3) : null, gainDb: e.gainDb, bus: isBed ? "bed" : "fx" });
  }
  const sumTo = (n: number, pre: string, out: string) =>
    n === 0 ? "" : n === 1 ? `[${pre}0]aresample=async=1:first_pts=0,apad,atrim=0:${D.toFixed(4)}[${out}]` : `${Array.from({ length: n }, (_, i) => `[${pre}${i}]`).join("")}amix=inputs=${n}:normalize=0:dropout_transition=0,aresample=async=1:first_pts=0,apad,atrim=0:${D.toFixed(4)}[${out}]`;

  const fx = fxIn.length ? renderGraph(fxIn, `${fxG.join(";\n")};\n${sumTo(fxIn.length, "f", "fx")}`, "fx", "fx", cached, "fx", D) : null;

  const speech = speechIntervals(m.words);
  if (m.music) {
    const file = path.join(PUBLIC_DIR, m.music.src);
    if (!fs.existsSync(file)) throw new Error(`music ${m.music.src} not found in public/`);
    const k = bedIn.length;
    bedIn.push({ file, loop: true });
    const env = duckExpr(speech, m.music.duckDb, m.hits ?? []);
    bedG.push(`[${k}:a]${norm},atrim=0:${D.toFixed(4)},asetpts=PTS-STARTPTS,afade=t=in:d=1.5,afade=t=out:st=${Math.max(0, D - 1.5).toFixed(3)}:d=1.5,volume=${m.music.gainDb}dB,volume='${env}':eval=frame[b${k}]`);
    items.push({ sound: m.music.src, start: 0, dur: round(D, 3), gainDb: m.music.gainDb, bus: "bed" });
  }
  const bed = bedIn.length ? renderGraph(bedIn, `${bedG.join(";\n")};\n${sumTo(bedIn.length, "b", "bed")}`, "bed", "bed", cached, "bed", D) : null;

  // ---------------- premix + master
  const stems = [voice, fx, bed].filter((x): x is string => !!x);
  if (!stems.length) throw new Error("nothing to mix (no narration, sfx or music)");
  const premixIn = stems.map((f) => ({ file: f }));
  const premixG = `${stems.map((_, i) => `[${i}:a]anull[p${i}]`).join(";")};${sumTo(stems.length, "p", "pm")}`;
  const premix = renderGraph(premixIn, premixG, "pm", "premix", cached, "premix", D);
  const pre = loudness(premix);

  // glue + level + limiter; iterate if the encoded true peak overshoots (AAC adds inter-sample peaks)
  const glue = "highpass=f=28:p=2,acompressor=threshold=-14dB:ratio=2:attack=15:release=120:knee=2";
  const glued = renderGraph([{ file: premix }], `[0:a]${glue}[g]`, "g", "glue", cached, "glued");
  const gl = loudness(glued);
  let gain = gl.I !== null ? m.target.lufs - gl.I : 0;
  let ceiling = m.target.truePeakDb - 0.8;
  const master = path.join(outDir, "master.wav");
  let mm = loudness(glued);
  for (let pass = 0; pass < 4; pass++) {
    const lim = Math.pow(10, ceiling / 20);
    ff(["-i", glued, "-af", `volume=${gain.toFixed(3)}dB,alimiter=limit=${lim.toFixed(5)}:attack=4:release=80:level=false:latency=true,afade=t=in:d=0.003,afade=t=out:st=${Math.max(0, D - 0.25).toFixed(3)}:d=0.25`, "-ar", "48000", "-c:a", "pcm_s24le", master], "master");
    mm = loudness(master);
    const aac = path.join(outDir, ".probe.m4a");
    ff(["-i", master, "-c:a", "aac", "-b:a", "256k", aac], "aac probe");
    const enc = loudness(aac);
    fs.rmSync(aac, { force: true });
    const iErr = mm.I !== null ? m.target.lufs - mm.I : 0;
    const tpOver = enc.TP !== null ? enc.TP - m.target.truePeakDb : -1;
    if (Math.abs(iErr) <= 0.3 && tpOver <= 0) break;
    if (tpOver > 0) ceiling -= tpOver + 0.1;
    gain += iErr;
  }

  const res: MixResult = {
    dir: path.relative(ROOT, outDir),
    master: path.relative(ROOT, master),
    stems: { voice: voice && path.relative(ROOT, voice), fx: fx && path.relative(ROOT, fx), bed: bed && path.relative(ROOT, bed) },
    voiceLufs,
    premix: { I: pre.I, TP: pre.TP, LRA: pre.LRA },
    master_: mm,
    gainDb: round(gain, 2),
    items,
    cached,
  };
  writeJson(path.join(outDir, "mix.json"), res);
  return res;
}

/** md5 of the video elementary stream — proves a remux did not touch the picture */
export function videoStreamMd5(file: string): string {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-map", "0:v:0", "-c", "copy", "-f", "md5", "-"], { cwd: ROOT, encoding: "utf8" });
  return r.stdout.trim().replace(/^MD5=/, "");
}

/** Put a new audio track on an existing video without re-encoding the picture. */
export function remux(video: string, audio: string, out: string, bitrate = "256k"): { out: string; videoMd5Before: string; videoMd5After: string; identical: boolean } {
  const dur = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "format=duration", "-of", "csv=p=0", video], { encoding: "utf8" }).stdout.trim();
  ff(["-i", video, "-i", audio, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", bitrate, "-ar", "48000", "-t", dur, "-movflags", "+faststart", out], "remux");
  const a = videoStreamMd5(video);
  const b = videoStreamMd5(out);
  return { out: path.relative(ROOT, out), videoMd5Before: a, videoMd5After: b, identical: a === b && a.length > 0 };
}
