import React, { createContext, useContext } from "react";
import { useCurrentFrame } from "remotion";
import type { ResolvedProject, ResolvedScene } from "./timeline";
import type { Theme } from "../themes/tokens";
import { EASE, progress } from "../animation/motion";

export type SceneCtx = {
  scene: ResolvedScene;
  project: ResolvedProject;
  theme: Theme;
};

const Ctx = createContext<SceneCtx | null>(null);

export const SceneProvider: React.FC<SceneCtx & { children: React.ReactNode }> = ({ children, ...value }) => (
  <Ctx.Provider value={value}>{children}</Ctx.Provider>
);

/** Scene context when inside a storyboard scene, null elsewhere (galleries, stills of components). */
export function useOptionalSceneCtx(): SceneCtx | null {
  return useContext(Ctx);
}

export function useSceneCtx(): SceneCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useScene* must be used inside a storyboard scene");
  return v;
}

/**
 * Event helpers for scene components. Inside a scene `useCurrentFrame()` is scene-local
 * (Remotion <Sequence>), so `at(id)` returns the event's scene-local frame.
 *
 * const { at, p, after } = useEvents();
 * p("mic-on", 12)        // 0→1 over 12 frames starting at the "mic-on" event
 */
export function useEvents() {
  const { scene, project } = useSceneCtx();
  const frame = useCurrentFrame();
  const at = (id: string, fallback?: number): number => {
    const abs = scene.events[id];
    if (abs === undefined) {
      if (fallback !== undefined) return fallback;
      throw new Error(`Scene "${scene.id}" has no event "${id}" (define it in storyboard.json)`);
    }
    return abs - scene.startFrame;
  };
  const p = (id: string, duration: number, ease: (t: number) => number = EASE.out, delay = 0) => progress(frame, at(id) + delay, duration, ease);
  const after = (id: string) => frame >= at(id);
  /** scene-local frame of a word start (or end) */
  const word = (wordId: number, edge: "start" | "end" = "start") => {
    const w = project.words.find((x) => x.id === wordId);
    if (!w) throw new Error(`word ${wordId} not found`);
    return Math.round((edge === "start" ? w.start : w.end) * project.fps) - scene.startFrame;
  };
  return { frame, at, p, after, word, duration: scene.endFrame - scene.startFrame, fps: project.fps };
}

/**
 * Fields a scene component exposes to the workspace scene editor. Values live in storyboard `scenes[].props`, so an
 * edit changes the project data (and the final render), not just the preview.
 */
export type EditableField =
  | { type: "text"; label: string; default: string; multiline?: boolean }
  | { type: "color"; label: string; default: string }
  | { type: "number"; label: string; default: number; min?: number; max?: number; step?: number }
  | { type: "boolean"; label: string; default: boolean }
  | { type: "select"; label: string; default: string; options: string[] };

type FieldValue<F extends EditableField> = F extends { type: "number" } ? number : F extends { type: "boolean" } ? boolean : string;
export type EditableValues<F extends Record<string, EditableField>> = { [K in keyof F]: FieldValue<F[K]> };

export type SceneComponent = React.FC<{ props: Record<string, unknown> }> & {
  editable?: Record<string, EditableField>;
};

/** Read editable values from scene props with type-checked defaults (invalid values fall back to the default). */
export function readEditable<F extends Record<string, EditableField>>(fields: F, props: Record<string, unknown>): EditableValues<F> {
  const out: Record<string, unknown> = {};
  for (const [k, f] of Object.entries(fields)) {
    const v = props[k];
    const ok =
      f.type === "number" ? typeof v === "number" && Number.isFinite(v) : f.type === "boolean" ? typeof v === "boolean" : f.type === "select" ? typeof v === "string" && f.options.includes(v) : typeof v === "string";
    out[k] = ok ? v : f.default;
  }
  return out as EditableValues<F>;
}

/** Declare a scene with editable fields: `withEditable({ title: { type: "text", label: "Title", default: "Hi" } }, ({ v }) => …)`. */
export function withEditable<F extends Record<string, EditableField>>(
  fields: F,
  Comp: React.FC<{ props: Record<string, unknown>; v: EditableValues<F> }>,
): SceneComponent {
  const Wrapped: SceneComponent = ({ props }) => <Comp props={props} v={readEditable(fields, props)} />;
  Wrapped.editable = fields;
  Wrapped.displayName = Comp.displayName ?? Comp.name;
  return Wrapped;
}
