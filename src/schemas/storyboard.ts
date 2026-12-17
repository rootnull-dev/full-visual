import { z } from "zod";
import { AudioPrefsSchema } from "./audio";

/**
 * Time references. Every event can be pinned to an absolute time OR to a spoken word.
 *  - number                 absolute seconds from video start
 *  - "1.25s"                absolute seconds
 *  - "w12"                  start of word id 12
 *  - "w12.end"              end of word id 12
 *  - "w12+0.15" / "w12.end-0.1"  with offset in seconds
 *  - { word, edge, offset } object form of the above
 *  - { scene: "start"|"end", offset }  relative to the containing scene (events only)
 */
export const TimeRefSchema = z.union([
  z.number().nonnegative(),
  z.string().regex(/^(\d+(\.\d+)?s|w\d+(\.(start|end))?([+-]\d*\.?\d+)?)$/, "time ref must look like 1.5s, w12, w12.end, w12+0.2"),
  z.object({ word: z.number().int().nonnegative(), edge: z.enum(["start", "end"]).default("start"), offset: z.number().default(0) }),
  z.object({ scene: z.enum(["start", "end"]), offset: z.number().default(0) }),
]);
export type TimeRef = z.infer<typeof TimeRefSchema>;

export const TransitionSchema = z.object({
  type: z.enum(["cut", "crossfade", "blur", "push-up", "push-left", "whip-up", "zoom-through", "iris"]).default("crossfade"),
  /** frames of overlap with the previous scene */
  frames: z.number().int().min(0).max(60).default(10),
});
export type Transition = z.infer<typeof TransitionSchema>;

export const AnimEventSchema = z.object({
  id: z.string().min(1),
  at: TimeRefSchema,
  /** free-text description for humans/agents, e.g. "microphone lights up" */
  action: z.string().optional(),
  /** optional duration in seconds used by components that need it */
  duration: z.number().positive().optional(),
});

export const CameraKeySchema = z.object({
  at: TimeRefSchema,
  /** 1 = framing of the scene's design space; >1 zoom in */
  zoom: z.number().positive().default(1),
  /** focus point in scene design px (1080x1920 space) */
  x: z.number().optional(),
  y: z.number().optional(),
  rotate: z.number().default(0),
  ease: z.enum(["inOut", "out", "in", "linear"]).default("inOut"),
});
export type CameraKey = z.infer<typeof CameraKeySchema>;

export const PresenterKeySchema = z.object({
  at: TimeRefSchema,
  pose: z.enum(["idle", "wave", "point-up", "point-side", "open-palm", "shrug", "think", "hold-card", "hidden"]).default("idle"),
  side: z.enum(["left", "right"]).optional(),
  expression: z.enum(["neutral", "smile", "surprised", "skeptical", "excited"]).optional(),
  cardText: z.string().optional(),
});
export type PresenterKey = z.infer<typeof PresenterKeySchema>;

/**
 * Per-scene look adjustments applied around the scene component (editable in the workspace without touching code):
 * offset/scale/rotate in design px/deg and CSS-style colour filters.
 */
export const LookSchema = z.object({
  x: z.number().default(0),
  y: z.number().default(0),
  scale: z.number().positive().default(1),
  rotate: z.number().default(0),
  hue: z.number().default(0),
  saturate: z.number().min(0).max(3).default(1),
  brightness: z.number().min(0).max(3).default(1),
  contrast: z.number().min(0).max(3).default(1),
  opacity: z.number().min(0).max(1).default(1),
});
export type Look = z.infer<typeof LookSchema>;

/**
 * Overlay layered on top of a scene (inside its camera): text, status chip, image or box. Timing uses time refs
 * (word-pinned or scene-relative); defaults to the whole scene. Images are project assets (`assets/<file>`) or public paths.
 */
