#!/usr/bin/env tsx
/**
 * Full Visual Studio — production workspace server (local only).
 *
 *   npm run workspace            → http://127.0.0.1:4310
 *
 * Serves the workspace UI (compiled incrementally with esbuild, live-reloaded on change), the public/ folder for the
 * in-browser Remotion Player, and a JSON API over the real project files. Every edit made in the UI is written to
 * projects/<id>/ (storyboard.json, words.json, script.md, …) and staged, so the final render uses it.
 * Heavy work (voice, alignment, keyframes, renders, QA) runs as queued child processes of the existing `fv` CLI.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import * as esbuild from "esbuild";
import { ProjectSchema } from "../../src/schemas/storyboard";
import { BrandSchema } from "../../src/schemas/brand";
import { effectivePresenter } from "../../src/storyboard/timeline";
import { WordsFileSchema, validateWords } from "../../src/schemas/words";
import { CAPTION_PRESETS } from "../../src/components/captions/presets";
import { THEMES } from "../../src/themes/tokens";
import { TTS_PROVIDERS } from "../../src/providers/tts";
import { BRANDS_DIR, CHARACTERS_DIR, loadBrand, loadCharacter, projectDir, regenerateRegistry, stage, validate } from "../lib/project";
import { ffprobe, loadEnv, parseArgs, PROJECTS_DIR, PUBLIC_DIR, readJson, ROOT, writeJson } from "../lib/util";
import {
  addRequest,
  APPROVAL_KINDS,
  getApprovals,
  getRequests,
  getSceneApprovals,
  getStatus,
  pipelineState,
  resolveRequest,
  sceneHash,
  setApproval,
  setSceneApproval,
  setStatus,
  type ApprovalKind,
} from "../lib/workspace-state";
import { readUsage } from "./usage";
import { boardState } from "./board";
import { sampleFile, voiceCatalogue, voiceSample } from "./voices";
import { BRAND_STYLE_LIST } from "../../src/components/backgrounds/brandStyles";
import { sceneCodeHash, sceneKeyframeHash } from "../lib/keyframe-hash";
import { extractNarration } from "../lib/script";
import { buildTechniqueIndex, LIB_DIR, readIndex, searchTechniques } from "../lib/reference-library";
import { addLesson, readLessons, retireLesson } from "../lib/lessons";
import { LIBRARY_DIR as ASSET_LIBRARY_DIR, loadAssets, searchAssets } from "../lib/assets/library";
import { licenseVerdict } from "../lib/assets/licenses";
import { pronunciationReport, removePronunciation, setPronunciation } from "../lib/pronounce";
import { ensureLibrary, makePlan } from "../lib/audio/project-audio";
import { searchLibrary, soundRef } from "../lib/audio/library";
import { PRON_SAMPLE_DIR, pronunciationSample } from "../lib/pronounce-sample";

loadEnv();
const { flags } = parseArgs(process.argv.slice(2));
const PORT = Number(flags.port ?? process.env.FV_WORKSPACE_PORT ?? 4310);
const HOST = "127.0.0.1";
const BUILD_DIR = path.join(ROOT, ".workspace-build");
const UI_DIR = path.join(ROOT, "workspace");
const TSX = path.join(ROOT, "node_modules", ".bin", "tsx");
const ID_RE = /^[a-z0-9-]+$/;

// ------------------------------------------------------------------ live events (SSE)
const clients = new Set<http.ServerResponse>();
function broadcast(ev: Record<string, unknown>) {
  const data = `data: ${JSON.stringify(ev)}\n\n`;
  for (const c of clients) c.write(data);
}
setInterval(() => {
  for (const c of clients) c.write(": ping\n\n");
}, 20000);

// ------------------------------------------------------------------ incremental UI build
let lastBuild: { ok: boolean; errors: string[]; at: string; ms: number } = { ok: false, errors: ["not built yet"], at: "", ms: 0 };
async function startBundler() {
  let t0 = Date.now();
  const ctx = await esbuild.context({
    entryPoints: [path.join(UI_DIR, "src", "main.tsx")],
    bundle: true,
    outdir: BUILD_DIR,
    format: "esm",
    platform: "browser",
    target: "es2022",
    jsx: "automatic",
    sourcemap: "linked",
    minify: false,
    logLevel: "silent",
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}", global: "globalThis" },
    loader: { ".png": "file", ".svg": "file", ".woff2": "file", ".ttf": "file" },
    plugins: [
      {
        name: "fv-notify",
        setup(b) {
          b.onStart(() => {
            t0 = Date.now();
          });
          b.onEnd((r) => {
            lastBuild = { ok: r.errors.length === 0, errors: r.errors.map((e) => `${e.location?.file ?? ""}:${e.location?.line ?? ""} ${e.text}`), at: new Date().toISOString(), ms: Date.now() - t0 };
            console.log(lastBuild.ok ? `ui built in ${lastBuild.ms} ms` : `ui build failed:\n${lastBuild.errors.join("\n")}`);
            broadcast({ type: "bundle", ...lastBuild });
          });
        },
      },
    ],
  });
  await ctx.rebuild();
  await ctx.watch();
}

// ------------------------------------------------------------------ jobs
type JobKind = "voice" | "align" | "stage" | "keyframes" | "render" | "qa" | "srt" | "validate" | "blender" | "audio";
type Job = {
  id: string;
  project: string;
  kind: JobKind;
  label: string;
  args: string[];
  status: "queued" | "running" | "done" | "failed" | "cancelled";
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  progress?: { done: number; total: number; what: string };
  log: string[];
  child?: ChildProcess;
};
const jobs: Job[] = [];
const JOB_HISTORY = path.join(ROOT, "cache", "workspace-jobs.jsonl");
const publicJob = (j: Job) => ({ ...j, child: undefined, log: j.log.slice(-200) });

function enqueue(project: string, kind: JobKind, label: string, args: string[]): Job {
  const j: Job = { id: `j${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`, project, kind, label, args, status: "queued", createdAt: new Date().toISOString(), log: [] };
  jobs.push(j);
  broadcast({ type: "job", job: publicJob(j) });
  pump();
  return j;
}

function pump() {
  if (jobs.some((j) => j.status === "running")) return;
  const next = jobs.find((j) => j.status === "queued");
  if (!next) return;
  next.status = "running";
  next.startedAt = new Date().toISOString();
  const child = spawn(TSX, next.args, { cwd: ROOT, env: { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" }, detached: true });
  next.child = child;
  setStatus(next.project, { step: `${next.label} (started)`, actor: `job:${next.kind}` });
  let lastSent = 0;
  const onData = (buf: Buffer) => {
    for (const raw of buf.toString().split(/\r?\n|\r/)) {
      const line = raw.replace(/\x1b\[[0-9;]*m/g, "").trimEnd();
      if (!line || /THREE\.Clock/.test(line)) continue;
      const m = /FV_PROGRESS (\w+) (\d+)\/(\d+)/.exec(line) ?? /(Rendered) (\d+)\/(\d+)/.exec(line);
      if (m) next.progress = { what: m[1].toLowerCase(), done: Number(m[2]), total: Number(m[3]) };
      if (/^Rendered \d+\/\d+/.test(line) || /^FV_PROGRESS/.test(line)) {
        if (next.log.at(-1)?.startsWith("progress")) next.log[next.log.length - 1] = `progress ${next.progress?.what} ${next.progress?.done}/${next.progress?.total}`;
        else next.log.push(`progress ${next.progress?.what} ${next.progress?.done}/${next.progress?.total}`);
      } else next.log.push(line);
      if (next.log.length > 2000) next.log.splice(0, next.log.length - 2000);
    }
    const now = Date.now();
    if (now - lastSent > 250) {
      lastSent = now;
      broadcast({ type: "job", job: publicJob(next) });
    }
  };
  child.stdout?.on("data", onData);
  child.stderr?.on("data", onData);
  child.on("close", (code) => {
    if (next.status === "running") next.status = code === 0 ? "done" : "failed";
    if (next.status === "failed" && next.log.some((l) => l.includes("Waiting for root component to load")))
      next.log.push(
        "fv: headless Chrome loaded the bundle but produced no animation frame (requestAnimationFrame never fired). " +
          "This also happens with a trivial composition, so it is the machine's headless Chrome, not the project. Retry; see PROGRESS.md (Phase I blockers).",
      );
    next.endedAt = new Date().toISOString();
    next.child = undefined;
    setStatus(next.project, { step: `${next.label} — ${next.status}`, done: true, actor: `job:${next.kind}` });
    fs.mkdirSync(path.dirname(JOB_HISTORY), { recursive: true });
    fs.appendFileSync(
      JOB_HISTORY,
      JSON.stringify({ id: next.id, project: next.project, kind: next.kind, label: next.label, status: next.status, startedAt: next.startedAt, endedAt: next.endedAt, seconds: next.startedAt ? (Date.parse(next.endedAt) - Date.parse(next.startedAt)) / 1000 : null }) + "\n",
    );
    broadcast({ type: "job", job: publicJob(next) });
    broadcast({ type: "files", project: next.project, reason: `job ${next.kind} ${next.status}` });
    pump();
  });
}

/** After edits settle, re-render keyframes of the scenes whose content changed (scene-level, cached by hash). */
const kfTimers = new Map<string, NodeJS.Timeout>();
function scheduleKeyframes(id: string) {
  clearTimeout(kfTimers.get(id));
  kfTimers.set(
    id,
    setTimeout(() => {
      if (jobs.some((j) => j.project === id && j.kind === "keyframes" && (j.status === "queued" || j.status === "running"))) return scheduleKeyframes(id);
      enqueue(id, "keyframes", "Keyframes (changed scenes)", ["scripts/workspace/keyframes.ts", id]);
    }, 4000),
  );
}

