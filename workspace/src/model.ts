/**
 * Client-side project model: the same zod schema and resolver the CLI/renderer use, so the in-browser preview is
 * exactly what `fv render` will produce from the saved storyboard.
 */
import { ProjectSchema, type Project } from "../../src/schemas/storyboard";
import { resolveProject, TimelineError, type ResolvedProject } from "../../src/storyboard/timeline";
import type { Word } from "../../src/schemas/words";
import type { Brand } from "../../src/schemas/brand";
import type { Character } from "../../src/schemas/character";
import type { Job, Status } from "./api";

export type ApprovalState = { state: "approved" | "stale" | "none"; at?: string };
export type StageInfo = { stage: string; done: boolean; approval?: ApprovalState; note?: string };
export type KeyframeIndex = Record<string, { hash: string; frames: number[]; files: string[]; at: string }>;
export type ChangeRequest = { id: string; scene?: string; text: string; createdAt: string; status: "open" | "done"; resolvedAt?: string; note?: string };

/** Raw (unparsed) storyboard JSON as stored on disk. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RawStoryboard = Record<string, any> & { scenes: Array<Record<string, any> & { id: string }> };

export type Detail = {
  id: string;
  storyboard: RawStoryboard;
  words: Word[];
  wordsStats: unknown;
  wordsEdited: boolean;
  audioDuration: number | null;
  audioUrl: string | null;
  staged: boolean;
  /** BlenderShot scene id → staged clip (null = not rendered yet) */
  blenderClips?: Record<string, unknown>;
  brand: Brand | null;
  character: Character | null;
  files: Record<string, string>;
  approvals: Record<"script" | "voice" | "storyboard" | "preview", ApprovalState>;
  sceneApprovals: Record<string, { at: string; hash: string }>;
  requests: ChangeRequest[];
  status: Status | null;
  pipeline: { stages: StageInfo[]; current: string };
  keyframes: KeyframeIndex;
  keyframesStale: string[];
  /** renderer proof per scene (review/renderers.json): declared engine vs what actually rendered */
  renderers?: Record<string, RendererReport>;
  renders: Array<{ file: string; url: string; size: number; mtime: string }>;
  qa: { summary?: { fails: number; warns: number }; checks?: Array<{ name: string; status: string; detail: string }>; video?: string; checkedAt?: string } | null;
  validation: { ok: boolean; errors: string[]; warnings: string[] };
  assets: string[];
};

export type RendererReport = {
  declared: string | null;
  actual: "three" | "dom";
  ok: boolean;
  issue?: string;
  layers: Array<{ id: string; camera: string; drawnTriangles: number; drawCalls: number; meshes: number; sceneTriangles: number; points: number; post: string[]; frame: number }>;
  gpu?: string;
  at: string;
};

export type Meta = {
  styles: string[];
  captionPresets: Record<string, { segment: { maxWords: number; maxChars: number; pauseSec: number }; maxCharsPerLine: number }>;
  brands: string[];
  characters: string[];
  tts: Array<{ id: string; paid: boolean; available: { ok: boolean; reason?: string } }>;
  sfx: Record<string, { category: string; durationSec: number }>;
  transitions: string[];
  poses: string[];
  expressions: string[];
  approvalKinds: string[];
  music: string[];
  build: { ok: boolean; errors: string[]; at: string; ms: number };
};

export type ProjectSummary = {
  id: string;
  title: string;
  brand: string;
  scenes: number;
  duration: number | null;
  current: string;
  stages: StageInfo[];
  hasFinal: boolean;
  updatedAt: string;
  thumb: string | null;
  status: Status | null;
};

export type { Job, Status, ResolvedProject, Project, Word };

/** Resolve a raw storyboard in the browser. Returns issues instead of throwing. */
export function resolveDraft(raw: RawStoryboard, d: Detail, words: Word[]): { resolved: ResolvedProject | null; parsed: Project | null; issues: string[] } {
  const parsed = ProjectSchema.safeParse(raw);
  if (!parsed.success) return { resolved: null, parsed: null, issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
  try {
    const resolved = resolveProject(parsed.data, words, {
      audioDuration: d.audioDuration ?? undefined,
      brand: d.brand ?? undefined,
      character: d.character ?? undefined,
    });
    // Blender-rendered scenes: attach the staged clip (frames + part tracks) chosen by `fv stage`
    for (const sc of resolved.scenes) if (sc.component === "BlenderShot" && d.blenderClips?.[sc.id] !== undefined) sc.props = { ...sc.props, _clip: d.blenderClips[sc.id] };
    return { resolved, parsed: parsed.data, issues: [] };
  } catch (e) {
    return { resolved: null, parsed: parsed.data, issues: e instanceof TimelineError ? e.issues : [(e as Error).message] };
  }
}

/**
 * A word-pinned time ref for a time in seconds: snaps to the nearest word start (or end) when within `snap` seconds,
 * otherwise pins to the preceding word start with an offset. Keeps animation tied to the narration.
 */
export function refForTime(t: number, words: Word[], snap = 0.12): string | number {
  if (!words.length) return Math.round(t * 100) / 100;
  let best: { ref: string; d: number } | null = null;
  for (const w of words) {
    for (const [edge, at] of [
      ["start", w.start],
      ["end", w.end],
    ] as const) {
      const d = Math.abs(at - t);
      if (!best || d < best.d) best = { ref: edge === "start" ? `w${w.id}` : `w${w.id}.end`, d };
    }
  }
  if (best && best.d <= snap) return best.ref;
  const prev = [...words].reverse().find((w) => w.start <= t) ?? words[0];
  const off = Math.round((t - prev.start) * 100) / 100;
  return off >= 0 ? `w${prev.id}+${off}` : `w${prev.id}${off}`;
}

export const refLabel = (ref: unknown, words: Word[]): string => {
  if (ref === undefined || ref === null) return "—";
  if (typeof ref === "number") return `${ref.toFixed(2)}s`;
  if (typeof ref === "string") {
    const m = /^w(\d+)(?:\.(start|end))?([+-]\d*\.?\d+)?$/.exec(ref);
    if (m) {
      const w = words.find((x) => x.id === Number(m[1]));
      return `${ref}${w ? ` “${w.word}”` : ""}`;
    }
    return ref;
  }
  if (typeof ref === "object" && ref && "scene" in ref) {
    const r = ref as { scene: string; offset?: number };
    return `scene ${r.scene}${r.offset ? ` ${r.offset > 0 ? "+" : ""}${r.offset}s` : ""}`;
  }
  if (typeof ref === "object" && ref && "word" in ref) return `w${(ref as { word: number }).word}`;
  return JSON.stringify(ref);
};

export const clone = <T>(v: T): T => structuredClone(v);

/** Words spoken inside a resolved scene. */
export const sceneWords = (r: ResolvedProject, sceneId: string) => {
  const s = r.scenes.find((x) => x.id === sceneId);
  if (!s) return [];
  return r.words.filter((w) => w.start * r.fps >= s.startFrame - 1 && w.start * r.fps < s.endFrame);
};
