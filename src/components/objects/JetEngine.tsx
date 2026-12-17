import React from "react";

/**
 * Front view of a turbofan engine (original illustration) used as a noise source.
 * `spin` is the fan rotation in degrees (drive with frame for constant motion).
 */
export const JetEngine: React.FC<{ size: number; spin: number; glow?: number }> = ({ size, spin, glow = 0 }) => {
  const blades = 18;
  return (
    <svg width={size} height={size} viewBox="-100 -100 200 200" style={{ overflow: "visible" }}>
      <defs>
        <radialGradient id="nacelle" cx="0.35" cy="0.3" r="0.9">
          <stop offset="0" stopColor="#D8DDE4" />
          <stop offset="0.55" stopColor="#8B939E" />
          <stop offset="1" stopColor="#3E444D" />
        </radialGradient>
        <radialGradient id="intake" cx="0.5" cy="0.5" r="0.6">
          <stop offset="0" stopColor="#1A1C21" />
          <stop offset="1" stopColor="#07080A" />
        </radialGradient>
        <radialGradient id="spinner" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#F0F2F5" />
          <stop offset="1" stopColor="#5A616B" />
        </radialGradient>
      </defs>
      <circle r={98} fill="url(#nacelle)" />
      <circle r={86} fill="#2A2E35" />
      <circle r={82} fill="url(#intake)" />
      <g transform={`rotate(${spin})`}>
        {Array.from({ length: blades }).map((_, i) => (
          <path key={i} d="M 0 -14 C 18 -40 22 -64 14 -80 L 2 -80 C 4 -60 -2 -38 -6 -14 Z" fill="#9AA2AD" stroke="#5B626C" strokeWidth={1} transform={`rotate(${(360 / blades) * i})`} opacity={0.92} />
        ))}
      </g>
      <circle r={20} fill="url(#spinner)" />
      <path d="M -6 -6 Q 0 -14 8 -4" stroke="#2A2E35" strokeWidth={3} fill="none" transform={`rotate(${spin})`} />
      {glow > 0 ? <circle r={98} fill="none" stroke="#F2B24C" strokeWidth={4} opacity={glow * 0.6} /> : null}
    </svg>
  );
};

/** Concentric sound rings expanding from a point (deterministic; `phase` 0..∞ advances rings). */
export const SoundRings: React.FC<{ cx: number; cy: number; phase: number; count?: number; maxR: number; color?: string; opacity?: number; arc?: number; direction?: number }> = ({ cx, cy, phase, count = 4, maxR, color = "#F2B24C", opacity = 1, arc = 70, direction = 0 }) => (
  <g opacity={opacity}>
    {Array.from({ length: count }).map((_, i) => {
      const u = (((phase + i / count) % 1) + 1) % 1;
      const r = 30 + u * maxR;
      const a = (arc * Math.PI) / 180;
      const d0 = (direction * Math.PI) / 180;
      const x1 = cx + r * Math.cos(d0 - a / 2);
      const y1 = cy + r * Math.sin(d0 - a / 2);
      const x2 = cx + r * Math.cos(d0 + a / 2);
      const y2 = cy + r * Math.sin(d0 + a / 2);
      return <path key={i} d={`M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`} fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" opacity={(1 - u) * 0.85} />;
    })}
  </g>
);
