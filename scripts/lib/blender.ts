import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import type { ResolvedProject, ResolvedScene } from "../../src/storyboard/timeline";
import { getAsset, mainFile, LIBRARY_DIR, recordAnimation } from "./assets/library";
import { projectDir } from "./project";
import { PUBLIC_DIR, ROOT, sha256 } from "./util";

/**
 * Blender bridge: storyboard scene (component "BlenderShot") → job JSON → headless Blender → frame sequence.
 *
 * Caching / incremental rendering: the output folder is keyed by a hash of the job (timing in frames, presets,
 * quality), the runner script and the model's sha256. Same inputs → same folder → nothing re-renders; Blender also
 * skips frames already on disk (use_overwrite=false), so an interrupted render resumes. Previews are proxies
 * (Eevee, half resolution, every 2nd frame); finals are full resolution (Eevee with ray tracing, or Cycles on the
 * Metal GPU with --engine cycles).
 */
export const BLENDER_SCRIPT = path.join(ROOT, "tools", "blender", "fv_blender.py");
export const BLENDER_COMPONENT = "BlenderShot";

export type BlenderQuality = "preview" | "final";
export type ClipInfo = {
  quality: BlenderQuality;
  dir: string; // relative to projects/<id>/assets
  frames: number;
  step: number;
  width: number;
  height: number;
  ext: "png" | "jpg";
  hash: string;
  engine: string;
  renderSeconds?: number;
  at?: string;
};

export function findBlender(): string | null {
  const cands = [process.env.BLENDER_BIN, "/Applications/Blender.app/Contents/MacOS/Blender"].filter(Boolean) as string[];
  if (process.platform === "win32") {
    // Windows installer default: C:\Program Files\Blender Foundation\Blender <version>\blender.exe (newest first)
    const base = path.join(process.env.ProgramFiles ?? "C:\\Program Files", "Blender Foundation");
    if (fs.existsSync(base))
      for (const d of fs.readdirSync(base).sort().reverse()) cands.push(path.join(base, d, "blender.exe"));
  }
  for (const c of cands) if (fs.existsSync(c)) return c;
  try {
    const out = execFileSync(process.platform === "win32" ? "where" : "which", ["blender"], { encoding: "utf8" });
    return out.split(/\r?\n/)[0].trim() || null;
  } catch {
    return null;
  }
}

export function blenderVersion(bin: string): string {
  return execFileSync(bin, ["--version"], { encoding: "utf8" }).split("\n")[0].trim();
}

type BlenderProps = {
  asset: string;
  hdri?: string;
  hdriStrength?: number;
  look?: string;
  lighting?: string;
  grade?: string;
  camera?: Record<string, unknown>;
  parts?: Record<string, unknown>;
  particles?: Record<string, unknown> | false;
  animation?: Array<Record<string, unknown> & { type: string; start?: string | number; end?: string | number; duration?: number }>;
  engine?: "eevee" | "cycles";
};

const QUALITY: Record<BlenderQuality, { scale: number; step: number; samples: number; cyclesSamples: number; motionBlur: boolean }> = {
  preview: { scale: 50, step: 2, samples: 16, cyclesSamples: 32, motionBlur: false },
  final: { scale: 100, step: 1, samples: 64, cyclesSamples: 128, motionBlur: true },
};

/** scene-local Blender frame (1-based) for an animation time: event id, seconds from scene start, or "end". */
export function blenderFrame(ref: string | number | undefined, scene: ResolvedScene, fps: number, fallback: number): number {
  if (ref === undefined) return fallback;
  if (typeof ref === "number") return Math.round(ref * fps) + 1;
  if (ref === "start") return 1;
  if (ref === "end") return scene.endFrame - scene.startFrame;
  const m = /^([a-z0-9-]+)([+-]\d*\.?\d+)?$/.exec(ref);
  const ev = m ? scene.events[m[1]] : undefined;
  if (ev === undefined) throw new Error(`scene "${scene.id}": animation time "${ref}" is not an event id (events: ${Object.keys(scene.events).join(", ")})`);
  return ev - scene.startFrame + Math.round(Number(m?.[2] ?? 0) * fps) + 1;
}

/** Frames the clip must cover: the scene plus the next scene's transition overlap. */
export function clipFrames(project: ResolvedProject, scene: ResolvedScene): number {
  const next = project.scenes[scene.index + 1];
  const overlap = next && next.transition.type !== "cut" ? next.transition.frames : 0;
  return scene.endFrame - scene.startFrame + overlap;
}

