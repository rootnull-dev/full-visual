import React, { useMemo } from "react";
import { useCurrentFrame } from "remotion";
import { EASE, rand } from "../../animation/motion";

/**
 * Deterministic particle systems (techniques `scatter-to-form`, `particle-dissolve`, `particle-flow`,
 * `instanced-crowd-fill`, `ambient-particles`). Every position is a pure function of (seed, index, frame).
 */
export type Formation =
  | { kind: "scatter"; x?: number; y?: number; w?: number; h?: number }
  | { kind: "grid"; x: number; y: number; w: number; h: number; cols?: number }
  | { kind: "disc"; cx: number; cy: number; r: number }
  | { kind: "ring"; cx: number; cy: number; r: number; width?: number }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number }
  | { kind: "rect-outline"; x: number; y: number; w: number; h: number }
  | { kind: "points"; points: Array<{ x: number; y: number }>; jitter?: number };

export function formationPoints(f: Formation, n: number, seed = 1): Array<{ x: number; y: number }> {
  const r = (i: number, k: number) => rand(seed * 7919 + i * 31 + k);
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    switch (f.kind) {
      case "scatter": {
        const x = f.x ?? -100;
        const y = f.y ?? -100;
        out.push({ x: x + r(i, 1) * (f.w ?? 1280), y: y + r(i, 2) * (f.h ?? 2120) });
        break;
      }
      case "grid": {
        const cols = f.cols ?? Math.max(1, Math.round(Math.sqrt((n * f.w) / f.h)));
        const rows = Math.ceil(n / cols);
        out.push({ x: f.x + ((i % cols) + 0.5) * (f.w / cols), y: f.y + (Math.floor(i / cols) + 0.5) * (f.h / rows) });
        break;
      }
      case "disc": {
        // sunflower spiral: even fill, stable order
        const a = i * 2.399963;
        const rr = f.r * Math.sqrt((i + 0.5) / n);
        out.push({ x: f.cx + Math.cos(a) * rr, y: f.cy + Math.sin(a) * rr });
        break;
      }
      case "ring": {
        const a = (i / n) * Math.PI * 2;
        const rr = f.r + (r(i, 3) - 0.5) * (f.width ?? 20);
        out.push({ x: f.cx + Math.cos(a) * rr, y: f.cy + Math.sin(a) * rr });
        break;
      }
      case "line": {
        const t = n === 1 ? 0.5 : i / (n - 1);
        out.push({ x: f.x1 + (f.x2 - f.x1) * t, y: f.y1 + (f.y2 - f.y1) * t });
        break;
      }
      case "rect-outline": {
        const per = 2 * (f.w + f.h);
        let s = (i / n) * per;
        if (s < f.w) out.push({ x: f.x + s, y: f.y });
        else if ((s -= f.w) < f.h) out.push({ x: f.x + f.w, y: f.y + s });
        else if ((s -= f.h) < f.w) out.push({ x: f.x + f.w - s, y: f.y + f.h });
        else out.push({ x: f.x, y: f.y + f.h - (s - f.w) });
        break;
      }
      case "points": {
        const p = f.points[i % f.points.length];
        const j = f.jitter ?? (i >= f.points.length ? 6 : 0);
        out.push({ x: p.x + (r(i, 4) - 0.5) * j, y: p.y + (r(i, 5) - 0.5) * j });
        break;
      }
    }
  }
  return out;
}

export type ParticleFormProps = {
  count: number;
  from: Formation;
  to: Formation;
  /** 0 → at `from`, 1 → at `to` */
  t: number;
  /** fraction of the move used for per-particle stagger (0 = all together) */
  stagger?: number;
  /** curved paths: perpendicular swing in px */
  swirl?: number;
  /** idle drift amplitude px (applied at rest too) */
  drift?: number;
  size?: number;
  color?: string | ((i: number) => string);
  /** fade particles out as t → 1 (dissolve) */
  fadeOut?: boolean;
  /** fade in as t goes 0 → 0.3 */
  fadeIn?: boolean;
  glow?: boolean;
  seed?: number;
};

