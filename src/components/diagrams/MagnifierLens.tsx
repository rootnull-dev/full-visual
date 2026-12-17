import React from "react";
import { AbsoluteFill } from "remotion";
import { EASE } from "../../animation/motion";
import { FONT_MONO } from "../../themes/fonts";

/**
 * Magnifier lens (technique `magnifier-lens`, `x-ray-cutaway` when `inside` differs from the scene):
 * a circle at (x, y) shows the content around `focus` scaled by `zoom`. Pass `inside` to show a different layer
 * through the lens (the inner structure, a same-scale map), otherwise the scene itself is magnified.
 * `t` reveals the lens (radius grows with an ease-out overshoot). Coordinates are design px (1080×1920).
 */
export const MagnifierLens: React.FC<{
  children: React.ReactNode;
  inside?: React.ReactNode;
  x: number;
  y: number;
  r: number;
  focus?: { x: number; y: number };
  zoom?: number;
  t: number;
  label?: string;
  color?: string;
  /** draw a leader from the lens to the focus point (shows where the magnified detail lives) */
  tether?: boolean;
}> = ({ children, inside, x, y, r, focus, zoom = 2.5, t, label, color = "#E8EEF8", tether = true }) => {
  const f = focus ?? { x, y };
  const rr = r * EASE.backOut(Math.max(0, Math.min(1, t)));
  return (
    <AbsoluteFill>
      {children}
      {rr > 0.5 ? (
        <>
          <AbsoluteFill style={{ clipPath: `circle(${rr}px at ${x}px ${y}px)` }}>
            <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, transformOrigin: "0 0", transform: `translate(${x - f.x * zoom}px, ${y - f.y * zoom}px) scale(${zoom})` }}>
              {inside ?? children}
            </div>
          </AbsoluteFill>
          <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, overflow: "visible", pointerEvents: "none" }}>
            <defs>
              <radialGradient id="lens-shade" cx="50%" cy="50%" r="50%">
                <stop offset="78%" stopColor="black" stopOpacity={0} />
                <stop offset="100%" stopColor="black" stopOpacity={0.45} />
              </radialGradient>
            </defs>
            {tether && (Math.abs(f.x - x) > r || Math.abs(f.y - y) > r) ? (
              <>
                <line x1={f.x} y1={f.y} x2={x + ((f.x - x) / Math.hypot(f.x - x, f.y - y)) * rr} y2={y + ((f.y - y) / Math.hypot(f.x - x, f.y - y)) * rr} stroke={color} strokeOpacity={0.6} strokeWidth={2} strokeDasharray="6 6" />
                <circle cx={f.x} cy={f.y} r={10} fill="none" stroke={color} strokeWidth={2.5} />
              </>
            ) : null}
            <circle cx={x} cy={y} r={rr} fill="url(#lens-shade)" />
            <circle cx={x} cy={y} r={rr} fill="none" stroke={color} strokeWidth={5} />
            <circle cx={x} cy={y} r={rr + 9} fill="none" stroke={color} strokeOpacity={0.25} strokeWidth={2} />
            {/* specular glint on the glass */}
            <path d={`M ${x - rr * 0.62} ${y - rr * 0.38} A ${rr * 0.75} ${rr * 0.75} 0 0 1 ${x - rr * 0.2} ${y - rr * 0.72}`} stroke="white" strokeOpacity={0.35} strokeWidth={6} fill="none" strokeLinecap="round" />
            {label ? (
              <text x={x} y={y + rr + 44} textAnchor="middle" fill={color} opacity={Math.min(1, t * 2)} style={{ fontFamily: FONT_MONO, fontSize: 24, letterSpacing: "0.06em" }}>
                {label}
              </text>
            ) : null}
          </svg>
        </>
      ) : null}
    </AbsoluteFill>
  );
};
