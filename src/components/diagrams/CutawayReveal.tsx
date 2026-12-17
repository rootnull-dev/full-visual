import React from "react";
import { AbsoluteFill } from "remotion";

/**
 * X-ray / cutaway reveal (techniques `x-ray-cutaway`, `transparent-surface-reveal`, `layer-peel-cutaway`):
 * `outer` is the familiar surface, `inner` the hidden mechanism. A mask exposes `inner` as `t` goes 0→1:
 *  - "wipe":   a straight edge sweeps across at `angle` degrees with a glowing scan edge
 *  - "iris":   a circle grows from (cx, cy)
 *  - "window": a rectangle opens from its centre (a cut-out panel)
 * The outer layer fades slightly where it stays, so both read together (x-ray feel).
 */
export const CutawayReveal: React.FC<{
  outer: React.ReactNode;
  inner: React.ReactNode;
  t: number;
  mode?: "wipe" | "iris" | "window";
  angle?: number;
  cx?: number;
  cy?: number;
  rect?: { x: number; y: number; w: number; h: number };
  edgeColor?: string;
  ghostOuter?: number;
}> = ({ outer, inner, t, mode = "wipe", angle = 0, cx = 540, cy = 960, rect = { x: 190, y: 560, w: 700, h: 800 }, edgeColor = "#7FD4FF", ghostOuter = 0.18 }) => {
  const tt = Math.max(0, Math.min(1, t));
  let clip = "";
  let edge: React.ReactNode = null;
  if (mode === "iris") {
    const R = Math.hypot(1080, 1920) * tt;
    clip = `circle(${R}px at ${cx}px ${cy}px)`;
    edge = <circle cx={cx} cy={cy} r={R} fill="none" stroke={edgeColor} strokeWidth={4} opacity={tt < 1 ? 0.9 : 0} />;
  } else if (mode === "window") {
    const w = rect.w * tt;
    const h = rect.h * tt;
    const x = rect.x + (rect.w - w) / 2;
    const y = rect.y + (rect.h - h) / 2;
    clip = `inset(${y}px ${1080 - x - w}px ${1920 - y - h}px ${x}px round 18px)`;
    edge = <rect x={x} y={y} width={w} height={h} rx={18} fill="none" stroke={edgeColor} strokeWidth={4} strokeDasharray="14 10" opacity={tt > 0 ? 0.9 : 0} />;
  } else {
    // wipe: a half-plane whose edge moves along the angle direction
    const a = (angle * Math.PI) / 180;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const span = Math.abs(1080 * dx) + Math.abs(1920 * dy);
    const start = -span / 2;
    const d = start + span * tt; // signed distance of the edge from centre
    const big = 4000;
    const ex = 540 + dx * d;
    const ey = 960 + dy * d;
    const px = -dy;
    const py = dx;
    const poly = [
      [ex + px * big, ey + py * big],
      [ex - px * big, ey - py * big],
      [ex - px * big - dx * big, ey - py * big - dy * big],
      [ex + px * big - dx * big, ey + py * big - dy * big],
    ];
    clip = `polygon(${poly.map(([x, y]) => `${x}px ${y}px`).join(", ")})`;
    edge =
      tt > 0 && tt < 1 ? (
        <>
          <line x1={ex + px * big} y1={ey + py * big} x2={ex - px * big} y2={ey - py * big} stroke={edgeColor} strokeWidth={22} opacity={0.25} />
          <line x1={ex + px * big} y1={ey + py * big} x2={ex - px * big} y2={ey - py * big} stroke={edgeColor} strokeWidth={4} />
        </>
      ) : null;
  }
  return (
    <AbsoluteFill>
      <AbsoluteFill>{outer}</AbsoluteFill>
      <AbsoluteFill style={{ clipPath: clip }}>
        {inner}
        <AbsoluteFill style={{ opacity: ghostOuter, mixBlendMode: "screen" }}>{outer}</AbsoluteFill>
      </AbsoluteFill>
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }}>
        {edge}
      </svg>
    </AbsoluteFill>
  );
};
