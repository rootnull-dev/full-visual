/**
 * Render the three storyboard keyframes (beginning / middle / end) of each scene as PNGs for the workspace.
 *
 *   tsx scripts/workspace/keyframes.ts <projectId> [--scenes a,b] [--force] [--scale 0.4]
 *   tsx scripts/workspace/keyframes.ts <projectId> --scenes a --probe 0,1.5,3   (extra frames at scene-local seconds →
 *     review/probe/<scene>-<t>.png + a contact sheet; no cache/index/renderer-report writes — for iterating on a scene)
 *
 * Caching: the Remotion bundle is reused while the code hash (src/, projects/*\/scenes, fonts, characters) is unchanged,
 * one browser renders every frame, and a scene is skipped when its content hash (resolved scene + its words + scene
 * code) matches the last render. Frames use the *current* storyboard via inputProps, so no re-bundle is needed for
 * storyboard edits. Output: projects/<id>/review/keyframes/<scene>-{a,b,c}.png + index.json.
 *
 * Renderer proof: Scene3D logs `FV_RENDERER {json}` for every frame WebGL actually draws. Those logs are collected per
 * scene into projects/<id>/review/renderers.json next to the scene's declared `render.engine`. A scene that declares
 * "three" or "mixed" but drew no Three.js geometry in any keyframe fails the job (exit 1) — no silent fallback.
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderStill, selectComposition } from "@remotion/renderer";
import { projectDir, stage } from "../lib/project";
import { glRenderer, parseArgs, PROJECTS_DIR, PUBLIC_DIR, readJson, ROOT, writeJson } from "../lib/util";
import { setStatus } from "../lib/workspace-state";
import { KEYFRAME_SCALE, keyframeFrames, sceneCodeHash, sceneKeyframeHash } from "../lib/keyframe-hash";
import type { ResolvedProject } from "../../src/storyboard/timeline";
import type { RendererRecord } from "../../src/three/Scene3D";
import { judgeRenderer as judge, type RendererReport } from "../lib/renderer-check";

const { pos, flags } = parseArgs(process.argv.slice(2));
const id = pos[0];
if (!id) {
  console.error("usage: keyframes.ts <projectId> [--scenes a,b] [--force]");
  process.exit(2);
}

function walk(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, out);
    else out.push(f);
  }
  return out;
}

function codeHash(): string {
  const files = [
    ...walk(path.join(ROOT, "src")),
    ...fs.readdirSync(PROJECTS_DIR).flatMap((p) => walk(path.join(PROJECTS_DIR, p, "scenes"))),
    ...walk(path.join(PUBLIC_DIR, "fonts")),
    ...walk(path.join(PUBLIC_DIR, "characters")),
    path.join(ROOT, "remotion.config.ts"),
  ]
    .filter((f) => fs.existsSync(f) && !f.includes(`${path.sep}generated${path.sep}projects.ts`))
    .sort();
  const h = createHash("sha256");
  for (const f of files) h.update(f + "\0" + fs.statSync(f).mtimeMs + "\0" + fs.statSync(f).size);
  // composition registrations (ids + durations) are baked into the bundle
  const reg = path.join(ROOT, "src/generated/projects.ts");
  if (fs.existsSync(reg)) h.update(fs.readFileSync(reg));
  for (const p of fs.existsSync(path.join(PUBLIC_DIR, "_projects")) ? fs.readdirSync(path.join(PUBLIC_DIR, "_projects")) : []) {
    const r = path.join(PUBLIC_DIR, "_projects", p, "resolved.json");
    if (fs.existsSync(r)) h.update(`${p}:${readJson<ResolvedProject>(r).durationInFrames}`);
  }
  return h.digest("hex").slice(0, 16);
}

async function main() {
  setStatus(id, { stage: "storyboard", step: "Preparing keyframes (staging + bundle)", actor: "keyframes" });
  const resolved = stage(id);
  const hash = codeHash();
  const bundleDir = path.join(ROOT, "cache", "workspace-bundle", hash);
  if (!fs.existsSync(path.join(bundleDir, "index.html"))) {
    console.log("FV_PROGRESS bundle 0/1");
    fs.rmSync(path.join(ROOT, "cache", "workspace-bundle"), { recursive: true, force: true });
    await bundle({ entryPoint: path.join(ROOT, "src/index.ts"), outDir: bundleDir, publicDir: PUBLIC_DIR, onProgress: () => undefined });
    console.log("FV_PROGRESS bundle 1/1");
  } else console.log("bundle cache hit", hash);

  const codeHashForScenes = sceneCodeHash(id);
  const outDir = path.join(projectDir(id), "review", "keyframes");
  fs.mkdirSync(outDir, { recursive: true });
  const indexFile = path.join(outDir, "index.json");
  const index = fs.existsSync(indexFile) ? readJson<Record<string, { hash: string; frames: number[]; files: string[]; at: string }>>(indexFile) : {};
  const only = flags.scenes ? String(flags.scenes).split(",") : null;
  const scale = flags.scale ? Number(flags.scale) : KEYFRAME_SCALE;

  if (flags.probe) {
    const ts = String(flags.probe).split(",").map(Number);
    const probeDir = path.join(projectDir(id), "review", "probe");
    fs.mkdirSync(probeDir, { recursive: true });
    const browser = await openBrowser("chrome", { chromiumOptions: { gl: glRenderer() } });
    const inputProps = { project: resolved, debug: false };
    const composition = await selectComposition({ serveUrl: bundleDir, id, inputProps, puppeteerInstance: browser });
    try {
      for (const sc of resolved.scenes.filter((s) => !only || only.includes(s.id))) {
        for (const t of ts) {
          const frame = Math.max(sc.startFrame, Math.min(sc.endFrame - 1, sc.startFrame + Math.round(t * resolved.fps)));
          const file = path.join(probeDir, `${sc.id}-${t.toFixed(2)}.png`);
          await renderStill({ serveUrl: bundleDir, composition, frame, output: file, inputProps, scale, puppeteerInstance: browser, overwrite: true, chromiumOptions: { gl: "angle" } });
          console.log(`probe ${path.relative(ROOT, file)} (frame ${frame})`);
        }
      }
    } finally {
      await browser.close({ silent: true });
    }
    setStatus(id, { stage: "storyboard", step: `Probe frames rendered (${ts.length} per scene)`, done: true, actor: "keyframes" });
    return;
  }

  const jobs = resolved.scenes
    .filter((s) => !only || only.includes(s.id))
    .map((s) => ({ scene: s, frames: keyframeFrames(s), hash: sceneKeyframeHash(resolved, s, codeHashForScenes, scale) }))
    .filter((j) => flags.force || index[j.scene.id]?.hash !== j.hash || !index[j.scene.id].files.every((f) => fs.existsSync(path.join(outDir, f))));

  if (!jobs.length) {
    console.log("keyframes up to date");
    setStatus(id, { stage: "storyboard", step: "Keyframes up to date", done: true, actor: "keyframes" });
    return;
  }
  const chromiumOptions = { gl: glRenderer() };
  const browser = await openBrowser("chrome", { chromiumOptions });
  const renderersFile = path.join(projectDir(id), "review", "renderers.json");
  const renderers = fs.existsSync(renderersFile) ? readJson<Record<string, RendererReport>>(renderersFile) : {};
  let recs: Array<RendererRecord & { frame: number }> = [];
  let curFrame = 0;
  const onBrowserLog = (log: { text: string }) => {
    if (!log.text.startsWith("FV_RENDERER ")) return;
    try {
      recs.push({ ...(JSON.parse(log.text.slice(12)) as RendererRecord), frame: curFrame });
    } catch {
      /* ignore malformed */
    }
  };
  const failures: string[] = [];
  const inputProps = { project: resolved, debug: false };
  const composition = await selectComposition({ serveUrl: bundleDir, id, inputProps, puppeteerInstance: browser });
  const total = jobs.length * 3;
  let done = 0;
  try {
    for (const j of jobs) {
      const files: string[] = [];
      recs = [];
      for (const [k, frame] of j.frames.entries()) {
        const file = `${j.scene.id}-${"abc"[k]}.png`;
        curFrame = Math.max(0, Math.min(resolved.durationInFrames - 1, frame));
        await renderStill({ serveUrl: bundleDir, composition, frame: curFrame, output: path.join(outDir, file), inputProps, scale, puppeteerInstance: browser, overwrite: true, onBrowserLog, chromiumOptions });
        files.push(file);
        done++;
        console.log(`FV_PROGRESS keyframes ${done}/${total}`);
        setStatus(id, { stage: "storyboard", scene: j.scene.id, step: `Rendering keyframes for ${j.scene.id}`, progress: { done, total }, actor: "keyframes" });
      }
      const rep = judge(j.scene, recs);
      renderers[j.scene.id] = rep;
      writeJson(renderersFile, renderers);
      console.log(`FV_RENDERER_SCENE ${j.scene.id} declared=${rep.declared ?? "-"} actual=${rep.actual}${rep.layers.length ? ` tris=${Math.max(...rep.layers.map((l) => l.sceneTriangles))}` : ""}${rep.issue ? ` (${rep.issue})` : ""}`);
      if (!rep.ok) {
        failures.push(`${j.scene.id}: ${rep.issue}`);
        continue; // no cache entry → re-rendered next time
      }
      index[j.scene.id] = { hash: j.hash, frames: j.frames, files, at: new Date().toISOString() };
      writeJson(indexFile, index);
    }
  } finally {
    await browser.close({ silent: true });
  }
  if (failures.length) {
    setStatus(id, { stage: "storyboard", step: `Renderer check failed: ${failures.join("; ").slice(0, 200)}`, done: true, actor: "keyframes" });
    console.error(`renderer check failed:\n - ${failures.join("\n - ")}`);
    process.exit(1);
  }
  setStatus(id, { stage: "storyboard", step: `Keyframes rendered for ${jobs.length} scene(s)`, done: true, actor: "keyframes" });
  console.log(`rendered ${done} keyframes for ${jobs.map((j) => j.scene.id).join(", ")}`);
}

main().catch((e) => {
  console.error((e as Error).stack ?? String(e));
  setStatus(id, { stage: "storyboard", step: `Keyframes failed: ${(e as Error).message.slice(0, 200)}`, done: true, actor: "keyframes" });
  process.exit(1);
});
