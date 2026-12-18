import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const PROJECTS_DIR = path.join(ROOT, "projects");
export const PUBLIC_DIR = path.join(ROOT, "public");
export const PY = path.join(ROOT, process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python");
/** Chromium GL backend for renders: ANGLE on macOS/Windows, software GL on Linux (headless/CI); FV_GL overrides. */
export type GlRenderer = "angle" | "angle-egl" | "swangle" | "egl" | "vulkan" | "swiftshader";
export const glRenderer = (): GlRenderer => (process.env.FV_GL as GlRenderer | undefined) ?? (process.platform === "linux" ? "swangle" : "angle");
/** npm/npx/uv are .cmd shims on Windows and need a shell to spawn. */
export const needsShell = (cmd: string) => process.platform === "win32" && /^(npx|npm|uv)$/.test(cmd);
export const TOOLS = path.join(ROOT, "tools/python");
export const CACHE_DIR = path.join(ROOT, "cache");

export const c = {
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  bold: (s: string) => `\x1b[1m${s}\x1b[0m`,
};

export function run(cmd: string, args: string[], opts: SpawnSyncOptions & { quiet?: boolean; allowFail?: boolean } = {}) {
  if (!opts.quiet) console.log(c.dim(`$ ${cmd} ${args.map((a) => (/\s/.test(a) ? JSON.stringify(a) : a)).join(" ")}`));
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", maxBuffer: 1024 * 1024 * 512, stdio: opts.quiet ? "pipe" : ["ignore", "inherit", "inherit"], shell: needsShell(cmd), ...opts });
  if (r.status !== 0 && !opts.allowFail) {
    const err = (r.stderr || "").toString().slice(-4000);
    throw new Error(`${cmd} exited with ${r.status}${err ? `\n${err}` : ""}`);
  }
  return { status: r.status ?? -1, stdout: (r.stdout ?? "").toString(), stderr: (r.stderr ?? "").toString() };
}

/** Run a python tool from tools/python in isolated mode (-I) with the project venv. */
export function py(tool: string, args: string[], opts: { quiet?: boolean; allowFail?: boolean } = {}) {
  if (!fs.existsSync(PY)) throw new Error(`Python venv missing (${PY}). Run: npm run fv -- setup-python`);
  return run(PY, ["-I", path.join(TOOLS, tool), ...args], { ...opts, env: { ...process.env, PYTHONWARNINGS: "ignore", TOKENIZERS_PARALLELISM: "false" } });
}

export function sha256File(p: string): string {
  return createHash("sha256").update(fs.readFileSync(p)).digest("hex");
}
export function sha256(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

export function readJson<T = unknown>(p: string): T {
  return JSON.parse(fs.readFileSync(p, "utf8")) as T;
}
export function writeJson(p: string, v: unknown) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(v, null, 2) + "\n");
}

export function ffprobe(file: string): {
  duration: number;
  video?: { width: number; height: number; fps: number; codec: string; frames?: number; pixFmt?: string };
  audio?: { codec: string; sampleRate: number; channels: number };
} {
  const r = run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file], { quiet: true });
  const j = JSON.parse(r.stdout);
  const v = j.streams.find((s: { codec_type: string }) => s.codec_type === "video");
  const a = j.streams.find((s: { codec_type: string }) => s.codec_type === "audio");
  const fpsFrac = v?.r_frame_rate ? v.r_frame_rate.split("/").map(Number) : null;
  return {
    duration: parseFloat(j.format.duration),
    video: v ? { width: v.width, height: v.height, fps: fpsFrac ? fpsFrac[0] / fpsFrac[1] : 0, codec: v.codec_name, frames: v.nb_frames ? Number(v.nb_frames) : undefined, pixFmt: v.pix_fmt } : undefined,
    audio: a ? { codec: a.codec_name, sampleRate: Number(a.sample_rate), channels: a.channels } : undefined,
  };
}

/** Load .env (ignored by git) into process.env without overriding existing values. Never logs values. */
export function loadEnv() {
  const p = path.join(ROOT, ".env");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m) continue;
    const val = m[2].replace(/^['"]|['"]$/g, "");
    if (val && process.env[m[1]] === undefined) process.env[m[1]] = val;
  }
}

export function parseArgs(argv: string[]) {
  const pos: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=");
      if (v !== undefined) flags[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith("--")) flags[k] = argv[++i];
      else flags[k] = true;
    } else pos.push(a);
  }
  return { pos, flags };
}