function cancelJob(id: string) {
  const j = jobs.find((x) => x.id === id);
  if (!j) throw new HttpError(404, "job not found");
  if (j.status === "queued") j.status = "cancelled";
  else if (j.status === "running" && j.child?.pid) {
    j.status = "cancelled";
    try {
      process.kill(-j.child.pid, "SIGTERM");
    } catch {
      j.child.kill("SIGTERM");
    }
  }
  broadcast({ type: "job", job: publicJob(j) });
  return publicJob(j);
}

// ------------------------------------------------------------------ helpers
class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}
const pdir = (id: string) => {
  if (!ID_RE.test(id)) throw new HttpError(400, "bad project id");
  const d = projectDir(id);
  if (!fs.existsSync(d)) throw new HttpError(404, `project ${id} not found`);
  return d;
};
const readText = (f: string) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "");
const tryJson = <T>(f: string, fallback: T): T => {
  try {
    return fs.existsSync(f) ? readJson<T>(f) : fallback;
  } catch {
    return fallback;
  }
};
/** The project's brand voice id (for the pronunciation check / samples); undefined when not set. */
function brandVoiceOf(d: string): string | undefined {
  try {
    const sb = tryJson<Record<string, unknown>>(path.join(d, "storyboard.json"), {});
    return loadBrand(String(sb.brand ?? "default")).voice?.voice;
  } catch {
    return undefined;
  }
}
const durationCache = new Map<string, { mtime: number; d: number }>();
function audioDuration(file: string): number | null {
  if (!fs.existsSync(file)) return null;
  const mtime = fs.statSync(file).mtimeMs;
  const c = durationCache.get(file);
  if (c && c.mtime === mtime) return c.d;
  const d = ffprobe(file).duration;
  durationCache.set(file, { mtime, d });
  return d;
}
async function body<T = Record<string, unknown>>(req: http.IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const s = Buffer.concat(chunks).toString("utf8");
  if (!s) return {} as T;
  try {
    return JSON.parse(s) as T;
  } catch {
    throw new HttpError(400, "invalid JSON body");
  }
}
/** Silence stage()'s console output inside the server and capture warnings. */
function quietStage(id: string) {
  const log = console.log;
  const warnings: string[] = [];
  console.log = (...a: unknown[]) => warnings.push(a.join(" ").replace(/\x1b\[[0-9;]*m/g, ""));
  try {
    return { resolved: stage(id), warnings };
  } finally {
    console.log = log;
  }
}

const EDITABLE_FILES = new Set(["brief.md", "research.md", "script.md", "hooks.json", "sources.json", "post.md"]);

function projectSummary(id: string) {
  const d = projectDir(id);
  const sb = tryJson<{ title?: string; scenes?: unknown[]; brand?: string }>(path.join(d, "storyboard.json"), {});
  const ps = pipelineState(id);
  const final = path.join(d, "out", `${id}-final.mp4`);
  const kf = tryJson<Record<string, { files: string[] }>>(path.join(d, "review", "keyframes", "index.json"), {});
  const firstKf = Object.values(kf)[0]?.files?.[1];
  const mtimes = ["storyboard.json", "script.md", "words.json", "scenes/index.tsx", "brief.md"].map((f) => (fs.existsSync(path.join(d, f)) ? fs.statSync(path.join(d, f)).mtimeMs : 0));
  return {
    id,
    title: sb.title ?? id,
    brand: sb.brand ?? "default",
    scenes: sb.scenes?.length ?? 0,
    duration: audioDuration(path.join(d, "narration.wav")),
    current: ps.current,
    stages: ps.stages,
    hasFinal: fs.existsSync(final),
    updatedAt: new Date(Math.max(...mtimes)).toISOString(),
    thumb: firstKf ? `/files/${id}/review/keyframes/${firstKf}` : null,
    status: getStatus(id),
  };
}

function listProjects() {
  return fs
    .readdirSync(PROJECTS_DIR, { withFileTypes: true })
    .filter((e) => e.isDirectory() && ID_RE.test(e.name) && fs.existsSync(path.join(PROJECTS_DIR, e.name, "storyboard.json")))
    .map((e) => projectSummary(e.name))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function projectDetail(id: string) {
  const d = pdir(id);
  const storyboard = tryJson<Record<string, unknown>>(path.join(d, "storyboard.json"), {});
  const wordsFile = tryJson<{ words?: unknown[] } | null>(path.join(d, "words.json"), null);
  const v = validate(id, { strict: true });
  const kfIndex = tryJson<Record<string, { hash: string; frames: number[]; files: string[]; at: string }>>(path.join(d, "review", "keyframes", "index.json"), {});
  const code = sceneCodeHash(id);
  const keyframesStale = v.resolved ? v.resolved.scenes.filter((s) => kfIndex[s.id]?.hash !== sceneKeyframeHash(v.resolved!, s, code)).map((s) => s.id) : [];
  let brand = null;
  let character = null;
  try {
    brand = loadBrand(String(storyboard.brand ?? "default"));
  } catch (e) {
    v.errors.push((e as Error).message);
  }
  const sp = storyboard.presenter as { enabled?: boolean; character?: string } | undefined;
  const eff = effectivePresenter(sp ? ({ enabled: sp.enabled ?? true, character: sp.character ?? "nova", side: "right", keys: [] } as Parameters<typeof effectivePresenter>[0]) : undefined, brand);
  const ch = eff?.enabled ? eff.character : undefined;
  if (ch && ch !== "nova") {
    try {
      character = loadCharacter(ch);
    } catch {
      /* reported by validate */
    }
  }
  const staged = fs.existsSync(path.join(PUBLIC_DIR, "_projects", id, "resolved.json"));
  // Blender-rendered scenes: the clip each BlenderShot scene shows (chosen by `fv stage`), merged into the browser-side resolve
  const stagedScenes = staged ? tryJson<{ scenes?: Array<{ id: string; component: string; props: Record<string, unknown> }> }>(path.join(PUBLIC_DIR, "_projects", id, "resolved.json"), {}).scenes ?? [] : [];
  const blenderClips = Object.fromEntries(stagedScenes.filter((s) => s.component === "BlenderShot").map((s) => [s.id, s.props._clip ?? null]));
  const outDir = path.join(d, "out");
  const renders = fs.existsSync(outDir)
    ? fs
        .readdirSync(outDir)
        .filter((f) => f.endsWith(".mp4") && !f.endsWith(".raw.mp4"))
        .map((f) => ({ file: f, url: `/files/${id}/out/${f}`, size: fs.statSync(path.join(outDir, f)).size, mtime: fs.statSync(path.join(outDir, f)).mtime.toISOString() }))
    : [];
  const qa = tryJson<{ summary?: { fails: number; warns: number }; checks?: Array<{ name: string; status: string; detail: string }>; video?: string; checkedAt?: string } | null>(path.join(d, "review", "qa-report.json"), null);
  return {
    id,
    storyboard,
    words: wordsFile?.words ?? [],
    wordsStats: (wordsFile as { stats?: unknown } | null)?.stats ?? null,
    wordsEdited: fs.existsSync(path.join(d, "words.orig.json")),
    audioDuration: audioDuration(path.join(d, "narration.wav")),
    audioUrl: fs.existsSync(path.join(d, "narration.wav")) ? `/files/${id}/narration.wav?v=${Math.round(fs.statSync(path.join(d, "narration.wav")).mtimeMs)}` : null,
    staged,
    blenderClips,
    brand,
    character,
    files: Object.fromEntries([...EDITABLE_FILES].map((f) => [f, readText(path.join(d, f))])),
    approvals: getApprovals(id),
    sceneApprovals: getSceneApprovals(id),
    requests: getRequests(id),
    status: getStatus(id),
    pipeline: pipelineState(id),
    keyframes: kfIndex,
    keyframesStale,
    // renderer proof per scene (declared vs what WebGL actually drew), written by the keyframes job
    renderers: tryJson<Record<string, unknown>>(path.join(d, "review", "renderers.json"), {}),
    renders,
    qa,
    validation: { ok: v.ok, errors: v.errors, warnings: v.warnings },
    manifest: tryJson(path.join(d, "manifest.json"), null),
    assets: fs.existsSync(path.join(d, "assets")) ? fs.readdirSync(path.join(d, "assets")).filter((f) => /\.(png|jpe?g|webp|svg|gif)$/i.test(f)) : [],
  };
}

function saveStoryboard(id: string, raw: Record<string, unknown>) {
  const d = pdir(id);
  const parsed = ProjectSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(422, "storyboard invalid", { errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
  if (parsed.data.id !== id) throw new HttpError(422, `storyboard id must stay "${id}"`);
  // approved scenes are locked: their storyboard entry may not change
  const locked = getSceneApprovals(id);
  const newScenes = (raw.scenes as Array<{ id: string }>) ?? [];
  for (const [sid, rec] of Object.entries(locked)) {
    const ns = newScenes.find((s) => s.id === sid);
    if (!ns) throw new HttpError(409, `scene "${sid}" is approved (locked) and cannot be removed — unapprove it first`);
    if (sceneHash(ns) !== rec.hash) throw new HttpError(409, `scene "${sid}" is approved (locked) — unapprove it before editing`);
  }
  const file = path.join(d, "storyboard.json");
  const before = readText(file);
  const next = JSON.stringify(raw, null, 2) + "\n";
  if (before === next) return { unchanged: true, warnings: [] as string[] };
  fs.writeFileSync(file, next);
  const v = validate(id);
  if (!v.ok) {
    fs.writeFileSync(file, before);
    throw new HttpError(422, "timeline invalid", { errors: v.errors });
  }
  const { warnings } = quietStage(id);
  scheduleKeyframes(id);
  return { unchanged: false, warnings };
}

function saveWords(id: string, edits: Array<{ id: number; start?: number; end?: number; text?: string }>) {
  const d = pdir(id);
  const f = path.join(d, "words.json");
  if (!fs.existsSync(f)) throw new HttpError(404, "words.json missing");
  const file = readJson<{ words: Array<{ id: number; start: number; end: number; text: string; word: string; source?: string }> }>(f);
  for (const e of edits) {
    const w = file.words.find((x) => x.id === e.id);
    if (!w) throw new HttpError(422, `word ${e.id} not found`);
    if (e.start !== undefined) w.start = Math.round(e.start * 1000) / 1000;
    if (e.end !== undefined) w.end = Math.round(e.end * 1000) / 1000;
    if (e.text !== undefined) {
      w.text = e.text;
      w.word = e.text.replace(/[^\p{L}\p{N}']/gu, "");
    }
    w.source = "manual";
  }
  const parsed = WordsFileSchema.safeParse(file);
  if (!parsed.success) throw new HttpError(422, "words invalid", { errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
  const issues = validateWords(parsed.data, { audioDuration: audioDuration(path.join(d, "narration.wav")) ?? undefined }).filter((i) => i.level === "error");
  if (issues.length) throw new HttpError(422, "word timing invalid", { errors: issues.map((i) => i.message) });
  const orig = path.join(d, "words.orig.json");
  if (!fs.existsSync(orig)) fs.copyFileSync(f, orig);
  writeJson(f, file);
  quietStage(id);
  return { ok: true };
}

function duplicateProject(src: string, dst: string, title?: string) {
  pdir(src);
  if (!ID_RE.test(dst)) throw new HttpError(400, "new id must be lowercase letters, digits and dashes");
  const target = projectDir(dst);
  if (fs.existsSync(target)) throw new HttpError(409, `projects/${dst} already exists`);
  fs.cpSync(projectDir(src), target, {
    recursive: true,
    filter: (p) => {
      const rel = path.relative(projectDir(src), p);
      return !(rel === "out" || rel.startsWith(`out${path.sep}`) || rel === "review" || rel.startsWith(`review${path.sep}`) || rel === ".fv" || rel.startsWith(`.fv${path.sep}`));
    },
  });
  const sbf = path.join(target, "storyboard.json");
  const sb = readJson<Record<string, unknown>>(sbf);
  sb.id = dst;
  if (title) sb.title = title;
  writeJson(sbf, sb);
  const man = path.join(target, "manifest.json");
  if (fs.existsSync(man)) {
    const m = readJson<Record<string, unknown>>(man);
    m.project = dst;
    m.duplicatedFrom = src;
    writeJson(man, m);
  }
  try {
    quietStage(dst);
  } catch {
    regenerateRegistry();
  }
  return projectSummary(dst);
}

let ttsCache: { at: number; list: Array<{ id: string; paid: boolean; available: { ok: boolean; reason?: string } }> } | null = null;
function ttsInfo() {
  if (!ttsCache || Date.now() - ttsCache.at > 60_000) ttsCache = { at: Date.now(), list: Object.values(TTS_PROVIDERS).map((p) => ({ id: p.id, paid: p.paid, available: p.available() })) };
  return ttsCache.list;
}
function soundLibraryMeta(): Record<string, { category: string; durationSec: number; title?: string; license?: string; source?: string }> {
  try {
    const { lib } = ensureLibrary();
    return Object.fromEntries(
      lib.sounds
        .filter((e) => e.status === "approved" && soundRef(e) && soundRef(e)!.startsWith("lib/"))
        .map((e) => [soundRef(e)!, { category: e.category, durationSec: e.analysis?.durationSec ?? 0, title: e.title, license: e.license.code, source: e.source.kind }]),
    );
  } catch {
    return {};
  }
}
function meta() {
  const brands = fs.existsSync(BRANDS_DIR) ? fs.readdirSync(BRANDS_DIR).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")) : [];
  const characters = ["nova", ...(fs.existsSync(CHARACTERS_DIR) ? fs.readdirSync(CHARACTERS_DIR).filter((d) => fs.existsSync(path.join(CHARACTERS_DIR, d, "character.json"))) : [])];
  const sfx = tryJson<{ sounds?: Record<string, { category: string; durationSec: number }> }>(path.join(PUBLIC_DIR, "sfx", "manifest.json"), {});
  return {
    styles: Object.keys(THEMES),
    captionPresets: Object.fromEntries(Object.entries(CAPTION_PRESETS).map(([k, p]) => [k, { segment: p.segment, maxCharsPerLine: p.maxCharsPerLine }])),
    brands,
    characters,
    tts: ttsInfo(),
    // original procedural set + approved library sounds (sfx/lib/…), all usable as sfx[].sound
    sfx: { ...(sfx.sounds ?? {}), ...soundLibraryMeta() },
    transitions: ["cut", "crossfade", "blur", "push-up", "push-left", "whip-up", "zoom-through", "iris"],
    poses: ["idle", "wave", "point-up", "point-side", "open-palm", "shrug", "think", "hold-card", "hidden"],
    expressions: ["neutral", "smile", "surprised", "skeptical", "excited"],
    approvalKinds: APPROVAL_KINDS,
    music: fs.existsSync(path.join(PUBLIC_DIR, "music")) ? fs.readdirSync(path.join(PUBLIC_DIR, "music")).filter((f) => /\.(wav|mp3|m4a|ogg)$/i.test(f)).map((f) => `music/${f}`) : [],
    build: lastBuild,
    root: ROOT,
  };
}

// ------------------------------------------------------------------ job gating
function startJob(id: string, kind: JobKind, p: Record<string, unknown>) {
  pdir(id);
  const ap = getApprovals(id);
  const force = p.force === true;
  const need = (k: ApprovalKind, why: string) => {
    if (!force && ap[k].state !== "approved") throw new HttpError(409, `${why} needs the ${k} approved first (currently ${ap[k].state})`, { gate: k });
  };
  const fv = (...a: string[]) => ["scripts/fv.ts", ...a];
  switch (kind) {
    case "voice": {
      const provider = String(p.provider ?? "kokoro");
      const prov = TTS_PROVIDERS[provider];
      if (!prov && provider !== "import") throw new HttpError(400, `unknown provider ${provider}`);
      need("script", "Generating the voice");
      if (provider !== "import") {
        // pronunciation gate (same rule as `fv voice`): every flagged word needs the user's answer first
        const pr = pronunciationReport(projectDir(id), provider === "kokoro" ? String(p.voice ?? brandVoiceOf(projectDir(id)) ?? "af_heart") : undefined);
        if (pr.unconfirmed) throw new HttpError(409, `${pr.unconfirmed} word(s) need a pronunciation answer first: ${pr.items.filter((i) => i.status === "needs-answer").map((i) => i.word).join(", ")}`, { gate: "pronounce" });
      }
      const args = fv("voice", id, "--provider", provider);
      if (p.voice) args.push("--voice", String(p.voice));
      if (p.speed) args.push("--speed", String(Number(p.speed)));
      if (provider === "import") {
        const file = String(p.file ?? "");
        if (!file || !fs.existsSync(path.resolve(ROOT, file))) throw new HttpError(400, "import needs an existing audio file path");
        args.push("--file", path.resolve(ROOT, file));
      }
      if (prov?.paid) {
        // paid voice: the user must tick "allow paid" AND type the provider id to confirm, for this call only
        if (p.allowPaid !== true || p.confirm !== provider) throw new HttpError(402, `${provider} is a paid provider: tick "allow paid" and type "${provider}" to confirm this call`);
        args.push("--allow-paid");
      }
      return enqueue(id, kind, `Voice (${provider}${p.voice ? ` · ${p.voice}` : ""})`, args);
    }
    case "align":
      return enqueue(id, kind, "Align words", fv("align", id));
    case "stage":
      return enqueue(id, kind, "Stage", fv("stage", id));
    case "validate":
      return enqueue(id, kind, "Validate (strict)", fv("validate", id, "--strict"));
    case "keyframes": {
      const args = ["scripts/workspace/keyframes.ts", id];
      if (Array.isArray(p.scenes) && p.scenes.length) args.push("--scenes", (p.scenes as string[]).join(","));
      if (p.force) args.push("--force");
      return enqueue(id, kind, `Keyframes${Array.isArray(p.scenes) && p.scenes.length ? ` (${(p.scenes as string[]).join(", ")})` : ""}`, args);
    }
    case "render": {
      const quality = p.quality === "draft" ? "draft" : "final";
      const scene = p.scene ? String(p.scene) : undefined;
      if (!scene && quality === "final") {
        need("voice", "The final render");
        need("storyboard", "The final render");
        need("preview", "The final render");
      }
      const args = fv("render", id, "--quality", scene ? "draft" : quality);
      if (scene) args.push("--scene", scene);
      return enqueue(id, kind, scene ? `Render scene ${scene}` : `Render ${quality}`, args);
    }
    case "blender": {
      // Blender-rendered scenes (BlenderShot): preview = Eevee proxy; final = full resolution. Cached by job hash.
      const quality = p.quality === "final" ? "final" : "preview";
      const args = fv("blender", id, "--quality", quality);
      if (p.scene) args.push("--scene", String(p.scene));
      if (p.engine === "cycles") args.push("--engine", "cycles");
      return enqueue(id, kind, `Blender ${quality}${p.scene ? ` · ${p.scene}` : ""}`, args);
    }
    case "qa":
      return enqueue(id, kind, "QA", fv("qa", id));
    case "audio":
      // audio-only: mix + master the storyboard's sound and swap it onto the last final render (picture untouched)
      return enqueue(id, kind, "Remix audio (picture not re-rendered)", fv("audio", "remix", id, "--from", "storyboard", "--tag", "final", "--replace"));
    case "srt":
      return enqueue(id, kind, "Export SRT", fv("srt", id));
  }
  throw new HttpError(400, `unknown job kind ${kind}`);
}

// ------------------------------------------------------------------ static files
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".map": "application/json",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
  ".srt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};
function sendFile(req: http.IncomingMessage, res: http.ServerResponse, file: string, cache = "no-cache") {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end("not found");
    return;
  }
  const size = fs.statSync(file).size;
  const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
  if (range) {
    const start = range[1] ? Number(range[1]) : size - Number(range[2]);
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start < 0) {
      res.writeHead(416, { "Content-Range": `bytes */${size}` }).end();
      return;
    }
    res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1, "Cache-Control": cache });
    fs.createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes", "Cache-Control": cache });
  fs.createReadStream(file).pipe(res);
}
/** Resolve `rel` under `base`, refusing path traversal. */
function under(base: string, rel: string) {
  const p = path.resolve(base, "." + path.sep + decodeURIComponent(rel));
  if (p !== base && !p.startsWith(base + path.sep)) throw new HttpError(403, "forbidden path");
  return p;
}

// ------------------------------------------------------------------ router
type Handler = (req: http.IncomingMessage, m: RegExpMatchArray, url: URL) => Promise<unknown> | unknown;
const routes: Array<[string, RegExp, Handler]> = [
  ["GET", /^\/api\/meta$/, () => meta()],
  ["GET", /^\/api\/projects$/, () => listProjects()],
  [
    "POST",
    /^\/api\/projects$/,
    async (req) => {
      const b = await body<{ id: string; title?: string }>(req);
      if (!ID_RE.test(b.id ?? "")) throw new HttpError(400, "id must be lowercase letters, digits and dashes");
      const r = spawnSync(TSX, ["scripts/fv.ts", "new", b.id, "--title", b.title || b.id], { cwd: ROOT, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } });
      if (r.status !== 0) throw new HttpError(409, (r.stderr || r.stdout).replace(/\x1b\[[0-9;]*m/g, "").trim());
      regenerateRegistry();
      return projectSummary(b.id);
    },
  ],
  ["GET", /^\/api\/projects\/([a-z0-9-]+)$/, (_r, m) => projectDetail(m[1])],
  // production board ("OS" view): every station of the pipeline from the real files + live status log
  ["GET", /^\/api\/projects\/([a-z0-9-]+)\/board$/, (_r, m) => boardState(m[1], pdir(m[1]))],
  [
    "POST",
    /^\/api\/projects\/([a-z0-9-]+)\/duplicate$/,
    async (req, m) => {
      const b = await body<{ id: string; title?: string }>(req);
      return duplicateProject(m[1], b.id, b.title);
    },
  ],
  [
    "PUT",
    /^\/api\/projects\/([a-z0-9-]+)\/storyboard$/,
    async (req, m) => {
      const b = await body<{ storyboard: Record<string, unknown> }>(req);
      const r = saveStoryboard(m[1], b.storyboard);
      broadcast({ type: "files", project: m[1], reason: "storyboard saved" });
      return r;
    },
  ],
  [
    "PUT",
    /^\/api\/projects\/([a-z0-9-]+)\/file$/,
    async (req, m) => {
      const b = await body<{ name: string; content: string }>(req);
      const d = pdir(m[1]);
      if (!EDITABLE_FILES.has(b.name)) throw new HttpError(400, `not editable: ${b.name}`);
      if (b.name.endsWith(".json")) {
        try {
          JSON.parse(b.content);
        } catch (e) {
          throw new HttpError(422, `${b.name} is not valid JSON: ${(e as Error).message}`);
        }
      }
      fs.writeFileSync(path.join(d, b.name), b.content.endsWith("\n") ? b.content : b.content + "\n");
      if (b.name === "script.md") fs.rmSync(path.join(d, "narration.txt"), { force: true }); // re-derived by `fv voice`/`fv align`
      broadcast({ type: "files", project: m[1], reason: `${b.name} saved` });
      return { ok: true };
    },
  ],
  [
    "PUT",
    /^\/api\/projects\/([a-z0-9-]+)\/words$/,
    async (req, m) => {
      const b = await body<{ edits: Array<{ id: number; start?: number; end?: number; text?: string }> }>(req);
      const r = saveWords(m[1], b.edits ?? []);
      broadcast({ type: "files", project: m[1], reason: "words saved" });
      return r;
    },
  ],
  [
    "POST",
    /^\/api\/projects\/([a-z0-9-]+)\/words\/restore$/,
    (_r, m) => {
      const d = pdir(m[1]);
      const orig = path.join(d, "words.orig.json");
      if (!fs.existsSync(orig)) throw new HttpError(404, "no original words to restore");
      fs.copyFileSync(orig, path.join(d, "words.json"));
      fs.rmSync(orig);
      quietStage(m[1]);
      broadcast({ type: "files", project: m[1], reason: "words restored" });
      return { ok: true };
    },
  ],
  [
    "POST",
    /^\/api\/projects\/([a-z0-9-]+)\/approve$/,
    async (req, m) => {
      const b = await body<{ kind: ApprovalKind; approved: boolean }>(req);
      pdir(m[1]);
      if (!APPROVAL_KINDS.includes(b.kind)) throw new HttpError(400, "unknown approval kind");
      setApproval(m[1], b.kind, b.approved !== false);
      broadcast({ type: "files", project: m[1], reason: `approval ${b.kind}` });
      return getApprovals(m[1]);
    },
  ],
  [
    "POST",
    /^\/api\/projects\/([a-z0-9-]+)\/reveal$/,
    async (_req, m) => {
      // "Show in Finder": reveals only this project's final (or latest) render — no path comes from the client
      const d = pdir(m[1]);
      const out = path.join(d, "out");
      const final = path.join(out, `${m[1]}-final.mp4`);
      const target = fs.existsSync(final) ? final : fs.existsSync(out) ? out : d;
      if (process.platform !== "darwin") return { path: path.relative(ROOT, target), opened: false };
      const r = spawnSync("open", ["-R", target]);
      return { path: path.relative(ROOT, target), opened: r.status === 0 };
    },
  ],
  [
    "POST",
    /^\/api\/projects\/([a-z0-9-]+)\/scene-approve$/,
    async (req, m) => {
      const b = await body<{ scene: string; approved: boolean }>(req);
      const d = pdir(m[1]);
      const sb = readJson<{ scenes: Array<{ id: string }> }>(path.join(d, "storyboard.json"));
      const s = sb.scenes.find((x) => x.id === b.scene);
      if (!s) throw new HttpError(404, `scene ${b.scene} not found`);
      setSceneApproval(m[1], b.scene, b.approved === false ? null : s);
      broadcast({ type: "files", project: m[1], reason: `scene ${b.scene} approval` });
      return getSceneApprovals(m[1]);
    },
  ],
  [
    "POST",
    /^\/api\/projects\/([a-z0-9-]+)\/requests$/,
    async (req, m) => {
      const b = await body<{ text: string; scene?: string }>(req);
      pdir(m[1]);
      if (!b.text?.trim()) throw new HttpError(400, "request text is empty");
      const r = addRequest(m[1], b.text.trim(), b.scene || undefined);
      broadcast({ type: "files", project: m[1], reason: "request added" });
      return r;
    },
  ],
  [
    "PATCH",
    /^\/api\/projects\/([a-z0-9-]+)\/requests\/([a-z0-9]+)$/,
    async (req, m) => {
      const b = await body<{ status: "open" | "done"; note?: string }>(req);
      pdir(m[1]);
      const r = resolveRequest(m[1], m[2], b.note, b.status === "open" ? "open" : "done");
      broadcast({ type: "files", project: m[1], reason: "request updated" });
      return r;
    },
  ],
  [
    "POST",
    /^\/api\/projects\/([a-z0-9-]+)\/jobs$/,
    async (req, m) => {
      const b = await body<{ kind: JobKind } & Record<string, unknown>>(req);
      return publicJob(startJob(m[1], b.kind, b));
    },
  ],
  [
    "POST",
    /^\/api\/projects\/([a-z0-9-]+)\/assets$/,
    async (req, m, url) => {
      // image upload for overlays: raw body, ?name=file.png; recorded in assets/manifest.json as user-supplied
      const d = pdir(m[1]);
      const name = String(url.searchParams.get("name") ?? "").toLowerCase().replace(/[^a-z0-9._-]/g, "-");
      if (!/^[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp|svg|gif)$/.test(name)) throw new HttpError(400, "upload a .png, .jpg, .webp, .svg or .gif file");
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const c of req) {
        size += (c as Buffer).length;
        if (size > 25 * 1024 * 1024) throw new HttpError(413, "file larger than 25 MB");
        chunks.push(c as Buffer);
      }
      const dir = path.join(d, "assets");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, name), Buffer.concat(chunks));
      const mf = path.join(dir, "manifest.json");
      const man = tryJson<{ assets: Array<Record<string, unknown>> }>(mf, { assets: [] });
      man.assets = (man.assets ?? []).filter((a) => a.file !== `assets/${name}`);
      man.assets.push({ file: `assets/${name}`, kind: "image", source: "user-upload", license: "supplied by the user through the workspace — confirm you hold the rights", addedAt: new Date().toISOString() });
      writeJson(mf, man);
      try {
        quietStage(m[1]);
      } catch {
        /* not stageable yet; asset is still saved */
      }
      broadcast({ type: "files", project: m[1], reason: `asset ${name}` });
      return { file: `assets/${name}` };
    },
  ],
  [
    "GET",
    /^\/api\/projects\/([a-z0-9-]+)\/voice-estimate$/,
    (_r, m, url) => {
      // cost estimate shown before a paid voice call (provider's published per-character rate; no request is made)
      const d = pdir(m[1]);
      const prov = TTS_PROVIDERS[String(url.searchParams.get("provider") ?? "")];
      if (!prov) throw new HttpError(400, "unknown provider");
      const text = extractNarration(readText(path.join(d, "script.md")));
      return { provider: prov.id, paid: prov.paid, chars: text.length, estCostUsd: prov.estimateCostUsd(text, { voice: url.searchParams.get("voice") ?? undefined }) };
    },
  ],
  ["GET", /^\/api\/jobs$/, () => jobs.slice(-50).map(publicJob)],
  [
    "GET",
    /^\/api\/sound-library$/,
    (_r, _m, url) => {
      // searchable sound library (sound-library/index.json): previews are served from public/<file>
      const { lib } = ensureLibrary();
      const status = (url.searchParams.get("status") ?? "any") as "any" | "approved" | "candidate";
      return searchLibrary(lib, url.searchParams.get("q") ?? "", { category: url.searchParams.get("category") || undefined, status })
        .slice(0, 120)
        .map(({ entry: e, score }) => ({ ref: soundRef(e), id: e.id, title: e.title, file: `/${e.file}`, category: e.category, tags: e.tags, status: e.status, recorded: e.recorded, source: e.source.kind, provider: e.source.provider, creator: e.source.creator, landingUrl: e.source.landingUrl, license: e.license.code, attribution: e.license.attributionRequired ? e.license.attribution : null, durationSec: e.analysis?.durationSec ?? null, uses: e.usage.length, projects: [...new Set(e.usage.map((u) => u.project))], note: e.note, score }));
    },
  ],
  [
    "POST",
    /^\/api\/projects\/([a-z0-9-]+)\/audio\/plan$/,
    async (req, m) => {
      // event-driven SFX plan (fast, local): returned for the user to apply to the draft; never written to the storyboard here
      pdir(m[1]);
      const b = await body<{ intensity?: string; transitions?: string }>(req);
      const o: Record<string, string> = {};
      if (b.intensity && ["off", "minimal", "balanced", "rich"].includes(b.intensity)) o.intensity = b.intensity;
      if (b.transitions && ["whoosh", "swish", "soft", "none"].includes(b.transitions)) o.transitions = b.transitions;
      const p = makePlan(m[1], o);
      return { stats: p.stats, prefs: p.prefs, sfx: p.sfx, music: p.music, needs: p.needs, cues: p.cues.map((c) => ({ t: c.t, kind: c.kind, source: c.source, text: c.text, kept: c.kept, sound: c.sound, gainDb: c.gainDb, drop: c.drop, reason: c.reason })) };
    },
  ],
  ["DELETE", /^\/api\/jobs\/([a-z0-9]+)$/, (_r, m) => cancelJob(m[1])],
  ["GET", /^\/api\/voices$/, () => voiceCatalogue()],
  [
    "GET",
    /^\/api\/styles$/,
    () => {
      const idx = tryJson<Record<string, { at: string }>>(path.join(ROOT, "previews", "styles", "index.json"), {});
      return BRAND_STYLE_LIST.map((st) => ({ ...st, thumb: fs.existsSync(path.join(ROOT, "previews", "styles", `thumb-${st.id}.jpg`)) ? `/style-thumbs/thumb-${st.id}.jpg?v=${encodeURIComponent(idx[st.id]?.at ?? "")}` : null }));
    },
  ],
  [
    "POST",
    /^\/api\/voices\/sample$/,
    async (req) => {
      // local Kokoro only — voiceSample refuses every other provider, so this route can never make a paid request
      const b = await body<{ voice?: string; speed?: number }>(req);
      if (!b.voice) throw new HttpError(400, "voice required");
      try {
        return await voiceSample(b.voice, Number(b.speed ?? 1));
      } catch (e) {
        throw new HttpError((e as { status?: number }).status ?? 500, (e as Error).message);
      }
    },
  ],
  [
    "GET",
    /^\/api\/projects\/([a-z0-9-]+)\/pronounce$/,
    (_r, m, url) => {
      // words in the script the voice engine doesn't know or would guess, plus saved answers that apply
      const d = pdir(m[1]);
      const voice = url.searchParams.get("voice") || brandVoiceOf(d) || "af_heart";
      return { voice, ...pronunciationReport(d, voice) };
    },
  ],
  [
    "POST",
    /^\/api\/pronounce$/,
    async (req) => {
      const b = await body<{ word?: string; say?: string | null; scope?: string; project?: string; note?: string }>(req);
      const scope = b.scope === "project" ? "project" : "shared";
      const d = b.project ? pdir(b.project) : undefined;
      try {
        setPronunciation(String(b.word ?? ""), b.say === undefined ? null : b.say, scope, d, b.note);
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      if (b.project) broadcast({ type: "files", project: b.project, reason: `pronunciation ${b.word}` });
      return { ok: true };
    },
  ],
  [
    "DELETE",
    /^\/api\/pronounce$/,
    async (req) => {
      const b = await body<{ word?: string; scope?: string; project?: string }>(req);
      const d = b.project ? pdir(b.project) : undefined;
      removePronunciation(String(b.word ?? ""), b.scope === "project" ? "project" : "shared", d);
      if (b.project) broadcast({ type: "files", project: b.project, reason: `pronunciation ${b.word}` });
      return { ok: true };
    },
  ],
  [
    "POST",
    /^\/api\/pronounce\/sample$/,
    async (req) => {
      // local Kokoro only (pronunciationSample never calls another provider)
      const b = await body<{ word?: string; say?: string | null; voice?: string; speed?: number; project?: string }>(req);
      const d = b.project ? pdir(b.project) : undefined;
      try {
        const r = await pronunciationSample({ word: String(b.word ?? ""), say: b.say === "" ? undefined : b.say, voice: b.voice || (d ? brandVoiceOf(d) : undefined), speed: b.speed, dir: d });
        return { url: `/pron-samples/${r.key}.wav`, cached: r.cached, phonemes: r.phonemes, using: r.using };
      } catch (e) {
        throw new HttpError((e as { status?: number }).status ?? 500, (e as Error).message);
      }
    },
  ],
  [
    "GET",
    /^\/api\/brands$/,
    () =>
      fs
        .readdirSync(BRANDS_DIR)
        .filter((f) => f.endsWith(".json"))
        .map((f) => ({ id: f.replace(/\.json$/, ""), raw: tryJson(path.join(BRANDS_DIR, f), {}) })),
  ],
  [
    "PUT",
    /^\/api\/brands\/([a-z0-9-]+)$/,
    async (req, m) => {
      const b = await body<{ brand: Record<string, unknown> }>(req);
      const parsed = BrandSchema.safeParse(b.brand);
      if (!parsed.success) throw new HttpError(422, "brand invalid", { errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) });
      if (parsed.data.id !== m[1]) throw new HttpError(422, "brand id must match");
      writeJson(path.join(BRANDS_DIR, `${m[1]}.json`), b.brand);
      // re-stage projects that use this brand so previews/renders pick it up
      for (const p of listProjects()) if (p.brand === m[1]) try {
        quietStage(p.id);
      } catch {
        /* project not stageable yet */
      }
      broadcast({ type: "brands" });
      return { ok: true };
    },
  ],
  ["GET", /^\/api\/usage$/, (_r, _m, url) => readUsage({ root: ROOT, jobHistory: JOB_HISTORY, rescan: url.searchParams.has("rescan") })],
  // reference library: analysed references, merged technique index, design rules, lessons
  [
    "GET",
    /^\/api\/library$/,
    () => {
      const ix = readIndex();
      const tf = path.join(LIB_DIR, "techniques.json");
      const techniques = fs.existsSync(tf) ? readJson<{ techniques: unknown[] }>(tf).techniques : buildTechniqueIndex();
      const rulesFile = path.join(LIB_DIR, "DESIGN-RULES.md");
      return {
        references: Object.values(ix.entries).sort((a, b) => a.slug.localeCompare(b.slug)),
        techniques,
        rules: fs.existsSync(rulesFile) ? fs.readFileSync(rulesFile, "utf8") : "",
        lessons: readLessons(),
      };
    },
  ],
  // 3D/asset library (assets/library): metadata, thumbnails, licences, approved animations
  [
    "GET",
    /^\/api\/assets$/,
    (_r, _m, url) => {
      const q = url.searchParams.get("q")?.trim();
      const list = q ? searchAssets(q).map((h) => ({ ...h.item, score: h.score })) : loadAssets();
      return { assets: list.map((a) => ({ ...a, thumbUrl: a.thumbnail ? `/asset-files/${a.kind}/${a.id}/${a.thumbnail}` : null, licenseVerdict: licenseVerdict(a.license.id) })) };
    },
  ],
  [
    "GET",
    /^\/api\/library\/search$/,
    (_r, _m, url) => searchTechniques(url.searchParams.get("q") ?? "", Number(url.searchParams.get("limit") ?? 8)),
  ],
  [
    "GET",
    /^\/api\/library\/(ig-[a-z0-9_-]+|[a-z0-9-]+)$/,
    (_r, m) => {
      const f = path.join(LIB_DIR, m[1], "analysis.json");
      if (!fs.existsSync(f)) throw new HttpError(404, `no analysis for ${m[1]}`);
      const sheets = fs.existsSync(path.join(LIB_DIR, m[1], "raw")) ? fs.readdirSync(path.join(LIB_DIR, m[1], "raw")).filter((x) => /^sheet-\d+\.jpg$/.test(x)).sort() : [];
      return { analysis: readJson(f), sheets: sheets.map((x) => `/library-files/${m[1]}/${x}`) };
    },
  ],
  [
    "POST",
    /^\/api\/lessons$/,
    async (req) => {
      const b = await body<{ text?: string; scope?: string; project?: string; tags?: string[] }>(req);
      if (!b.text?.trim()) throw new HttpError(400, "lesson text required");
      const scope = b.scope === "project" ? "project" : "universal";
      if (scope === "project" && !b.project) throw new HttpError(400, "project lessons need a project id");
      const l = addLesson({ text: b.text.trim(), scope, project: scope === "project" ? b.project : undefined, source: "feedback (workspace)", tags: b.tags ?? [] });
      broadcast({ type: "library", reason: "lesson added" });
      return l;
    },
  ],
  [
    "DELETE",
    /^\/api\/lessons\/(\d+)$/,
    (_r, m) => {
      retireLesson(Number(m[1]));
      broadcast({ type: "library", reason: "lesson retired" });
      return { ok: true };
    },
  ],
  ["GET", /^\/api\/status$/, () => Object.fromEntries(listProjects().map((p) => [p.id, p.status]))],
];

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${HOST}:${PORT}`);
  try {
    // only answer local requests from our own origin (defence against other sites calling the API)
    const origin = req.headers.origin;
    if (origin && origin !== `http://${HOST}:${PORT}` && origin !== `http://localhost:${PORT}`) throw new HttpError(403, "cross-origin request refused");
    if (url.pathname === "/api/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      res.write(`data: ${JSON.stringify({ type: "hello", build: lastBuild })}\n\n`);
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      for (const [method, re, h] of routes) {
        const m = url.pathname.match(re);
        if (m && method === req.method) {
          const out = await h(req, m, url);
          res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(out ?? null));
          return;
        }
      }
      throw new HttpError(404, `no route ${req.method} ${url.pathname}`);
    }
    if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "method not allowed");
    if (url.pathname === "/" || /^\/(project|brands|usage|library)(\/|$)/.test(url.pathname)) return sendFile(req, res, path.join(UI_DIR, "index.html"));
    if (url.pathname.startsWith("/build/")) return sendFile(req, res, under(BUILD_DIR, url.pathname.slice("/build/".length)));
    if (url.pathname === "/workspace.css") return sendFile(req, res, path.join(UI_DIR, "workspace.css"));
    // reference sheets for the local library browser (analysis input; served to this machine only, never staged)
    // brand style card thumbnails rendered by `fv style-sheet` (real stills of a project in each style)
    const st = /^\/style-thumbs\/(thumb-[a-z]+\.jpg)$/.exec(url.pathname);
    if (st) return sendFile(req, res, under(path.join(ROOT, "previews", "styles"), st[1]));
    // cached local Kokoro voice samples (voice picker)
    const vs = /^\/voice-samples\/([0-9a-f]{24}\.wav)$/.exec(url.pathname);
    if (vs) {
      const f = sampleFile(vs[1]);
      if (!f) throw new HttpError(404, "sample not found");
      return sendFile(req, res, f, "public, max-age=86400");
    }
    const ps = /^\/pron-samples\/([0-9a-f]{24}\.wav)$/.exec(url.pathname);
    if (ps) {
      const f = path.join(PRON_SAMPLE_DIR, ps[1]);
      if (!fs.existsSync(f)) throw new HttpError(404, "sample not found");
      return sendFile(req, res, f, "public, max-age=86400");
    }
    const af = /^\/asset-files\/([a-z]+)\/([a-z0-9-]+)\/(thumb\.jpg)$/.exec(url.pathname);
    if (af) return sendFile(req, res, under(path.join(ASSET_LIBRARY_DIR, af[1], af[2]), af[3]), "max-age=300");
    const lib = /^\/library-files\/([a-z0-9_-]+)\/(sheet-\d+\.jpg)$/.exec(url.pathname);
    if (lib) return sendFile(req, res, under(path.join(LIB_DIR, lib[1], "raw"), lib[2]));
    const files = /^\/files\/([a-z0-9-]+)\/(.+)$/.exec(url.pathname);
    if (files) {
      const d = pdir(files[1]);
      const rel = decodeURIComponent(files[2]);
      if (!/^(out|review|assets)\//.test(rel) && rel !== "narration.wav") throw new HttpError(403, "only out/, review/, assets/ and narration.wav are served");
      return sendFile(req, res, under(d, rel));
    }
    // everything else: public/ (fonts, sfx, characters, staged projects) for the in-browser Player
    return sendFile(req, res, under(PUBLIC_DIR, url.pathname.slice(1)), url.pathname.startsWith("/_projects/") ? "no-cache" : "max-age=300");
  } catch (e) {
    const err = e instanceof HttpError ? e : new HttpError(500, (e as Error).message);
    if (!(e instanceof HttpError)) console.error(e);
    if (!res.headersSent) res.writeHead(err.status, { "Content-Type": "application/json" }).end(JSON.stringify({ error: err.message, ...(err.extra ?? {}) }));
  }
});