/** Move N particles from one formation to another (assemble, dissolve, regroup, fill). */
export const ParticleForm: React.FC<ParticleFormProps> = ({ count, from, to, t, stagger = 0.45, swirl = 120, drift = 3, size = 4, color = "#9FD8FF", fadeOut = false, fadeIn = false, glow = true, seed = 1 }) => {
  const frame = useCurrentFrame();
  const A = useMemo(() => formationPoints(from, count, seed), [from, count, seed]);
  const B = useMemo(() => formationPoints(to, count, seed + 1), [to, count, seed]);
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <defs>
        <filter id={`pf-glow-${seed}`} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation={size * 0.9} result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter={glow ? `url(#pf-glow-${seed})` : undefined}>
        {A.map((a, i) => {
          const b = B[i];
          const delay = rand(seed * 13 + i) * stagger;
          const lt = EASE.inOut(Math.max(0, Math.min(1, (t - delay) / Math.max(0.0001, 1 - stagger))));
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          const sw = Math.sin(lt * Math.PI) * swirl * (rand(seed * 17 + i) - 0.5) * 2;
          const x = a.x + dx * lt + (-dy / len) * sw + Math.sin(frame * 0.05 + i) * drift;
          const y = a.y + dy * lt + (dx / len) * sw + Math.cos(frame * 0.043 + i * 1.7) * drift;
          let o = 1;
          if (fadeOut) o *= 1 - lt;
          if (fadeIn) o *= Math.min(1, t / 0.3);
          if (o <= 0.01) return null;
          return <circle key={i} cx={x} cy={y} r={size * (0.6 + rand(seed * 5 + i) * 0.7)} fill={typeof color === "function" ? color(i) : color} opacity={o} />;
        })}
      </g>
    </svg>
  );
};

/** Dots streaming along a polyline (traffic, packets, couriers, current). `speed` px/frame. */
export const FlowAlongPath: React.FC<{ points: Array<{ x: number; y: number }>; count?: number; speed?: number; size?: number; color?: string; opacity?: number; trail?: number; seed?: number }> = ({
  points,
  count = 14,
  speed = 6,
  size = 7,
  color = "#FFC864",
  opacity = 1,
  trail = 3,
  seed = 3,
}) => {
  const frame = useCurrentFrame();
  const segs = useMemo(() => {
    const out: Array<{ a: { x: number; y: number }; b: { x: number; y: number }; s0: number; len: number }> = [];
    let s = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
      out.push({ a: points[i], b: points[i + 1], s0: s, len });
      s += len;
    }
    return { out, total: s };
  }, [points]);
  const at = (s: number) => {
    const ss = ((s % segs.total) + segs.total) % segs.total;
    const g = segs.out.find((x) => ss >= x.s0 && ss <= x.s0 + x.len) ?? segs.out[segs.out.length - 1];
    const k = (ss - g.s0) / (g.len || 1);
    return { x: g.a.x + (g.b.x - g.a.x) * k, y: g.a.y + (g.b.y - g.a.y) * k };
  };
  if (!segs.total) return null;
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, overflow: "visible" }} opacity={opacity}>
      <polyline points={points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={color} strokeOpacity={0.14} strokeWidth={size * 2.2} strokeLinecap="round" strokeLinejoin="round" />
      {Array.from({ length: count }, (_, i) => {
        const s0 = (i / count) * segs.total + rand(seed + i) * 10 + frame * speed;
        return Array.from({ length: trail + 1 }, (_, k) => {
          const p = at(s0 - k * size * 1.6);
          return <circle key={`${i}-${k}`} cx={p.x} cy={p.y} r={size * (1 - k / (trail + 1.5))} fill={color} opacity={1 - k / (trail + 1)} />;
        });
      })}
    </svg>
  );
};
