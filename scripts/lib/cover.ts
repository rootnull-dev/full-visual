/**
 * Cover image: `fv cover <id>` renders one real frame of the video (the `cover` composition: Production frozen at a
 * frame, captions replaced by a headline) to `projects/<id>/out/cover/<id>-cover.png`, plus a 3:4 centre crop that
 * shows what the Instagram profile grid will keep. The chosen options are saved in `projects/<id>/cover.json`, so
 * re-running reproduces the same cover and the agent or the user can edit the file by hand.
 */
import fs from "node:fs";
import path from "node:path";
import type { ResolvedProject } from "../../src/storyboard/timeline";
import { projectDir } from "./project";
import { readJson, run, writeJson } from "./util";

export type CoverSpec = { frame: number; title: string; highlight?: string; kicker?: string; titleY?: number; scrim?: number };
export type CoverFlags = { frame?: number; title?: string; highlight?: string; kicker?: string; titleY?: number; scrim?: number; noTitle?: boolean };

/** A frame late in the first scene: entrances have settled, the hook visual is on screen. */
export function defaultCoverFrame(p: Pick<ResolvedProject, "scenes" | "durationInFrames">): number {
  const s = p.scenes[0];
  if (!s) return 0;
  return Math.max(0, Math.min(p.durationInFrames - 1, Math.round(s.startFrame + (s.endFrame - s.startFrame) * 0.7)));
}

/** Saved spec (cover.json) ← defaults from the project, then flags on top. Pure: no file access. */
export function resolveCoverSpec(p: Pick<ResolvedProject, "scenes" | "durationInFrames" | "title">, saved: Partial<CoverSpec> | null, flags: CoverFlags): CoverSpec {
  const spec: CoverSpec = { frame: defaultCoverFrame(p), title: p.title, ...(saved ?? {}) };
  if (flags.frame !== undefined && Number.isFinite(flags.frame)) spec.frame = flags.frame;
  if (flags.title !== undefined) spec.title = flags.title.replace(/\\n/g, "\n");
  if (flags.noTitle) spec.title = "";
  if (flags.highlight !== undefined) spec.highlight = flags.highlight || undefined;
  if (flags.kicker !== undefined) spec.kicker = flags.kicker || undefined;
  if (flags.titleY !== undefined && Number.isFinite(flags.titleY)) spec.titleY = flags.titleY;
  if (flags.scrim !== undefined && Number.isFinite(flags.scrim)) spec.scrim = Math.max(0, Math.min(1, flags.scrim));
  spec.frame = Math.max(0, Math.min(p.durationInFrames - 1, Math.round(spec.frame)));
  if (spec.highlight && !spec.title.toLowerCase().includes(spec.highlight.toLowerCase())) throw new Error(`--highlight "${spec.highlight}" is not part of the title "${spec.title.replace(/\n/g, " ")}"`);
  return spec;
}

/** Render the cover (the project must be staged) and the grid-crop check. Returns the written files. */
export function renderCover(id: string, p: ResolvedProject, flags: CoverFlags): { cover: string; gridCheck: string; spec: CoverSpec } {
  const dir = projectDir(id);
  const specFile = path.join(dir, "cover.json");
  const saved = fs.existsSync(specFile) ? readJson<Partial<CoverSpec>>(specFile) : null;
  const spec = resolveCoverSpec(p, saved, flags);
  const outDir = path.join(dir, "out", "cover");
  fs.mkdirSync(outDir, { recursive: true });
  const cover = path.join(outDir, `${id}-cover.png`);
  const gridCheck = path.join(outDir, "grid-crop-check.png");
  const propsFile = path.join(outDir, ".cover-props.json");
  const { frame, ...look } = spec;
  writeJson(propsFile, { projectId: id, ...look });
  try {
    run("npx", ["remotion", "still", "src/index.ts", "cover", cover, `--props=${propsFile}`, `--frame=${frame}`, "--scale=1", "--image-format=png", "--log=error"], { quiet: true });
  } finally {
    fs.rmSync(propsFile, { force: true });
  }
  // Instagram's profile grid keeps the centre 3:4 of a 9:16 cover
  const cropH = Math.round((p.width * 4) / 3);
  run("ffmpeg", ["-v", "error", "-y", "-i", cover, "-vf", `crop=${p.width}:${cropH}:0:${Math.round((p.height - cropH) / 2)}`, gridCheck], { quiet: true });
  writeJson(specFile, spec);
  return { cover, gridCheck, spec };
}
