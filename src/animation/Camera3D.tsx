import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { EASE } from "./motion";

/**
 * 3D camera over a flat design plane (1080×1920) using CSS 3D (no WebGL, renders in any headless Chrome).
 * The camera looks at focus (x, y) on the plane; `tilt` leans the plane away (0 = top-down/flat, 55 ≈ oblique),
 * `orbit` spins around the plane normal (an orbit once tilted), `zoom` is a dolly (log-interpolated).
 * Children placed with <Lift z> / <Block3D> rise out of the plane, so tilting reveals real depth.
 *
 * Observed moves this reproduces (references/library/DESIGN-RULES.md §4): dolly-in, pull-back, tilt-to-oblique,
 * dive, rise, orbit, truck, zoom-through.
 */
export type Cam3 = { x: number; y: number; zoom: number; tilt: number; orbit: number; roll: number };
export type Cam3Key = Partial<Cam3> & { frame: number; ease?: "inOut" | "out" | "in" | "linear" };

export const CAM3_BASE: Cam3 = { x: 540, y: 960, zoom: 1, tilt: 0, orbit: 0, roll: 0 };

export function cam3At(keys: Cam3Key[], frame: number, base: Cam3 = CAM3_BASE): Cam3 {
  if (!keys.length) return base;
  // fill each key from the previous one so partial keys only change what they name
  const full: Array<Cam3 & { frame: number; ease: NonNullable<Cam3Key["ease"]> }> = [];
  let prev = base;
  for (const k of [...keys].sort((a, b) => a.frame - b.frame)) {
    const c = { ...prev, ...Object.fromEntries(Object.entries(k).filter(([, v]) => v !== undefined)) } as Cam3 & { frame: number };
    full.push({ ...c, frame: k.frame, ease: k.ease ?? "inOut" });
    prev = c;
  }
  if (frame <= full[0].frame) return full[0];
  const last = full[full.length - 1];
  if (frame >= last.frame) return last;
  const i = full.findIndex((k, j) => frame >= k.frame && frame < full[j + 1].frame);
  const a = full[i];
  const b = full[i + 1];
  const t = interpolate(frame, [a.frame, b.frame], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: EASE[b.ease] });
  const lerp = (p: number, q: number) => p + (q - p) * t;
  return {
    x: lerp(a.x, b.x),
    y: lerp(a.y, b.y),
    zoom: Math.exp(lerp(Math.log(a.zoom), Math.log(b.zoom))),
    tilt: lerp(a.tilt, b.tilt),
    orbit: lerp(a.orbit, b.orbit),
    roll: lerp(a.roll, b.roll),
  };
}

export type Cam3Preset = "dolly-in" | "pull-back" | "tilt-to-oblique" | "tilt-to-flat" | "dive" | "rise" | "orbit" | "truck" | "zoom-through";

/**
 * Keyframes for an observed move. `from` = start frame (scene-local), `dur` frames, `focus` = target point,
 * `start` = camera state before the move (chain presets by passing the previous end state).
 */
export function cam3Preset(name: Cam3Preset, from: number, dur: number, opts: { focus?: { x: number; y: number }; start?: Partial<Cam3>; amount?: number } = {}): Cam3Key[] {
  const s: Cam3 = { ...CAM3_BASE, ...opts.start };
  const f = opts.focus ?? { x: s.x, y: s.y };
  const amt = opts.amount;
  const k0: Cam3Key = { frame: from, ...s };
  switch (name) {
    case "dolly-in":
      return [k0, { frame: from + dur, x: f.x, y: f.y, zoom: s.zoom * (amt ?? 1.8), ease: "inOut" }];
    case "pull-back":
      return [k0, { frame: from + dur, x: f.x, y: f.y, zoom: s.zoom / (amt ?? 1.8), ease: "inOut" }];
    case "tilt-to-oblique":
      return [k0, { frame: from + dur, tilt: amt ?? 52, ease: "inOut" }];
    case "tilt-to-flat":
      return [k0, { frame: from + dur, tilt: 0, ease: "inOut" }];
    case "dive":
      return [k0, { frame: from + dur, x: f.x, y: f.y, zoom: s.zoom * (amt ?? 3.2), tilt: Math.max(s.tilt, 40), ease: "out" }];
    case "rise":
      return [k0, { frame: from + dur, x: f.x, y: f.y, zoom: s.zoom / (amt ?? 3.2), ease: "inOut" }];
    case "orbit":
      return [k0, { frame: from + dur, orbit: s.orbit + (amt ?? 24), ease: "linear" }];
    case "truck":
      return [k0, { frame: from + dur, x: s.x + (amt ?? 320), ease: "inOut" }];
    case "zoom-through":
      return [k0, { frame: from + dur, x: f.x, y: f.y, zoom: s.zoom * (amt ?? 9), ease: "in" }];
  }
}

