/**
 * Provider-independent narration interface (Node-side; used by `fv voice`).
 *
 * Local + free:  kokoro (default, neural, Apache-2.0), macos-say (fallback, lower quality)
 * Paid (opt-in): elevenlabs (native char timestamps), openai, fish-audio
 *
 * Paid providers ALWAYS require both an API key in .env and an explicit `--allow-paid` flag; every
 * paid request is appended to cache/usage-ledger.jsonl with an estimated cost. Results are cached by
 * content hash so re-running never re-bills.
 */
import fs from "node:fs";
import path from "node:path";
import { CACHE_DIR, py, run, sha256, writeJson } from "../../../scripts/lib/util";
import { kokoroVoiceInfo } from "./voices";

export type VoiceOptions = {
  voice?: string;
  /** 1 = provider default speed */
  speed?: number;
  language?: string;
  /** emotional / delivery direction (OpenAI instructions, ElevenLabs style) */
  style?: string;
  /** 0..1 (ElevenLabs stability) */
  stability?: number;
  /** pause between paragraphs in ms */
  pauseMs?: number;
  /** word -> spoken form or IPA (provider-specific handling) */
  pronunciations?: Record<string, string>;
  model?: string;
  /** text sent to the provider instead of the plain narration, e.g. with ElevenLabs v3 `[tags]` (captions/alignment keep the plain text) */
  ttsText?: string;
};

export type TtsTiming = { text: string; start: number; end: number };
export type TtsResult = { audioPath: string; timingsPath: string | null; provider: string; cached: boolean; meta: Record<string, unknown> };

export type TtsProvider = {
  id: string;
  paid: boolean;
  /** human readable availability check (keys, binaries) */
  /** `opts` lets a call-site voice (e.g. `--voice`) satisfy providers that otherwise need a default voice in .env. */
  available(opts?: VoiceOptions): { ok: boolean; reason?: string };
  /** USD estimate for this text; null if unknown */
  estimateCostUsd(text: string, opts: VoiceOptions): number | null;
  synthesize(text: string, opts: VoiceOptions, outDir: string): Promise<{ audio: string; timings: string | null; meta: Record<string, unknown> }>;
};

const ledger = path.join(CACHE_DIR, "usage-ledger.jsonl");
function logUsage(entry: Record<string, unknown>) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.appendFileSync(ledger, JSON.stringify({ time: new Date().toISOString(), ...entry }) + "\n");
}

/** Whole-word, case-insensitive match (works for words with digits like "M4"). */
function wordRe(k: string) {
  return new RegExp(`(?<![A-Za-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9])`, "gi");
}

/** Plain-text substitution for providers without phoneme input; IPA ("/…/") entries are Kokoro-only and skipped. */
function applyPronunciationsPlain(text: string, map: Record<string, string> = {}) {
  let t = text;
  for (const [k, v] of Object.entries(map)) if (!v.startsWith("/")) t = t.replace(wordRe(k), v);
  return t;
}

// ---------------------------------------------------------------- kokoro (local)
/** Kokoro pipeline language: explicit en-gb, else the voice id's prefix letter (bf_emma → British, ef_dora → Spanish). */
function kokoroLang(opts: VoiceOptions): string {
  if (opts.language === "en-gb") return "b";
  return kokoroVoiceInfo(opts.voice ?? "af_heart")?.langCode ?? "a";
}

const kokoro: TtsProvider = {
  id: "kokoro",
  paid: false,
  available() {
    try {
      py("tts_kokoro.py", ["--help"], { quiet: true });
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: `kokoro not installed in .venv (${(e as Error).message.split("\n")[0]})` };
    }
  },
  estimateCostUsd: () => 0,
  async synthesize(text, opts, outDir) {
    // Kokoro/misaki inline pronunciation: [word](/IPA/) keeps the token text = original word.
    let t = text;
    for (const [k, v] of Object.entries(opts.pronunciations ?? {})) {
      t = t.replace(wordRe(k), (m) => (v.startsWith("/") ? `[${m}](${v})` : v));
    }
    const scriptPath = path.join(outDir, "tts-input.txt");
    fs.writeFileSync(scriptPath, t);
    const audio = path.join(outDir, "audio.wav");
    const timings = path.join(outDir, "timings.json");
    py("tts_kokoro.py", [scriptPath, audio, timings, "--voice", opts.voice ?? "af_heart", "--speed", String(opts.speed ?? 1.0), "--lang", kokoroLang(opts), "--pause-ms", String(opts.pauseMs ?? 260)]);
    return { audio, timings, meta: { model: "hexgrad/Kokoro-82M", voice: opts.voice ?? "af_heart", speed: opts.speed ?? 1 } };
  },
};

