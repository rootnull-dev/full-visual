/**
 * Renderer proof: compare a scene's declared `render.engine` with what WebGL actually drew while its keyframes rendered
 * (Scene3D logs one `FV_RENDERER {json}` record per drawn frame). Used by scripts/workspace/keyframes.ts.
 */
import type { ResolvedScene } from "../../src/storyboard/timeline";
import type { RendererRecord } from "../../src/three/Scene3D";

export type RendererReport = {
  declared: string | null;
  actual: "three" | "dom";
  ok: boolean;
  issue?: string;
  layers: Array<Pick<RendererRecord, "id" | "camera" | "drawnTriangles" | "drawCalls" | "meshes" | "sceneTriangles" | "points" | "post"> & { frame: number }>;
  gpu?: string;
  at: string;
};

export function judgeRenderer(scene: ResolvedScene, all: Array<RendererRecord & { frame: number }>): RendererReport {
  // only layers that belong to this scene (id "<scene>" or "<scene>:<layer>"), not a neighbour visible in a transition
  const recs = all.filter((r) => r.id === scene.id || r.id.startsWith(`${scene.id}:`));
  const declared = scene.render?.engine ?? null;
  const drew = recs.some((r) => r.sceneTriangles > 0 || r.points > 0);
  const actual = drew ? "three" : "dom";
  let ok = true;
  let issue: string | undefined;
  if ((declared === "three" || declared === "mixed") && !drew) {
    ok = false;
    issue = `declared "${declared}" but no Three.js geometry rendered in any keyframe`;
  } else if (!declared) {
    issue = "no render declaration";
  } else if ((declared === "remotion-2d" || declared === "blender" || declared === "footage") && drew) {
    issue = `declared "${declared}" but a Three.js layer rendered — update the declaration`;
  }
  return {
    declared,
    actual,
    ok,
    issue,
    layers: recs.map(({ id, camera, drawnTriangles, drawCalls, meshes, sceneTriangles, points, post, frame }) => ({ id, camera, drawnTriangles, drawCalls, meshes, sceneTriangles, points, post, frame })),
    gpu: recs.find((r) => r.gpu)?.gpu,
    at: new Date().toISOString(),
  };
}

