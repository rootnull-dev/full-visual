/**
 * Workspace voice picker backend: the voice catalogue plus local Kokoro samples.
 *
 * Samples are only ever synthesized with Kokoro (local, free). The first sample of a voice makes Kokoro fetch that
 * voice pack (~0.5 MB) from Hugging Face (hexgrad/Kokoro-82M, Apache-2.0) — no paid provider is ever called here.
 * Samples are cached in cache/voice-samples/<sha256(voice, speed, text)>.wav with measured traits alongside.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { CACHE_DIR, PY, ROOT, sha256 } from "../lib/util";
import { KOKORO_VOICES, LANG_LABEL, PAID_VOICES, SAMPLE_TEXT, kokoroVoiceInfo, type VoiceEntry, type VoiceLang } from "../../src/providers/tts/voices";
import { TTS_PROVIDERS } from "../../src/providers/tts";

export const SAMPLE_DIR = path.join(CACHE_DIR, "voice-samples");
const TOOLS = path.join(ROOT, "tools", "python");

export type Traits = { f0MedianHz: number | null; f0SpreadSemitones: number | null; wordsPerSec: number | null; speechSec: number; durationSec: number };
type SampleMeta = { voice: string; speed: number; text: string; lang: string; traits: Traits | null; at: string };

function exec(args: string[]): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    const p = spawn(PY, ["-I", ...args], { cwd: ROOT, env: { ...process.env, PYTHONWARNINGS: "ignore", TOKENIZERS_PARALLELISM: "false" } });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => resolve({ code: code ?? 1, out, err }));
    p.on("error", (e) => resolve({ code: 1, out, err: String(e) }));
  });
}

/** Which Kokoro languages can actually be spoken here (G2P modules importable). Checked once per server run. */
let langCheck: Promise<Record<VoiceLang, { ok: boolean; reason?: string }>> | null = null;
export function localLanguages() {
  langCheck ??= (async () => {
    const r = await exec([
      "-c",
      "import importlib,json\nres={}\nfor k,m in [('en','misaki.en'),('espeak','misaki.espeak'),('ja','misaki.ja'),('zh','misaki.zh')]:\n  try:\n    importlib.import_module(m); res[k]=None\n  except Exception as e:\n    res[k]=type(e).__name__+': '+str(e)[:80]\nprint(json.dumps(res))",
    ]);
    let m: Record<string, string | null> = {};
    try {
      m = JSON.parse(r.out.trim().split("\n").pop() ?? "{}");
    } catch {
      m = { en: r.err.slice(0, 120) || "python check failed" };
    }
    const st = (k: string) => (k in m && m[k] === null ? { ok: true } : { ok: false, reason: m[k] ?? "not checked" });
    const esp = st("espeak");
    return { en: st("en"), es: esp, fr: esp, hi: esp, it: esp, pt: esp, ja: st("ja"), zh: st("zh") };
  })();
  return langCheck;
}

function sampleKey(voice: string, speed: number, text: string) {
  return sha256(JSON.stringify({ v: 1, voice, speed, text })).slice(0, 24);
}

/** Measured traits of every cached sample, per voice (speed 1 preferred). */
function cachedTraits(): Record<string, Traits> {
  const out: Record<string, { t: Traits; speed: number }> = {};
  if (!fs.existsSync(SAMPLE_DIR)) return {};
  for (const f of fs.readdirSync(SAMPLE_DIR).filter((x) => x.endsWith(".json") && !x.endsWith(".timings.json"))) {
    try {
      const m = JSON.parse(fs.readFileSync(path.join(SAMPLE_DIR, f), "utf8")) as SampleMeta;
      if (!m.traits) continue;
      const prev = out[m.voice];
      if (!prev || Math.abs(m.speed - 1) < Math.abs(prev.speed - 1)) out[m.voice] = { t: m.traits, speed: m.speed };
    } catch {
      /* ignore */
    }
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.t]));
}

/** Descriptive tags from measurements (pitch relative to the voice's register, pace, pitch movement) + published grade. */
export function voiceTags(v: Pick<VoiceEntry, "gender" | "grade">, t: Traits | undefined): string[] {
  const tags: string[] = [];
  if (t?.f0MedianHz) {
    const f = t.f0MedianHz;
    tags.push(v.gender === "male" ? (f < 100 ? "deep" : f < 125 ? "low" : f < 150 ? "mid pitch" : "high") : f < 170 ? "low" : f < 200 ? "mid pitch" : f < 235 ? "high" : "bright");
  }
  if (t?.f0SpreadSemitones != null) tags.push(t.f0SpreadSemitones > 4.5 ? "lively" : t.f0SpreadSemitones < 2.5 ? "steady" : "natural range");
  if (t?.wordsPerSec) tags.push(t.wordsPerSec > 3.0 ? "brisk" : t.wordsPerSec < 2.4 ? "unhurried" : "even pace");
  if (v.grade) tags.push(`grade ${v.grade}`);
  return tags;
}

