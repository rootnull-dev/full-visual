import type { Word } from "../schemas/words";
import { DEFAULT_BRAND, type Brand } from "../schemas/brand";
import type { Character } from "../schemas/character";
import type { CameraKey, Look, Overlay, PresenterKey, Project, Scene, TimeRef, Transition } from "../schemas/storyboard";

/** frame = round(seconds * fps). Used everywhere so timings are consistent. */
export const toFrame = (seconds: number, fps: number) => Math.round(seconds * fps);

export type ResolvedScene = {
  id: string;
  index: number;
  component: string;
  props: Record<string, unknown>;
  /** absolute, inclusive */
  startFrame: number;
  /** absolute, exclusive (start of next scene / end of video) */
  endFrame: number;
  transition: Transition;
  /** absolute frames keyed by event id */
  events: Record<string, number>;
  camera: Array<Omit<CameraKey, "at"> & { frame: number }>;
  captions: { hidden: boolean; baselineY?: number; tone?: "dark" | "light" };
  protect: Scene["protect"];
  intent?: string;
  /** declared renderer (storyboard `render`); checked against the actual renderer by fv keyframes */
  render?: Scene["render"];
  look: Look | null;
  /** overlays with absolute frames */
  overlays: Array<Omit<Overlay, "from" | "to"> & { startFrame: number; endFrame: number }>;
};

export type ResolvedProject = {
  id: string;
  title: string;
  mode: Project["mode"];
  style: string;
  brand: string;
  quality: Project["quality"];
  /** resolved brand profile (brands/<brand>.json), embedded so the bundle needs no file access */
  brandProfile: Brand;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
  words: Word[];
  captions: Project["captions"];
  presenter:
    | (Omit<NonNullable<Project["presenter"]>, "keys"> & {
        keys: Array<Omit<PresenterKey, "at"> & { frame: number }>;
        /** sprite character manifest (public/characters/<id>/character.json); null = built-in vector "nova" */
        sprite: (Character & { dir: string }) | null;
      })
    | null;
  scenes: ResolvedScene[];
  sfx: Array<{ frame: number; sound: string; gainDb: number; src: string; endFrame: number | null; fadeInFrames: number; fadeOutFrames: number; loop: boolean }>;
  narration: { src: string; gainDb: number } | null;
  music: { src: string; gainDb: number; duckDb: number } | null;
  /** public/ relative folder holding this project's staged media */
  publicDir: string;
};

/**
 * The presenter a project actually uses: the brand's presenter settings win over the storyboard
 * (brand `character` replaces the storyboard's; `enabled:false` hides it; `enabled:true` adds a default presenter).
 */
export function effectivePresenter(presenter: Project["presenter"], brand?: Pick<Brand, "presenter"> | null): Project["presenter"] {
  const bp = brand?.presenter;
  if (!bp) return presenter;
  if (bp.enabled === false) return presenter ? { ...presenter, enabled: false } : presenter;
  if (!presenter) return bp.enabled ? { enabled: true, character: bp.character ?? "nova", side: "right", keys: [] } : presenter;
  return { ...presenter, enabled: bp.enabled ?? presenter.enabled, character: bp.character ?? presenter.character };
}

export class TimelineError extends Error {
  constructor(public issues: string[]) {
    super(`Timeline invalid:\n - ${issues.join("\n - ")}`);
  }
}

const STRING_REF = /^(?:(\d+(?:\.\d+)?)s|w(\d+)(?:\.(start|end))?([+-]\d*\.?\d+)?)$/;

/** Resolve a TimeRef to seconds. `scene` is required for scene-relative refs. */
export function resolveSeconds(
  ref: TimeRef,
  ctx: { words: Map<number, Word>; scene?: { start: number; end: number } },
): number {
  if (typeof ref === "number") return ref;
  if (typeof ref === "string") {
    const m = STRING_REF.exec(ref);
    if (!m) throw new Error(`Bad time ref "${ref}"`);
    if (m[1] !== undefined) return parseFloat(m[1]);
    const id = parseInt(m[2], 10);
    const w = ctx.words.get(id);
    if (!w) throw new Error(`Time ref "${ref}" points to unknown word id ${id}`);
    const base = m[3] === "end" ? w.end : w.start;
    return base + (m[4] ? parseFloat(m[4]) : 0);
  }
  if ("word" in ref) {
    const w = ctx.words.get(ref.word);
    if (!w) throw new Error(`Time ref points to unknown word id ${ref.word}`);
    return (ref.edge === "end" ? w.end : w.start) + (ref.offset ?? 0);
  }
  if ("scene" in ref) {
    if (!ctx.scene) throw new Error(`Scene-relative ref used outside a scene`);
    return (ref.scene === "start" ? ctx.scene.start : ctx.scene.end) + (ref.offset ?? 0);
  }
  throw new Error(`Unsupported time ref ${JSON.stringify(ref)}`);
}

