import { Easing, interpolate, spring } from "remotion";

/** Shared, deterministic motion helpers. All functions are pure functions of frame numbers. */

export const EASE = {
  /** strong ease-out for entrances (observed reference feel) */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** soft in-out for camera moves */
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  /** quick ease-in for exits */
  in: Easing.bezier(0.5, 0, 0.75, 0),
  /** anticipation: slight pull back before moving forward */
  anticipate: Easing.bezier(0.36, -0.35, 0.3, 1),
  /** overshoot then settle */
  backOut: Easing.bezier(0.34, 1.45, 0.64, 1),
  linear: (t: number) => t,
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** 0→1 progress over [start, start+duration) frames with easing. */
export function progress(frame: number, start: number, duration: number, ease: (t: number) => number = EASE.out): number {
  if (duration <= 0) return frame >= start ? 1 : 0;
  return interpolate(frame, [start, start + duration], [0, 1], { ...clamp, easing: ease });
}

/** Map a 0..1 value to a range. */
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Enter-hold-exit envelope (0→1→0). */
export function envelope(frame: number, inStart: number, inDur: number, outStart: number, outDur: number): number {
  const a = progress(frame, inStart, inDur, EASE.out);
  const b = 1 - progress(frame, outStart, outDur, EASE.in);
  return Math.min(a, b);
}

/** Critically damped spring with no bounce, used for settle motions. */
export function settle(frame: number, fps: number, start: number, opts: { damping?: number; stiffness?: number; mass?: number } = {}) {
  return spring({ frame: frame - start, fps, config: { damping: opts.damping ?? 200, stiffness: opts.stiffness ?? 120, mass: opts.mass ?? 1 } });
}

/** Spring with a visible overshoot (follow-through). */
export function pop(frame: number, fps: number, start: number) {
  return spring({ frame: frame - start, fps, config: { damping: 14, stiffness: 180, mass: 0.7 } });
}

/** Stagger helper: start frame for item i. */
export const stagger = (start: number, i: number, step: number) => start + i * step;

/** Deterministic pseudo-random in [0,1) from integer seed (mulberry32). */
export function rand(seed: number): number {
  let t = (seed + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Smooth deterministic wobble for secondary motion (sum of sines; seek-safe). */
export function drift(frame: number, seed: number, amp = 1, speed = 1): number {
  const a = rand(seed) * Math.PI * 2;
  const b = rand(seed + 1) * Math.PI * 2;
  return amp * (0.6 * Math.sin(frame * 0.021 * speed + a) + 0.4 * Math.sin(frame * 0.047 * speed + b));
}

/** Typewriter: number of characters visible for text typed from `start` at `cps` chars/sec. */
export function typed(text: string, frame: number, start: number, fps: number, cps = 28): string {
  const n = Math.floor(Math.max(0, frame - start) * (cps / fps));
  return text.slice(0, Math.min(text.length, n));
}

/** Typewriter synced to an explicit end frame (e.g. a spoken word end). */
export function typedUntil(text: string, frame: number, start: number, end: number): string {
  const t = progress(frame, start, Math.max(1, end - start), EASE.linear);
  return text.slice(0, Math.round(text.length * t));
}

/** Count-up value with easing. */
export function countUp(frame: number, start: number, duration: number, from: number, to: number): number {
  return mix(from, to, progress(frame, start, duration, EASE.out));
}
