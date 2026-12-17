/** Content hash of one scene's storyboard keyframes (shared by the keyframe renderer and the workspace server). */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { ResolvedProject, ResolvedScene } from "../../src/storyboard/timeline";
import { PROJECTS_DIR, ROOT } from "./util";

export const KEYFRAME_SCALE = 0.4;

function files(dir: string, out: string[] = []): string[] {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) files(f, out);
    else if (/\.(tsx?|json|glsl)$/.test(e.name)) out.push(f);
  }
  return out;
}

/**
 * Hash of the code a project's scenes run: every file under projects/<id>/scenes/ plus the shared libraries scenes
 * import (src/three, src/components, src/animation, src/storyboard). Content-based, so an edit to any scene module or
 * shared component re-renders the affected keyframes (previously only scenes/index.tsx was hashed).
 */
export function sceneCodeHash(id: string) {
  const list = [
    ...files(path.join(PROJECTS_DIR, id, "scenes")),
    ...["three", "components", "animation", "storyboard"].flatMap((d) => files(path.join(ROOT, "src", d))),
  ].sort();
  if (!list.length) return "none";
  const h = createHash("sha256");
  for (const f of list) h.update(path.relative(ROOT, f) + "\0").update(fs.readFileSync(f));
  return h.digest("hex").slice(0, 12);
}

/** Beginning / middle / end frames sampled for a scene. */
export function keyframeFrames(s: ResolvedScene) {
  const dur = s.endFrame - s.startFrame;
  return [s.startFrame + Math.min(12, Math.floor(dur / 4)), Math.floor((s.startFrame + s.endFrame) / 2), s.endFrame - 2];
}

export function sceneKeyframeHash(resolved: ResolvedProject, s: ResolvedScene, codeHash: string, scale = KEYFRAME_SCALE) {
  const words = resolved.words.filter((w) => w.end * resolved.fps >= s.startFrame && w.start * resolved.fps <= s.endFrame);
  return createHash("sha256")
    .update(JSON.stringify({ s, words, sceneCodeHash: codeHash, presenter: resolved.presenter, captions: resolved.captions, brand: resolved.brandProfile, scale }))
    .digest("hex")
    .slice(0, 16);
}