export type ResolveOptions = {
  /** measured narration duration in seconds (narrated mode) */
  audioDuration?: number;
  publicDir?: string;
  /** map from sfx id to public path */
  sfxLibrary?: Record<string, string>;
  brand?: Brand;
  /** sprite character manifest for presenter.character (required unless the character is "nova") */
  character?: Character;
};

/** Resolve a validated Project + words into frame-accurate timeline. Throws TimelineError. */
export function resolveProject(project: Project, words: Word[], opts: ResolveOptions = {}): ResolvedProject {
  const issues: string[] = [];
  const fps = project.format.fps;
  const wordMap = new Map(words.map((w) => [w.id, w]));
  const publicDir = opts.publicDir ?? `_projects/${project.id}`;

  if (project.mode === "narrated") {
    if (!project.narration) issues.push("narrated project requires `narration`");
    if (words.length === 0) issues.push("narrated project requires aligned words (words.json)");
    if (opts.audioDuration === undefined) issues.push("narrated project requires measured audio duration");
    if (words.some((w) => w.source === "fixture")) issues.push("narrated project cannot use fixture word timings");
  }

  const lastWordEnd = words.length ? words[words.length - 1].end : 0;
  const durationSec =
    project.mode === "narrated"
      ? Math.max(opts.audioDuration ?? 0, lastWordEnd) + project.tailSec
      : project.durationSec ?? Math.max(lastWordEnd + project.tailSec, 1);
  const durationInFrames = Math.max(1, toFrame(durationSec, fps));

  // scene starts
  const starts: number[] = [];
  project.scenes.forEach((s, i) => {
    try {
      const sec = s.from === undefined ? (i === 0 ? 0 : NaN) : resolveSeconds(s.from, { words: wordMap });
      if (Number.isNaN(sec)) issues.push(`scene "${s.id}" needs \`from\` (only the first scene may omit it)`);
      starts.push(Math.max(0, toFrame(sec, fps)));
    } catch (e) {
      issues.push(`scene "${s.id}": ${(e as Error).message}`);
      starts.push(0);
    }
  });
  if (starts[0] !== 0) issues.push(`first scene must start at frame 0 (starts at ${starts[0]})`);

  const ids = new Set<string>();
  const scenes: ResolvedScene[] = project.scenes.map((s, i) => {
    if (ids.has(s.id)) issues.push(`duplicate scene id "${s.id}"`);
    ids.add(s.id);
    const startFrame = starts[i];
    const endFrame = i + 1 < starts.length ? starts[i + 1] : durationInFrames;
    if (endFrame <= startFrame) issues.push(`scene "${s.id}" has no duration (start ${startFrame}, end ${endFrame}) — scenes must be in time order`);
    else if (endFrame - startFrame < Math.round(fps * 0.4)) issues.push(`scene "${s.id}" is shorter than 0.4s`);
    const transition: Transition = s.transition ?? (i === 0 ? { type: "cut", frames: 0 } : { type: "crossfade", frames: 8 });
    const sceneCtx = { words: wordMap, scene: { start: startFrame / fps, end: endFrame / fps } };
    const events: Record<string, number> = {};
    for (const ev of s.events) {
      try {
        const f = toFrame(resolveSeconds(ev.at, sceneCtx), fps);
        if (events[ev.id] !== undefined) issues.push(`scene "${s.id}" duplicate event id "${ev.id}"`);
        const nextTransition = project.scenes[i + 1]?.transition?.frames ?? 8;
        if (f < startFrame || f >= endFrame + nextTransition) {
          issues.push(`scene "${s.id}" event "${ev.id}" at frame ${f} is outside scene [${startFrame}, ${endFrame})`);
        }
        events[ev.id] = f;
      } catch (e) {
        issues.push(`scene "${s.id}" event "${ev.id}": ${(e as Error).message}`);
      }
    }
    const camera = s.camera.map((c) => {
      let frame = startFrame;
      try {
        frame = toFrame(resolveSeconds(c.at, sceneCtx), fps);
      } catch (e) {
        issues.push(`scene "${s.id}" camera key: ${(e as Error).message}`);
      }
      const { at: _at, ...rest } = c;
      return { ...rest, frame };
    });
    camera.sort((a, b) => a.frame - b.frame);
    const overlayIds = new Set<string>();
    const overlays = s.overlays.map((o) => {
      if (overlayIds.has(o.id)) issues.push(`scene "${s.id}" duplicate overlay id "${o.id}"`);
      overlayIds.add(o.id);
      let a = startFrame;
      let b = endFrame;
      try {
        if (o.from !== undefined) a = toFrame(resolveSeconds(o.from, sceneCtx), fps);
        if (o.to !== undefined) b = toFrame(resolveSeconds(o.to, sceneCtx), fps);
      } catch (e) {
        issues.push(`scene "${s.id}" overlay "${o.id}": ${(e as Error).message}`);
      }
      if (b <= a) issues.push(`scene "${s.id}" overlay "${o.id}" ends before it starts`);
      if ((o.type === "text" || o.type === "chip") && !o.text) issues.push(`scene "${s.id}" overlay "${o.id}" needs text`);
      if (o.type === "image" && !o.src) issues.push(`scene "${s.id}" overlay "${o.id}" needs src`);
      const { from: _f, to: _t, ...rest } = o;
      return { ...rest, startFrame: a, endFrame: b };
    });
    return {
      id: s.id,
      index: i,
      component: s.component,
      props: s.props,
      startFrame,
      endFrame,
      transition,
      events,
      camera,
      captions: { hidden: s.captions?.hidden ?? false, baselineY: s.captions?.baselineY, tone: s.captions?.tone },
      protect: s.protect,
      intent: s.intent,
      ...(s.render ? { render: s.render } : {}),
      look: s.look ?? null,
      overlays,
    };
  });

  for (const k of project.captions.keywords) if (!wordMap.has(k)) issues.push(`caption keyword id ${k} does not exist`);
  for (const k of project.captions.breaksBefore) if (!wordMap.has(k)) issues.push(`caption break id ${k} does not exist`);

  const sfx = project.sfx.map((e) => {
    let frame = 0;
    try {
      frame = toFrame(resolveSeconds(e.at, { words: wordMap }), fps);
    } catch (err) {
      issues.push(`sfx "${e.sound}": ${(err as Error).message}`);
    }
    if (frame < 0 || frame >= durationInFrames) issues.push(`sfx "${e.sound}" at frame ${frame} is outside the video`);
    const src = opts.sfxLibrary ? opts.sfxLibrary[e.sound] : `sfx/${e.sound}.wav`;
    if (!src) issues.push(`sfx "${e.sound}" not found in library`);
    let endFrame: number | null = null;
    if (e.until !== undefined) {
      try {
        endFrame = Math.min(durationInFrames, toFrame(resolveSeconds(e.until, { words: wordMap }), fps));
        if (endFrame <= frame) issues.push(`sfx "${e.sound}": until must be after at`);
      } catch (err) {
        issues.push(`sfx "${e.sound}" until: ${(err as Error).message}`);
      }
    }
    if (e.loop && endFrame === null) issues.push(`sfx "${e.sound}": loop requires "until"`);
    return { frame, sound: e.sound, gainDb: e.gainDb, src: src ?? "", endFrame, fadeInFrames: Math.round(e.fadeIn * fps), fadeOutFrames: Math.round(e.fadeOut * fps), loop: e.loop };
  });

  let presenter: ResolvedProject["presenter"] = null;
  const pr = effectivePresenter(project.presenter, opts.brand);
  if (pr?.enabled) {
    const keys = pr.keys.map((k) => {
      let frame = 0;
      try {
        frame = toFrame(resolveSeconds(k.at, { words: wordMap }), fps);
      } catch (err) {
        issues.push(`presenter key: ${(err as Error).message}`);
      }
      const { at: _at, ...rest } = k;
      return { ...rest, frame };
    });
    keys.sort((a, b) => a.frame - b.frame);
    let sprite: (Character & { dir: string }) | null = null;
    if (pr.character !== "nova") {
      if (!opts.character) issues.push(`presenter character "${pr.character}" has no sprite manifest`);
      else {
        sprite = { ...opts.character, dir: `characters/${pr.character}` };
        if (!sprite.poses.idle) issues.push(`presenter character "${pr.character}" needs an "idle" pose (used as the fallback)`);
        for (const k of keys)
          if (k.pose !== "hidden" && !sprite.poses[k.pose]) issues.push(`presenter character "${pr.character}" has no pose "${k.pose}"`);
      }
    }
    presenter = { ...pr, keys, sprite };
  }

  if (issues.length) throw new TimelineError(issues);

  return {
    id: project.id,
    title: project.title,
    mode: project.mode,
    style: project.style,
    brand: project.brand,
    brandProfile: opts.brand ?? DEFAULT_BRAND,
    quality: project.quality,
    width: project.format.width,
    height: project.format.height,
    fps,
    durationInFrames,
    words,
    captions: project.captions,
    presenter,
    scenes,
    sfx,
    narration: project.narration ? { src: `${publicDir}/${project.narration.audio}`, gainDb: project.narration.gainDb } : null,
    music: project.music ? { src: project.music.src, gainDb: project.music.gainDb, duckDb: project.music.duckDb } : null,
    publicDir,
  };
}

/** Is the given absolute frame inside a speech interval (with padding)? Used for music ducking. */
export function speechActivity(words: Word[], frame: number, fps: number, padSec = 0.15): boolean {
  const t = frame / fps;
  // binary search
  let lo = 0;
  let hi = words.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const w = words[mid];
    if (t < w.start - padSec) hi = mid - 1;
    else if (t > w.end + padSec) lo = mid + 1;
    else return true;
  }
  return false;
}