export function buildJob(project: ResolvedProject, scene: ResolvedScene, quality: BlenderQuality, opts: { engine?: "eevee" | "cycles"; libraryRoot?: string } = {}) {
  const bp = (scene.props.blender ?? {}) as BlenderProps;
  if (!bp.asset) throw new Error(`scene "${scene.id}": props.blender.asset is required (a library asset id)`);
  const root = opts.libraryRoot ?? LIBRARY_DIR;
  const asset = getAsset(bp.asset, root);
  if (!asset) throw new Error(`asset "${bp.asset}" is not in the library (fv asset search …)`);
  const model = mainFile(asset, root);
  if (!model) throw new Error(`asset "${bp.asset}" has no main file`);
  const hdriAsset = bp.hdri ? getAsset(bp.hdri, root) : undefined;
  const q = QUALITY[quality];
  const engine = opts.engine ?? bp.engine ?? "eevee";
  const frames = clipFrames(project, scene);
  const fps = project.fps;
  const animation = (bp.animation ?? []).map((a) => {
    const start = blenderFrame(a.start, scene, fps, 1);
    const end = a.end !== undefined ? blenderFrame(a.end, scene, fps, frames) : a.duration ? start + Math.round(a.duration * fps) : frames;
    return { ...a, start: Math.max(1, start), end: Math.min(frames, Math.max(start + 1, end)) };
  });
  const brand = project.brandProfile.colors;
  const modelSha = asset.files.find((f) => f.role === "main")?.sha256 ?? "";
  const body = {
    mode: "render",
    quality,
    engine,
    samples: engine === "cycles" ? q.cyclesSamples : q.samples,
    frames,
    fps,
    motion_blur: q.motionBlur,
    design: [project.width, project.height],
    brand: { accent: brand.accent, bg: brand.bg },
    model: { path: model, size: 1.0 },
    hdri: hdriAsset ? { path: mainFile(hdriAsset, root), strength: bp.hdriStrength ?? 0.6 } : undefined,
    parts: bp.parts ?? { split: "auto", max: 8, layers: 4 },
    presets: {
      look: bp.look ?? "realistic",
      lighting: bp.lighting ?? "studio-rim",
      grade: bp.grade,
      camera: bp.camera ?? {},
      animation,
      particles: bp.particles === false ? undefined : bp.particles,
    },
    output: { width: project.width, height: project.height, scale: q.scale, step: q.step, transparent: true, format: "PNG" },
    track: true,
    save_blend: true,
  };
  const scriptSha = sha256(fs.readFileSync(BLENDER_SCRIPT, "utf8"));
  // hash without absolute paths, so moving the repo does not invalidate renders
  const hashInput = JSON.stringify({ ...body, model: { sha: modelSha }, hdri: hdriAsset ? hdriAsset.files[0]?.sha256 : null, scriptSha });
  const hash = sha256(hashInput).slice(0, 12);
  // forward slashes on every OS: clip.json stores it and the player loads it as a URL
  const rel = path.posix.join("renders", scene.id, `${quality}-${engine}-${hash}`);
  const dir = path.join(projectDir(project.id), "assets", rel);
  return { job: { ...body, output: { ...body.output, dir } }, hash, rel, dir, asset, frames, step: q.step, engine };
}

/** Frame files Blender will write for a job (1-based, every `step`). */
export function expectedFrames(frames: number, step: number): number[] {
  const out: number[] = [];
  for (let f = 1; f <= frames; f += step) out.push(f);
  return out;
}

export function isComplete(dir: string, frames: number, step: number): boolean {
  return expectedFrames(frames, step).every((f) => {
    const p = path.join(dir, `${String(f).padStart(4, "0")}.png`);
    return fs.existsSync(p) && fs.statSync(p).size > 0;
  });
}

export async function renderScene(
  project: ResolvedProject,
  scene: ResolvedScene,
  quality: BlenderQuality,
  opts: { engine?: "eevee" | "cycles"; onLine?: (l: string) => void } = {},
): Promise<ClipInfo & { cached: boolean }> {
  const bin = findBlender();
  if (!bin) throw new Error("Blender not found (set BLENDER_BIN or install Blender.app)");
  const b = buildJob(project, scene, quality, opts);
  fs.mkdirSync(b.dir, { recursive: true });
  const info: ClipInfo = { quality, dir: b.rel, frames: b.frames, step: b.step, width: project.width, height: project.height, ext: "png", hash: b.hash, engine: b.engine };
  let cached = isComplete(b.dir, b.frames, b.step) && fs.existsSync(path.join(b.dir, "track.json"));
  if (!cached) {
    const jobFile = path.join(b.dir, "job.json");
    fs.writeFileSync(jobFile, JSON.stringify(b.job, null, 1));
    const t0 = Date.now();
    await new Promise<void>((resolve, reject) => {
      const p = spawn(bin, ["-b", "--factory-startup", "--python-exit-code", "1", "-P", BLENDER_SCRIPT, "--", jobFile], { stdio: ["ignore", "pipe", "pipe"] });
      let tail = "";
      const onData = (d: Buffer) => {
        const s = d.toString();
        tail = (tail + s).slice(-4000);
        for (const line of s.split("\n")) if (line.trim()) opts.onLine?.(line);
      };
      p.stdout.on("data", onData);
      p.stderr.on("data", onData);
      p.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`Blender exited ${code}\n${tail}`))));
    });
    info.renderSeconds = +((Date.now() - t0) / 1000).toFixed(1);
    if (!isComplete(b.dir, b.frames, b.step)) throw new Error(`Blender finished but frames are missing in ${b.dir}`);
  }
  info.at = new Date().toISOString();
  writeClipPointer(project.id, scene.id, info);
  recordAnimation(b.asset.id, {
    preset: (scene.props.blender as BlenderProps).animation?.map((a) => a.type).join("+") || "static",
    project: project.id,
    scene: scene.id,
    status: "draft",
    params: { ...(scene.props.blender as Record<string, unknown>) },
  });
  return { ...info, cached };
}