export const OverlaySchema = z.object({
  id: z.string().min(1),
  type: z.enum(["text", "chip", "image", "box"]),
  text: z.string().optional(),
  src: z.string().optional(),
  x: z.number(),
  y: z.number(),
  w: z.number().positive().optional(),
  h: z.number().positive().optional(),
  size: z.number().positive().default(48),
  color: z.string().default("#F4F5F7"),
  bg: z.string().optional(),
  weight: z.number().int().min(100).max(900).default(700),
  font: z.enum(["sans", "mono"]).default("sans"),
  align: z.enum(["left", "center", "right"]).default("left"),
  radius: z.number().min(0).default(14),
  from: TimeRefSchema.optional(),
  to: TimeRefSchema.optional(),
  enter: z.enum(["none", "fade", "slide-up", "pop", "type"]).default("fade"),
  enterFrames: z.number().int().min(1).max(60).default(10),
  exit: z.enum(["none", "fade"]).default("fade"),
});
export type Overlay = z.infer<typeof OverlaySchema>;

/**
 * Renderer declaration (required per scene by `fv validate --strict`). Says which engine draws the scene and why, so the
 * choice is deliberate and checkable: `fv keyframes` records what actually rendered (review/renderers.json) and fails a
 * scene that declares "three" (or "mixed") but drew no Three.js geometry. No silent fallback to flat 2D.
 *  - three        Three.js via src/three (physical objects, hardware, mechanisms, spaces, particles, cutaways)
 *  - remotion-2d  React/SVG/CSS in the Remotion timeline (type, charts, UI, diagrams with no physical depth)
 *  - blender      pre-rendered Blender frames (BlenderShot) — selective: imported CAD/scans, cloth/fluids, path tracing
 *  - mixed        Three.js layer + 2D overlay (projected callouts, HUD, synced chart)
 *  - footage      licensed video / stills
 */
export const RenderEngineSchema = z.enum(["three", "remotion-2d", "blender", "mixed", "footage"]);
export type RenderEngine = z.infer<typeof RenderEngineSchema>;
export const RenderDeclSchema = z.object({
  engine: RenderEngineSchema,
  /** skill that governs the scene (fv-3d, fv-motion-design, …) */
  skill: z.string().min(1),
  /** the visual idea in one line: what the viewer understands from the picture */
  concept: z.string().min(1),
  /** assets used (library ids, procedural generators, files) */
  assets: z.array(z.string()).default([]),
  /** animation technique (e.g. "exploded stack + push-orbit camera + projected callouts") */
  technique: z.string().min(1),
  /** why this renderer (and not the alternatives) */
  reason: z.string().min(1),
  /** reusable components used (Scene3D, Particles, Callouts3D, BlenderShot …) */
  components: z.array(z.string()).default([]),
});
export type RenderDecl = z.infer<typeof RenderDeclSchema>;

export const SceneSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** Scene start. Defaults to previous scene end (first scene: 0). */
  from: TimeRefSchema.optional(),
  /** Component name in the scene registry. */
  component: z.string().min(1),
  props: z.record(z.string(), z.unknown()).default({}),
  transition: TransitionSchema.optional(),
  events: z.array(AnimEventSchema).default([]),
  camera: z.array(CameraKeySchema).default([]),
  captions: z
    .object({ hidden: z.boolean().default(false), baselineY: z.number().optional(), tone: z.enum(["dark", "light"]).optional() })
    .optional(),
  /** Creative-direction metadata (required for narrated productions by `fv validate --strict`). */
  intent: z.string().optional(),
  sees: z.string().optional(),
  changes: z.string().optional(),
  why: z.string().optional(),
  render: RenderDeclSchema.optional(),
  look: LookSchema.optional(),
  overlays: z.array(OverlaySchema).default([]),
  /** Layout regions in design px that captions must not overlap (QA + caption avoidance). */
  protect: z.array(z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number(), label: z.string().optional() })).default([]),
});
export type Scene = z.infer<typeof SceneSchema>;

