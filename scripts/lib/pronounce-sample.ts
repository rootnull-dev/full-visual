/**
 * Local Kokoro sample of one word, so the user can hear a pronunciation before confirming it.
 * Never calls a paid provider. Cached in cache/pron-samples/<key>.wav.
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { kokoroVoiceInfo } from "../../src/providers/tts/voices";
import { engineCheck, langForVoice, lookup, plainRespelling, readCommonLexicon, readLexicon, readProjectLexicon } from "./pronounce";
import { CACHE_DIR, PY, ROOT, sha256 } from "./util";

export const PRON_SAMPLE_DIR = path.join(CACHE_DIR, "pron-samples");

function exec(args: string[]): Promise<{ code: number; err: string }> {
  return new Promise((resolve) => {
    const p = spawn(PY, ["-I", ...args], { cwd: ROOT, env: { ...process.env, PYTHONWARNINGS: "ignore", TOKENIZERS_PARALLELISM: "false" } });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => resolve({ code: code ?? 1, err }));
    p.on("error", (e) => resolve({ code: 1, err: String(e) }));
  });
}

let chain: Promise<unknown> = Promise.resolve();

/**
 * @param say  respelling / "/IPA/" to try; undefined = the saved answer (project → shared), else the engine's own reading
 */
export async function pronunciationSample(opts: { word: string; say?: string | null; voice?: string; speed?: number; dir?: string }): Promise<{ file: string; key: string; cached: boolean; phonemes: string | null; using: string }> {
  const voice = opts.voice && kokoroVoiceInfo(opts.voice) ? opts.voice : "af_heart";
  const lang = langForVoice(voice);
  const speed = Math.round(Math.min(1.6, Math.max(0.6, opts.speed || 1)) * 100) / 100;
  const word = opts.word.trim();
  if (!word || word.length > 40 || !/^[\p{L}\p{N}'’.-]+$/u.test(word)) throw Object.assign(new Error("one word, letters/digits only"), { status: 400 });
  let say = opts.say;
  let using = say === null ? "voice's own reading" : "your answer";
  if (say === undefined) {
    const hit = lookup(word, opts.dir ? readProjectLexicon(opts.dir) : {}, readLexicon(), readCommonLexicon());
    say = hit?.say ?? null;
    using = hit ? (hit.say === null ? "voice's own reading (confirmed)" : `saved: ${hit.say}`) : "voice's own reading";
  }
  let token = word;
  let phonemes: string | null = null;
  if (say) {
    if (say.startsWith("/")) phonemes = say.slice(1, -1);
    else if (lang === "a" || lang === "b") phonemes = engineCheck("", lang, [say]).phonemes[say] ?? null;
    token = phonemes && !phonemes.includes("❓") ? `[${word}](/${phonemes}/)` : plainRespelling(say);
  }
  const text = `${token}. This one is ${token}.`;
  const key = sha256(JSON.stringify({ v: 1, voice, speed, text })).slice(0, 24);
  const file = path.join(PRON_SAMPLE_DIR, `${key}.wav`);
  if (fs.existsSync(file)) return { file, key, cached: true, phonemes, using };
  const job = chain.then(async () => {
    fs.mkdirSync(PRON_SAMPLE_DIR, { recursive: true });
    const txt = path.join(PRON_SAMPLE_DIR, `${key}.txt`);
    fs.writeFileSync(txt, text);
    const r = await exec([path.join(ROOT, "tools", "python", "tts_kokoro.py"), txt, file, path.join(PRON_SAMPLE_DIR, `${key}.timings.json`), "--voice", voice, "--speed", String(speed), "--lang", lang, "--pause-ms", "0"]);
    if (r.code !== 0 || !fs.existsSync(file)) throw new Error(`kokoro sample failed: ${r.err.slice(-400)}`);
  });
  chain = job.catch(() => undefined);
  await job;
  return { file, key, cached: false, phonemes, using };
}
