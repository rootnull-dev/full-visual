import React from "react";
import { interpolate } from "remotion";
import { EASE } from "../../animation/motion";
import { FONT_MONO } from "../../themes/fonts";

/**
 * Scan sweep (technique `scan-plane-sweep`): a glowing line crosses an area with a fading wake and a live
 * "N / total read" counter — one pass over the data made visible. Render over the data it is scanning.
 */
export const ScanSweep: React.FC<{ x: number; y: number; w: number; h: number; t: number; total?: number; unit?: string; color?: string; vertical?: boolean }> = ({
  x,
  y,
  w,
  h,
  t,
  total = 5000,
  unit = "read",
  color = "#7FE3FF",
  vertical = false,
}) => {
  const tt = Math.max(0, Math.min(1, t));
  const pos = vertical ? y + h * tt : x + w * tt;
  const wake = (vertical ? h : w) * 0.22;
  const n = Math.round(total * tt);
  const fade = interpolate(tt, [0, 0.04, 0.96, 1], [0, 1, 1, 0.0]);
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <defs>
        <linearGradient id="scan-wake" x1={vertical ? 0 : 1} y1={vertical ? 1 : 0} x2={0} y2={0}>
          <stop offset="0%" stopColor={color} stopOpacity={0.35} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={2} />
      <g opacity={fade}>
        {vertical ? (
          <>
            <rect x={x} y={Math.max(y, pos - wake)} width={w} height={Math.min(wake, pos - y)} fill="url(#scan-wake)" />
            <line x1={x - 20} x2={x + w + 20} y1={pos} y2={pos} stroke={color} strokeWidth={4} />
          </>
        ) : (
          <>
            <rect x={Math.max(x, pos - wake)} y={y} width={Math.min(wake, pos - x)} height={h} fill="url(#scan-wake)" />
            <line x1={pos} x2={pos} y1={y - 20} y2={y + h + 20} stroke={color} strokeWidth={4} />
            <line x1={pos} x2={pos} y1={y - 20} y2={y + h + 20} stroke={color} strokeWidth={18} opacity={0.25} />
          </>
        )}
      </g>
      <g transform={`translate(${x + w - 250}, ${y + h + 30})`}>
        <rect width={250} height={58} rx={8} fill="rgba(12,14,20,0.92)" stroke="rgba(255,255,255,0.16)" />
        <text x={16} y={39} fill="white" style={{ fontFamily: FONT_MONO, fontSize: 28, fontWeight: 700 }}>
          {n.toLocaleString("en-US")}
          <tspan fill="rgba(255,255,255,0.5)" fontWeight={400} fontSize={20}>{` / ${total.toLocaleString("en-US")} ${unit}`}</tspan>
        </text>
      </g>
      <text x={x} y={y - 18} fill={color} opacity={EASE.out(Math.min(1, tt * 4))} style={{ fontFamily: FONT_MONO, fontSize: 20, letterSpacing: "0.1em" }}>
        ONE PASS
      </text>
    </svg>
  );
};