// project file changes (agent edits, CLI runs) → clients refetch; status changes → live status line
const debounce = new Map<string, NodeJS.Timeout>();
fs.watch(PROJECTS_DIR, { recursive: true }, (_ev, file) => {
  if (!file) return;
  const [proj, ...rest] = file.split(path.sep);
  const rel = rest.join("/");
  if (!ID_RE.test(proj)) return;
  // stills land one by one while `fv stills` runs: tell boards (not the heavy project view) so frames appear live
  if (/^review\/stills\/f\d+\.png$/.test(rel)) {
    clearTimeout(debounce.get(`${proj}:stills`));
    debounce.set(`${proj}:stills`, setTimeout(() => broadcast({ type: "stills", project: proj }), 300));
    return;
  }
  if (/^(out\/.*\.raw\.mp4|review\/stills|\.fv\/status-log)/.test(rel)) return;
  if (rel === ".fv/status.json") {
    broadcast({ type: "status", project: proj, status: getStatus(proj) });
    return;
  }
  clearTimeout(debounce.get(proj));
  debounce.set(
    proj,
    setTimeout(() => broadcast({ type: "files", project: proj, reason: rel }), 400),
  );
});

await startBundler();
server.listen(PORT, HOST, () => {
  console.log(`Full Visual Studio workspace → http://${HOST}:${PORT}  (${os.platform()}, root ${ROOT})`);
});