export async function voiceCatalogue() {
  const langs = await localLanguages();
  const traits = cachedTraits();
  const kokoroOk = TTS_PROVIDERS.kokoro.available();
  const languages = (Object.keys(LANG_LABEL) as VoiceLang[]).map((l) => ({ lang: l, ...LANG_LABEL[l], available: kokoroOk.ok && langs[l].ok, reason: !kokoroOk.ok ? kokoroOk.reason : langs[l].reason }));
  const voices = KOKORO_VOICES.filter((v) => languages.find((l) => l.lang === v.lang)?.available).map((v) => ({
    ...v,
    tags: voiceTags(v, traits[v.id]),
    measured: !!traits[v.id],
  }));
  const paid = PAID_VOICES.map((v) => ({ ...v, tags: [] as string[], measured: false, available: TTS_PROVIDERS[v.provider]?.available() ?? { ok: false, reason: "unknown provider" } }));
  return { languages, voices, paid, sampleText: SAMPLE_TEXT };
}

/** One synthesis at a time (Kokoro is CPU-heavy). */
let chain: Promise<unknown> = Promise.resolve();

export async function voiceSample(voice: string, speedIn: number): Promise<{ url: string; cached: boolean; traits: Traits | null; tags: string[] }> {
  const entry = KOKORO_VOICES.find((v) => v.id === voice);
  if (!entry) throw Object.assign(new Error(`only local Kokoro voices can be sampled ("${voice}" is not one)`), { status: 400 });
  const info = kokoroVoiceInfo(voice)!;
  const langs = await localLanguages();
  if (!langs[info.lang].ok) throw Object.assign(new Error(`${LANG_LABEL[info.lang].label} is not installed locally: ${langs[info.lang].reason}`), { status: 409 });
  const speed = Math.round(Math.min(1.6, Math.max(0.6, speedIn || 1)) * 100) / 100;
  const text = SAMPLE_TEXT[info.lang];
  const key = sampleKey(voice, speed, text);
  const wav = path.join(SAMPLE_DIR, `${key}.wav`);
  const metaFile = path.join(SAMPLE_DIR, `${key}.json`);
  const url = `/voice-samples/${key}.wav`;
  if (fs.existsSync(wav) && fs.existsSync(metaFile)) {
    const m = JSON.parse(fs.readFileSync(metaFile, "utf8")) as SampleMeta;
    return { url, cached: true, traits: m.traits, tags: voiceTags(entry, m.traits ?? undefined) };
  }
  const run = async () => {
    fs.mkdirSync(SAMPLE_DIR, { recursive: true });
    const txt = path.join(SAMPLE_DIR, `${key}.txt`);
    const timings = path.join(SAMPLE_DIR, `${key}.timings.json`);
    fs.writeFileSync(txt, text);
    const r = await exec([path.join(TOOLS, "tts_kokoro.py"), txt, wav, timings, "--voice", voice, "--speed", String(speed), "--lang", info.langCode, "--pause-ms", "0"]);
    if (r.code !== 0 || !fs.existsSync(wav)) throw new Error(`kokoro sample failed: ${(r.err || r.out).trim().split("\n").slice(-3).join(" | ")}`);
    const tr = await exec([path.join(TOOLS, "voice_traits.py"), wav, timings, String(text.split(/\s+/).filter(Boolean).length)]);
    let traits: Traits | null = null;
    try {
      traits = JSON.parse(tr.out.trim().split("\n").pop() ?? "null");
    } catch {
      traits = null;
    }
    const meta: SampleMeta = { voice, speed, text, lang: info.langCode, traits, at: new Date().toISOString() };
    fs.writeFileSync(metaFile, JSON.stringify(meta, null, 1));
    fs.rmSync(txt, { force: true });
    return traits;
  };
  const p = chain.then(run, run);
  chain = p.catch(() => undefined);
  const traits = await p;
  return { url, cached: false, traits, tags: voiceTags(entry, traits ?? undefined) };
}

export function sampleFile(name: string): string | null {
  if (!/^[0-9a-f]{24}\.wav$/.test(name)) return null;
  const f = path.join(SAMPLE_DIR, name);
  return fs.existsSync(f) ? f : null;
}
