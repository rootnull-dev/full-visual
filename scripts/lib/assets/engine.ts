/**
 * Renderer per scene — Three.js first for anything physical (policy since 2026-12-11; previous picker archived in
 * archive/2026-12-11-pre-threejs-overhaul/engine.ts).
 *
 *   three    — src/three kit (Scene3D): physical objects, hardware, mechanisms, environments, spatial relationships,
 *              exploded views, cutaways, particles/simulations, PBR + IBL + contact shadows, DOF/bloom. Live preview,
 *              frame-accurate, re-timing is free. The DEFAULT whenever the subject has physical form or space.
 *   remotion — React/SVG/DOM ("remotion-2d"): typography, charts, UI, diagrams of abstract ideas, captions, callouts.
 *   blender  — selective: what the Three.js kit can't do well — volumetrics, caustics, subsurface skin/wax, cloth /
 *              fluids / rigid-body sims, path-traced hero stills, or a licensed model that only exists as .blend.
 * Text, captions and callouts always stay in Remotion (crisp, editable, word-pinned), projected onto 3D anchors.
 */
export type Engine = "remotion" | "three" | "blender";
export type SceneNeeds = {
  dims: "2d" | "3d";
  /** what the scene is about; a physical subject goes to Three.js even when someone asked for "2d" */
  subject?: "physical" | "abstract" | "data" | "type" | "ui";
  realism?: "flat" | "stylised" | "photoreal";
  /** where the object comes from: procedural (code), library-gltf (GLB/GLTF), library / library-blend (.blend only) */
  model?: "none" | "procedural" | "library" | "library-gltf" | "library-blend";
  effects?: string[];
  /** narration events that change the 3D state (not counting text/callouts) */
  wordSyncedChanges?: number;
  durationSec?: number;
};

/** effects the Three.js kit implements (src/three): no reason to leave the live timeline for these */
export const THREE_EFFECTS = new Set(["exploded", "cutaway", "dof", "particles-3d", "glass", "hdri", "photoreal", "bloom", "contact-shadows", "orthographic", "callouts"]);
/** effects that genuinely need Blender */
export const BLENDER_EFFECTS = new Set(["volumetric", "caustics", "subsurface", "cloth", "fluid", "rigid-body", "path-traced"]);

export function pickEngine(n: SceneNeeds): { engine: Engine; reasons: string[] } {
  const reasons: string[] = [];
  if (n.dims === "2d" && n.subject !== "physical") return { engine: "remotion", reasons: ["2D, non-physical subject (type/data/UI/abstract): React/SVG is crisp, instant and editable"] };
  if (n.dims === "2d" && n.subject === "physical") reasons.push("physical subject: shown in real 3D (Three.js), not as a flat drawing");
  const fx = n.effects ?? [];
  const blenderFx = fx.filter((e) => BLENDER_EFFECTS.has(e));
  if (blenderFx.length) {
    reasons.push(`needs ${blenderFx.join(", ")} — not available in the Three.js kit`);
    return { engine: "blender", reasons };
  }
  if (n.model === "library" || n.model === "library-blend") {
    reasons.push("model only exists as .blend — render in Blender, or export GLB and use useGltf() in Three.js");
    return { engine: "blender", reasons };
  }
  const kit = fx.filter((e) => THREE_EFFECTS.has(e));
  if (kit.length) reasons.push(`kit covers: ${kit.join(", ")}`);
  if (n.realism === "photoreal") reasons.push("PBR + image lighting + contact shadows + post in Scene3D");
  if ((n.wordSyncedChanges ?? 0) > 0) reasons.push(`${n.wordSyncedChanges} word-synced change(s): re-timing a Three scene is free`);
  reasons.push("default renderer for physical subjects (live preview, frame-accurate, no offline render)");
  return { engine: "three", reasons };
}
