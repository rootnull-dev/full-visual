/**
 * Deterministic timing kit for Three.js scenes (pure functions of time; seek-safe).
 * Ported ideas (MIT, reimplemented): `seg`/`keys`/mulberry32 from cumalibilgic/cinematic-3d-video (lib/math.js),
 * smootherstep + monotone keys from echris6/motion-video-kit, named curves from iart-ai/motion-skills.
 */
import { Easing } from "remotion";

export type Ease = (t: number) => number;

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** One motion language: at most these curves (iart motion-art-direction: "at most two curves" + back for small pops). */
export const EASE3D = {
  /** entrances / arrivals: fast then slow */
  enter: Easing.bezier(0.16, 1, 0.3, 1),
  /** exits: slow then fast */
  exit: Easing.bezier(0.7, 0, 0.84, 0),
  /** camera and object moves between two states */
  move: Easing.bezier(0.65, 0, 0.35, 1),
  /** small pops only (labels, nodes) — never on quantities */
  pop: Easing.bezier(0.34, 1.56, 0.64, 1),
  /** C2-continuous; no one-frame "pop" at the ends (motion-video-kit) */
  smoother: (x: number) => {
    const t = clamp01(x);
    return t * t * t * (t * (t * 6 - 15) + 10);
  },
  inOutSine: (x: number) => -(Math.cos(Math.PI * clamp01(x)) - 1) / 2,
  linear: (x: number) => clamp01(x),
};

/** Clamped eased progress of a segment that starts at `start` and lasts `dur` (same units as t). */
export const seg = (t: number, start: number, dur: number, ease: Ease = EASE3D.move) => (dur <= 0 ? (t >= start ? 1 : 0) : ease(clamp01((t - start) / dur)));

/** Enter → hold → exit envelope. */
export const window01 = (t: number, a: number, b: number, fadeIn = 0.3, fadeOut = 0.3) => seg(t, a, fadeIn, EASE3D.enter) * (1 - seg(t, b - fadeOut, fadeOut, EASE3D.exit));

type Vec = number[];
/** Keyframed vector interpolation: keys = [[t, [x,y,z]], …] sorted by t; each span eased with `ease`. */
export function keys(ks: Array<[number, Vec]>, t: number, ease: Ease = EASE3D.move): Vec {
  if (!ks.length) return [];
  if (t <= ks[0][0]) return ks[0][1].slice();
  for (let i = 0; i < ks.length - 1; i++) {
    const [t0, a] = ks[i];
    const [t1, b] = ks[i + 1];
    if (t <= t1) {
      const u = ease((t - t0) / Math.max(1e-6, t1 - t0));
      return a.map((v, k) => lerp(v, b[k], u));
    }
  }
  return ks[ks.length - 1][1].slice();
}
export const key1 = (ks: Array<[number, number]>, t: number, ease?: Ease) => keys(ks.map(([a, v]) => [a, [v]]), t, ease)[0];

/** Seeded PRNG (mulberry32). Same seed → same sequence; never use Math.random in scenes. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Stateless hash → [0,1) for (i, k). */
export const hash01 = (i: number, k = 0) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

/** Smooth 1D value noise (seeded), for handheld camera sway etc. */
export function noise1(x: number, seed = 0) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash01(i, seed), hash01(i + 1, seed), u) * 2 - 1;
}
