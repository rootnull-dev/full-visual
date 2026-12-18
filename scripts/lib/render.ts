import fs from "node:fs";
import path from "node:path";
import { loadProject, projectDir, stage } from "./project";
import { spawn } from "node:child_process";
import { c, ffprobe, ROOT, run, writeJson } from "./util";
import { setStatus } from "./workspace-state";
import { mixProject } from "./audio/project-audio";
import { remux } from "./audio/mix";

export type Quality = "draft" | "final";

/**
 * Render a project (or one scene) with Remotion, then master the audio with two-pass EBU R128
 * loudnorm to the project's target (default -14 LUFS / -1 dBTP) and mux without re-encoding video.
 */
/** Run Remotion's renderer and report "Rendered n/N" progress (printed as `FV_PROGRESS render n/N` + status file). */
function renderWithProgress(args: string[], onProgress: (done: number, total: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    console.log(c.dim(`$ npx ${args.join(" ")}`));
    const child = spawn("npx", args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" });
    let tail = "";
    let last = -1;
    const onData = (buf: Buffer) => {
      const text = buf.toString();
      tail = (tail + text).slice(-6000);
      for (const m of text.matchAll(/Rendered (\d+)\/(\d+)/g)) {
        const done = Number(m[1]);
        const total = Number(m[2]);
        const pct = Math.floor((done / total) * 50);
        if (pct !== last || done === total) {
          last = pct;
          onProgress(done, total);
        }
      }
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`remotion render exited with ${code}\n${tail.split(/\r?\n/).filter((l) => !/THREE\.Clock|^Rendered|Bundling/.test(l)).slice(-25).join("\n")}`))));
  });
}

export async function renderProject(id: string, opts: { quality: Quality; scene?: string; out?: string; concurrency?: number; audioEngine?: "fv" | "remotion" }) {
  const resolved = stage(id);
  const { project } = loadProject(id);
  const outDir = path.join(projectDir(id), "out");
  fs.mkdirSync(outDir, { recursive: true });
  const suffix = opts.scene ? `scene-${opts.scene}` : opts.quality;
  const raw = path.join(outDir, `${id}-${suffix}.raw.mp4`);
  const finalPath = opts.out ?? path.join(outDir, `${id}-${suffix}.mp4`);

  // Audio is mixed by the sound engine (scripts/lib/audio) after a muted picture render, so changing SFX/music later
  // only re-mixes audio (`fv audio remix`) — the picture (Three.js / Blender / Remotion) is never re-rendered for it.
  // Single-scene previews and --audio-engine remotion keep Remotion's in-browser mix.
  const engineAudio = (opts.audioEngine ?? "fv") === "fv" && !opts.scene && (!!project.narration || project.sfx.length > 0 || !!project.music);
  const args = ["remotion", "render", "src/index.ts", id, raw, "--codec=h264", "--pixel-format=yuv420p", "--audio-codec=aac", "--audio-bitrate=320k", "--log=info"];
  if (engineAudio) args.push("--muted");
  if (opts.quality === "draft") args.push("--scale=0.5", "--crf=26");
  else args.push(`--crf=${project.render.crf}`, "--x264-preset=slow");
  if (opts.concurrency) args.push(`--concurrency=${opts.concurrency}`);
  if (opts.scene) {
    const s = resolved.scenes.find((x) => x.id === opts.scene);
    if (!s) throw new Error(`No scene "${opts.scene}". Scenes: ${resolved.scenes.map((x) => x.id).join(", ")}`);
    const next = resolved.scenes[s.index + 1];
    const end = Math.min(resolved.durationInFrames - 1, s.endFrame - 1 + (next ? next.transition.frames : 0));
    args.push(`--frames=${s.startFrame}-${end}`);
  }
  const t0 = Date.now();
  await renderWithProgress(args, (done, total) => {
    console.log(`FV_PROGRESS render ${done}/${total}`);
    setStatus(id, { stage: "final", scene: opts.scene, step: `Rendering ${opts.scene ? `scene ${opts.scene}` : opts.quality}`, progress: { done, total }, actor: "render" });
  });
  const renderSec = (Date.now() - t0) / 1000;

  // Master audio (skip for silent fixtures without audio track)
  const probe = ffprobe(raw);
  let loudness: Record<string, string> | null = null;
  let engine: Record<string, unknown> | null = null;
  if (engineAudio) {
    const picture = path.join(outDir, `${id}-${suffix}.video.mp4`);
    fs.renameSync(raw, picture);
    setStatus(id, { stage: "final", step: "Mixing audio (sound engine)", actor: "render" });
    const mix = mixProject(id, { from: "storyboard", tag: suffix });
    const rm = remux(picture, path.join(ROOT, mix.master), finalPath, project.render.audioBitrate);
    engine = { master: mix.master, lufs: mix.master_.I, truePeak: mix.master_.TP, lra: mix.master_.LRA, stems: mix.stems, cached: mix.cached, picture: path.relative(ROOT, picture), pictureMd5: rm.videoMd5After, pictureUnchanged: rm.identical };
    console.log(c.dim(`  audio: sound engine ${mix.master_.I} LUFS / ${mix.master_.TP} dBTP (picture kept at ${path.relative(ROOT, picture)} for audio-only remixes)`));
  } else if (probe.audio) {
    const target = project.quality;
    const pass1 = run("ffmpeg", ["-hide_banner", "-nostats", "-i", raw, "-af", `loudnorm=I=${target.loudnessLufs}:TP=${target.truePeakDb}:LRA=11:print_format=json`, "-f", "null", "-"], { quiet: true });
    const m = /\{[\s\S]*?"input_i"[\s\S]*?\}/.exec(pass1.stderr);
    if (!m) throw new Error("loudnorm pass 1 produced no measurement");
    loudness = JSON.parse(m[0]);
    const af = `loudnorm=I=${target.loudnessLufs}:TP=${target.truePeakDb}:LRA=11:measured_I=${loudness!.input_i}:measured_TP=${loudness!.input_tp}:measured_LRA=${loudness!.input_lra}:measured_thresh=${loudness!.input_thresh}:offset=${loudness!.target_offset}:linear=true,aresample=48000`;
    run("ffmpeg", ["-hide_banner", "-v", "error", "-y", "-i", raw, "-map", "0:v", "-map", "0:a", "-c:v", "copy", "-af", af, "-c:a", "aac", "-b:a", project.render.audioBitrate, "-t", (probe.video?.frames && probe.video.fps ? probe.video.frames / probe.video.fps : probe.duration).toFixed(4), "-movflags", "+faststart", finalPath], { quiet: true });
    fs.rmSync(raw);
  } else {
    fs.renameSync(raw, finalPath);
  }
  const meta = ffprobe(finalPath);
  const manifest = {
    project: id,
    file: path.relative(ROOT, finalPath),
    quality: opts.quality,
    scene: opts.scene ?? null,
    mode: resolved.mode,
    renderedAt: new Date().toISOString(),
    renderSeconds: Math.round(renderSec),
    expectedDurationSec: opts.scene ? null : resolved.durationInFrames / resolved.fps,
    probe: meta,
    loudnessPass1: loudness,
    audioEngine: engine,
  };
  writeJson(path.join(outDir, `render-${suffix}.json`), manifest);
  console.log(c.green(`✔ rendered ${path.relative(ROOT, finalPath)}  ${meta.video?.width}x${meta.video?.height} @${meta.video?.fps}fps  ${meta.duration.toFixed(2)}s  (${Math.round(renderSec)}s)`));
  return finalPath;
}