const pointerFile = (pid: string, sceneId: string) => path.join(projectDir(pid), "assets", "renders", sceneId, "clip.json");

export function writeClipPointer(pid: string, sceneId: string, info: ClipInfo) {
  const f = pointerFile(pid, sceneId);
  const cur = fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as Partial<Record<BlenderQuality, ClipInfo>>) : {};
  cur[info.quality] = info;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(cur, null, 1));
}

/**
 * Pick the clip a scene should show: an up-to-date final, else an up-to-date preview, else the newest stale one
 * (flagged), else none (the component shows a placeholder). "Up to date" = same job hash as the current storyboard.
 */
export function chooseClip(project: ResolvedProject, scene: ResolvedScene): (ClipInfo & { stale: boolean }) | null {
  const f = pointerFile(project.id, scene.id);
  if (!fs.existsSync(f)) return null;
  const cur = JSON.parse(fs.readFileSync(f, "utf8")) as Partial<Record<BlenderQuality, ClipInfo>>;
  const assetsDir = path.join(projectDir(project.id), "assets");
  const ok = (c?: ClipInfo) => c && isComplete(path.join(assetsDir, c.dir), c.frames, c.step);
  const fresh = (q: BlenderQuality) => {
    const c = cur[q];
    if (!ok(c)) return null;
    try {
      return buildJob(project, scene, q, { engine: c!.engine as "eevee" | "cycles" }).hash === c!.hash ? c! : null;
    } catch {
      return null;
    }
  };
  const best = fresh("final") ?? fresh("preview");
  if (best) return { ...best, stale: false };
  const any = [cur.final, cur.preview].filter(ok).sort((a, b) => String(b!.at).localeCompare(String(a!.at)))[0];
  return any ? { ...any, stale: true } : null;
}

/**
 * Stage step for Blender scenes: copy the chosen clip's frames (only missing/changed files) into public/_projects and
 * inject `_clip` (src, frames, step, tracks for callouts) into the resolved scene props.
 */
export function stageBlenderScenes(project: ResolvedProject): string[] {
  const notes: string[] = [];
  for (const scene of project.scenes) {
    if (scene.component !== BLENDER_COMPONENT) continue;
    const clip = chooseClip(project, scene);
    if (!clip) {
      notes.push(`${scene.id}: no Blender render yet — placeholder shown (run \`fv blender ${project.id} --scene ${scene.id}\`)`);
      scene.props = { ...scene.props, _clip: null };
      continue;
    }
    if (clip.stale) notes.push(`${scene.id}: showing a STALE ${clip.quality} render (timing or presets changed) — re-run \`fv blender\``);
    const src = path.join(projectDir(project.id), "assets", clip.dir);
    const dst = path.join(PUBLIC_DIR, "_projects", project.id, "assets", clip.dir);
    fs.mkdirSync(dst, { recursive: true });
    for (const f of fs.readdirSync(src)) {
      if (!/\.(png|jpg|json)$/.test(f) || f === "job.json") continue;
      const a = path.join(src, f);
      const b = path.join(dst, f);
      if (!fs.existsSync(b) || fs.statSync(b).size !== fs.statSync(a).size) fs.copyFileSync(a, b);
    }
    const callouts = (scene.props.callouts ?? []) as Array<{ part: string }>;
    const trackFile = path.join(src, "track.json");
    const tracks: Record<string, Array<[number, number]>> = {};
    if (fs.existsSync(trackFile)) {
      const t = JSON.parse(fs.readFileSync(trackFile, "utf8")) as { parts: Record<string, Array<[number, number]>> };
      for (const name of ["_target", ...callouts.map((c) => c.part)]) {
        const key = Object.keys(t.parts).find((k) => k === name || k.startsWith(name));
        if (key) tracks[name] = t.parts[key];
      }
    }
    scene.props = { ...scene.props, _clip: { src: `assets/${clip.dir}`, frames: clip.frames, step: clip.step, quality: clip.quality, stale: clip.stale, ext: clip.ext, tracks } };
    notes.push(`${scene.id}: ${clip.quality} clip ${clip.dir} (${clip.frames} frames, step ${clip.step})${clip.stale ? " STALE" : ""}`);
  }
  return notes;
}