// ---------------------------------------------------------------- macOS say (local fallback)
const macosSay: TtsProvider = {
  id: "macos-say",
  paid: false,
  available() {
    if (process.platform !== "darwin") return { ok: false, reason: "macOS only" };
    const r = run("which", ["say"], { quiet: true, allowFail: true });
    return r.status === 0 ? { ok: true } : { ok: false, reason: "`say` not found" };
  },
  estimateCostUsd: () => 0,
  async synthesize(text, opts, outDir) {
    const pause = opts.pauseMs ?? 260;
    const t = applyPronunciationsPlain(text, opts.pronunciations).replace(/\n\s*\n/g, ` [[slnc ${pause}]] `);
    const aiff = path.join(outDir, "say.aiff");
    const args = ["-o", aiff];
    if (opts.voice) args.push("-v", opts.voice);
    args.push("-r", String(Math.round(185 * (opts.speed ?? 1))), t);
    run("say", args, { quiet: true });
    const audio = path.join(outDir, "audio.wav");
    run("ffmpeg", ["-v", "error", "-y", "-i", aiff, "-ar", "24000", "-ac", "1", audio], { quiet: true });
    return { audio, timings: null, meta: { voice: opts.voice ?? "system default" } };
  },
};

// ---------------------------------------------------------------- ElevenLabs (paid)
const elevenlabs: TtsProvider = {
  id: "elevenlabs",
  paid: true,
  available(opts) {
    if (!process.env.ELEVENLABS_API_KEY) return { ok: false, reason: "ELEVENLABS_API_KEY not set in .env" };
    if (!opts?.voice && !process.env.ELEVENLABS_VOICE_ID) return { ok: false, reason: "pass --voice <id> or set ELEVENLABS_VOICE_ID in .env" };
    return { ok: true };
  },
  // Credits ≈ characters (model dependent). USD/credit depends on plan: estimate at $0.00018/char.
  estimateCostUsd: (text, opts) => Math.round((opts?.ttsText ?? text).length * 0.00018 * 100) / 100,
  async synthesize(text, opts, outDir) {
    const voice = opts.voice ?? process.env.ELEVENLABS_VOICE_ID!;
    const model = opts.model ?? "eleven_multilingual_v2";
    // v3 reads [audio tags] and only accepts stability 0 (creative) / 0.5 (natural) / 1 (robust)
    const v3 = model === "eleven_v3";
    const body = {
      text: applyPronunciationsPlain(opts.ttsText ?? text, opts.pronunciations),
      model_id: model,
      voice_settings: v3
        ? { stability: opts.stability ?? 0.5, similarity_boost: 0.8 }
        : { stability: opts.stability ?? 0.45, similarity_boost: 0.8, style: 0.2, speed: opts.speed ?? 1.0 },
    };
    const headers = { "xi-api-key": process.env.ELEVENLABS_API_KEY!, "Content-Type": "application/json" };
    const base = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}`;
    const mp3 = path.join(outDir, "audio.mp3");
    let res = await fetch(`${base}/with-timestamps?output_format=mp3_44100_128`, { method: "POST", headers, body: JSON.stringify(body) });
    type WithTimestamps = { audio_base64: string; alignment?: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] } };
    let j: WithTimestamps | null = null;
    if (res.ok) j = (await res.json()) as WithTimestamps;
    else if (v3 && res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429) {
      // timestamps unsupported for this model/voice: plain audio, alignment then comes from faster-whisper only
      res = await fetch(`${base}?output_format=mp3_44100_128`, { method: "POST", headers, body: JSON.stringify(body) });
      if (!res.ok) throw new Error(`ElevenLabs HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
      fs.writeFileSync(mp3, Buffer.from(await res.arrayBuffer()));
    }
    if (!res.ok) throw new Error(`ElevenLabs HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    if (j) fs.writeFileSync(mp3, Buffer.from(j.audio_base64, "base64"));
    const audio = path.join(outDir, "audio.wav");
    run("ffmpeg", ["-v", "error", "-y", "-i", mp3, "-ar", "44100", "-ac", "1", audio], { quiet: true });
    let timings: string | null = null;
    if (j?.alignment) {
      timings = path.join(outDir, "timings.json");
      writeJson(timings, { engine: "elevenlabs", tokens: charsToWords(j.alignment) });
    }
    return { audio, timings, meta: { model: body.model_id, voice, tagged: Boolean(opts.ttsText) } };
  },
};

/** Convert character-level alignment to word tokens. */
export function charsToWords(a: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] }): TtsTiming[] {
  const out: TtsTiming[] = [];
  let cur = "";
  let start = 0;
  let end = 0;
  let inTag = false; // ElevenLabs v3 [audio tags] are not spoken words
  a.characters.forEach((ch, i) => {
    if (ch === "[" && !cur) inTag = true;
    if (inTag) {
      if (ch === "]") inTag = false;
      return;
    }
    if (/\s/.test(ch)) {
      if (cur) out.push({ text: cur, start, end });
      cur = "";
      return;
    }
    if (!cur) start = a.character_start_times_seconds[i];
    cur += ch;
    end = a.character_end_times_seconds[i];
  });
  if (cur) out.push({ text: cur, start, end });
  return out;
}

// ---------------------------------------------------------------- OpenAI (paid)
const openai: TtsProvider = {
  id: "openai",
  paid: true,
  available: () => (process.env.OPENAI_API_KEY ? { ok: true } : { ok: false, reason: "OPENAI_API_KEY not set in .env" }),
  // gpt-4o-mini-tts is priced per audio/text token; ~ $0.015 per minute of audio (estimate, ~150 wpm)
  estimateCostUsd: (text) => Math.round((text.split(/\s+/).length / 150) * 0.015 * 100) / 100,
  async synthesize(text, opts, outDir) {
    const res = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: opts.model ?? "gpt-4o-mini-tts",
        voice: opts.voice ?? "coral",
        input: applyPronunciationsPlain(text, opts.pronunciations),
        instructions: opts.style ?? "Energetic, clear, conversational explainer narrator.",
        response_format: "wav",
        speed: opts.speed ?? 1.0,
      }),
    });
    if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const audio = path.join(outDir, "audio.wav");
    fs.writeFileSync(audio, Buffer.from(await res.arrayBuffer()));
    return { audio, timings: null, meta: { model: opts.model ?? "gpt-4o-mini-tts", voice: opts.voice ?? "coral" } };
  },
};

// ---------------------------------------------------------------- Fish Audio (paid)
const fish: TtsProvider = {
  id: "fish-audio",
  paid: true,
  available() {
    if (!process.env.FISH_AUDIO_API_KEY) return { ok: false, reason: "FISH_AUDIO_API_KEY not set in .env" };
    return { ok: true };
  },
  // Fish Audio lists API pricing per million UTF-8 bytes; estimate $15 / 1M bytes. Verify before use.
  estimateCostUsd: (text) => Math.round(Buffer.byteLength(text) * 0.000015 * 100) / 100,
  async synthesize(text, opts, outDir) {
    const res = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.FISH_AUDIO_API_KEY}`, "Content-Type": "application/json", model: opts.model ?? "s1" },
      body: JSON.stringify({ text: applyPronunciationsPlain(text, opts.pronunciations), reference_id: opts.voice ?? process.env.FISH_AUDIO_VOICE_ID, format: "wav", latency: "normal", prosody: { speed: opts.speed ?? 1 } }),
    });
    if (!res.ok) throw new Error(`Fish Audio HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const audio = path.join(outDir, "audio.wav");
    fs.writeFileSync(audio, Buffer.from(await res.arrayBuffer()));
    return { audio, timings: null, meta: { model: opts.model ?? "s1", voice: opts.voice ?? process.env.FISH_AUDIO_VOICE_ID } };
  },
};

export const TTS_PROVIDERS: Record<string, TtsProvider> = { kokoro, "macos-say": macosSay, elevenlabs, openai, "fish-audio": fish };

/**
 * Synthesize with caching + paid-usage guard. Returns cached result when the same text/options were
 * synthesized before (no new cost).
 */
export async function synthesize(providerId: string, text: string, opts: VoiceOptions, guard: { allowPaid: boolean; project?: string }): Promise<TtsResult> {
  const p = TTS_PROVIDERS[providerId];
  if (!p) throw new Error(`Unknown TTS provider "${providerId}". Available: ${Object.keys(TTS_PROVIDERS).join(", ")}`);
  const av = p.available(opts);
  if (!av.ok) throw new Error(`Provider ${providerId} unavailable: ${av.reason}`);
  const key = sha256(JSON.stringify({ providerId, text, opts }));
  const dir = path.join(CACHE_DIR, "tts", providerId, key.slice(0, 16));
  const metaPath = path.join(dir, "meta.json");
  if (fs.existsSync(metaPath)) {
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    return { audioPath: path.join(dir, "audio.wav"), timingsPath: fs.existsSync(path.join(dir, "timings.json")) ? path.join(dir, "timings.json") : null, provider: providerId, cached: true, meta };
  }
  if (p.paid) {
    const est = p.estimateCostUsd(text, opts);
    if (!guard.allowPaid) {
      throw new Error(`Provider "${providerId}" is PAID (estimated ≈ $${est ?? "?"} for ${text.length} chars). Re-run with --allow-paid after the user authorizes the spend.`);
    }
    logUsage({ provider: providerId, chars: (opts.ttsText ?? text).length, estCostUsd: est, project: guard.project, ...(opts.model ? { model: opts.model } : {}) });
  }
  fs.mkdirSync(dir, { recursive: true });
  const r = await p.synthesize(text, opts, dir);
  const meta = { provider: providerId, ...r.meta, options: opts, createdAt: new Date().toISOString() };
  writeJson(metaPath, meta);
  return { audioPath: r.audio, timingsPath: r.timings, provider: providerId, cached: false, meta };
}