/** Render specific frames as PNG stills (for fast visual review without a full render). */
export function renderStills(id: string, frames: number[], outDir: string, opts: { scale?: number } = {}) {
  stage(id);
  fs.mkdirSync(outDir, { recursive: true });
  const files: string[] = [];
  for (const f of frames) {
    const file = path.join(outDir, `f${String(f).padStart(5, "0")}.png`);
    run("npx", ["remotion", "still", "src/index.ts", id, file, `--frame=${f}`, `--scale=${opts.scale ?? 0.5}`, "--log=error"], { quiet: true });
    files.push(file);
  }
  return files;
}

/** Build a labelled contact sheet from a video at the given timestamps. */
export function contactSheet(video: string, times: number[], out: string, opts: { cols?: number; width?: number; labels?: string[] } = {}) {
  const cols = opts.cols ?? 6;
  const w = opts.width ?? 260;
  const tmp = path.join(path.dirname(out), `.cs-${path.basename(out, path.extname(out))}`);
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  times.forEach((t, i) => {
    const label = (opts.labels?.[i] ?? `${t.toFixed(2)}s`).replace(/[:'\\]/g, " ");
    run(
      "ffmpeg",
      ["-v", "error", "-y", "-ss", String(Math.max(0, t)), "-i", video, "-frames:v", "1", "-vf", `scale=${w}:-2,drawbox=x=0:y=0:w=iw:h=26:color=black@0.6:t=fill,drawtext=text='${label}':x=6:y=5:fontsize=16:fontcolor=white:fontfile=/System/Library/Fonts/Supplemental/Arial.ttf`, path.join(tmp, `${String(i).padStart(4, "0")}.png`)],
      { quiet: true, allowFail: true },
    );
  });
  const rows = Math.ceil(times.length / cols);
  run("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", path.join(tmp, "%04d.png"), "-vf", `tile=${cols}x${rows}:padding=4:margin=4:color=0x202024`, "-frames:v", "1", "-q:v", "3", out], { quiet: true });
  fs.rmSync(tmp, { recursive: true, force: true });
  return out;
}