export const SfxEventSchema = z.object({
  at: TimeRefSchema,
  sound: z.string().min(1),
  gainDb: z.number().min(-60).max(6).default(-6),
  /** optional end time (time ref). Required for loops; trims one-shots. */
  until: TimeRefSchema.optional(),
  /** seconds */
  fadeIn: z.number().min(0).default(0),
  fadeOut: z.number().min(0).default(0),
  loop: z.boolean().default(false),
  note: z.string().optional(),
  /** written by `fv audio plan` (re-planning replaces auto cues and keeps hand-placed ones) */
  auto: z.boolean().optional(),
  /** what the sound is for: transition | event | ambience | build | … (planner provenance) */
  role: z.string().optional(),
});
export type SfxEvent = z.infer<typeof SfxEventSchema>;

export const FormatSchema = z.object({
  width: z.number().int().positive().default(1080),
  height: z.number().int().positive().default(1920),
  fps: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(60)]).default(30),
});

export const ProjectSchema = z.object({
  version: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  mode: z.enum(["narrated", "silent-fixture"]),
  format: FormatSchema.default({ width: 1080, height: 1920, fps: 30 }),
  style: z.string().default("reference-cinematic-technical"),
  brand: z.string().default("default"),
  meta: z
    .object({
      topic: z.string().optional(),
      audience: z.string().optional(),
      targetSeconds: z.number().optional(),
      language: z.string().default("en"),
    })
    .default({ language: "en" }),
  /** Silent fixtures only; narrated projects derive duration from audio. */
  durationSec: z.number().positive().optional(),
  /** seconds held after the last word */
  tailSec: z.number().min(0).max(5).default(0.8),
  narration: z
    .object({
      audio: z.string().default("narration.wav"),
      words: z.string().default("words.json"),
      gainDb: z.number().default(0),
    })
    .optional(),
  captions: z
    .object({
      enabled: z.boolean().default(true),
      preset: z.string().default("reference"),
      /** word ids that receive the selection box */
      keywords: z.array(z.number().int().nonnegative()).default([]),
      /** semantic colour coding: keyword word id → hex used for its box/marker/underline (one colour per concept) */
      keywordColors: z.record(z.string().regex(/^\d+$/), z.string().regex(/^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/)).optional(),
      /** word ids that must START a new phrase (manual overrides) */
      breaksBefore: z.array(z.number().int().nonnegative()).default([]),
      /** phrase spacing overrides on top of the preset's segmentation (workspace caption editor) */
      segment: z
        .object({ maxWords: z.number().int().min(1).max(12), maxChars: z.number().int().min(8).max(80), pauseSec: z.number().min(0).max(2) })
        .partial()
        .optional(),
    })
    .default({ enabled: true, preset: "reference", keywords: [], breaksBefore: [] }),
  presenter: z
    .object({
      enabled: z.boolean().default(true),
      character: z.string().default("nova"),
      side: z.enum(["left", "right"]).default("right"),
      keys: z.array(PresenterKeySchema).default([]),
    })
    .optional(),
  scenes: z.array(SceneSchema).min(1),
  sfx: z.array(SfxEventSchema).default([]),
  music: z.object({ src: z.string(), gainDb: z.number().default(-24), duckDb: z.number().default(-10) }).optional(),
  /** project audio preferences (override the brand's `audio`) */
  audio: AudioPrefsSchema.optional(),
  render: z
    .object({ crf: z.number().int().min(10).max(35).default(17), audioBitrate: z.string().default("256k") })
    .default({ crf: 17, audioBitrate: "256k" }),
  quality: z
    .object({
      loudnessLufs: z.number().default(-14),
      truePeakDb: z.number().default(-1),
      minCaptionContrast: z.number().default(4.5),
    })
    .default({ loudnessLufs: -14, truePeakDb: -1, minCaptionContrast: 4.5 }),
});
export type Project = z.infer<typeof ProjectSchema>;
export type ProjectInput = z.input<typeof ProjectSchema>;