/** The camera rig. Children are laid out on the 1080×1920 design plane. */
export const World3D: React.FC<{ keys: Cam3Key[]; children: React.ReactNode; perspective?: number; background?: string; designW?: number; designH?: number }> = ({
  keys,
  children,
  perspective = 1700,
  background,
  designW = 1080,
  designH = 1920,
}) => {
  const frame = useCurrentFrame();
  const c = cam3At(keys, frame);
  return (
    <AbsoluteFill style={{ perspective, perspectiveOrigin: "50% 50%", background, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: designW,
          height: designH,
          transformStyle: "preserve-3d",
          transformOrigin: `${designW / 2}px ${designH / 2}px`,
          transform: `scale(${c.zoom}) rotateX(${c.tilt}deg) rotateZ(${c.orbit + c.roll}deg) translate(${designW / 2 - c.x}px, ${designH / 2 - c.y}px)`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

/** Raise children `z` px off the plane (exploded layers, floating labels). */
export const Lift: React.FC<{ z: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ z, children, style }) => (
  <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transform: `translateZ(${z}px)`, ...style }}>{children}</div>
);

const shade = (hex: string, k: number) => {
  const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i);
  if (!m) return hex;
  const ch = (i: number) => Math.max(0, Math.min(255, Math.round(parseInt(m[i], 16) * k)));
  return `rgb(${ch(1)},${ch(2)},${ch(3)})`;
};

/**
 * Extruded box standing on the plane at (x, y) with footprint w×d and height h (px). `top` renders on the lid
 * (e.g. a chip marking, window grid). Faces are shaded for a key light from the upper left.
 */
export const Block3D: React.FC<{ x: number; y: number; w: number; d: number; h: number; color: string; top?: React.ReactNode; glow?: string; z?: number; edge?: string }> = ({ x, y, w, d, h, color, top, glow, z = 0, edge = "rgba(255,255,255,0.18)" }) => {
  const face = (style: React.CSSProperties, fill: string) => <div style={{ position: "absolute", background: fill, outline: `1px solid ${edge}`, backfaceVisibility: "visible", ...style }} />;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: d, transformStyle: "preserve-3d", transform: `translateZ(${z}px)` }}>
      {glow ? <div style={{ position: "absolute", inset: -w * 0.25, background: `radial-gradient(closest-side, ${glow}, transparent)`, opacity: 0.8 }} /> : null}
      {face({ left: 0, top: 0, width: w, height: h, transformOrigin: "top", transform: "rotateX(90deg)" }, shade(color, 0.55))}
      {face({ left: 0, top: d, width: w, height: h, transformOrigin: "top", transform: "rotateX(90deg)" }, shade(color, 0.72))}
      {face({ left: 0, top: 0, width: h, height: d, transformOrigin: "left", transform: "rotateY(-90deg)" }, shade(color, 0.62))}
      {face({ left: w, top: 0, width: h, height: d, transformOrigin: "left", transform: "rotateY(-90deg)" }, shade(color, 0.85))}
      <div style={{ position: "absolute", inset: 0, transform: `translateZ(${h}px)`, background: color, outline: `1px solid ${edge}`, overflow: "hidden" }}>{top}</div>
    </div>
  );
};
