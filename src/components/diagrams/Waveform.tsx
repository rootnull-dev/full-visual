import React from "react";

export type Harmonic = { k: number; a: number; p?: number };

/** Built-in signal shapes. `hum` = low engine-like tone with harmonics (deterministic). */
export const SIGNALS: Record<string, Harmonic[]> = {
  sine: [{ k: 1, a: 1 }],
  hum: [
    { k: 1, a: 1 },
    { k: 2, a: 0.34, p: 0.6 },
    { k: 3, a: 0.18, p: 1.7 },
    { k: 5, a: 0.07, p: 0.3 },
  ],
  rough: [
    { k: 1, a: 1 },
    { k: 3, a: 0.42, p: 1.1 },
    { k: 7, a: 0.22, p: 2.2 },
    { k: 11, a: 0.12, p: 0.7 },
  ],
};

export function sampleSignal(h: Harmonic[], x: number, phase: number): number {
  let y = 0;
  let norm = 0;
  for (const s of h) {
    y += s.a * Math.sin(2 * Math.PI * s.k * x + s.k * phase + (s.p ?? 0));
    norm += s.a;
  }
  return y / norm;
}

export type WaveformProps = {
  width: number;
  height: number;
  /** cycles of the fundamental across the width */
  cycles?: number;
  /** 0..1 of height/2 */
  amplitude?: number;
  /** radians; animate with frame for travelling waves */
  phase?: number;
  /** -1..1 — continuous polarity, animate from 1 to -1 for a visible "flip" */
  polarity?: number;
  signal?: keyof typeof SIGNALS | Harmonic[];
  /** 0..1 stroke reveal from the left */
  draw?: number;
  color?: string;
  strokeWidth?: number;
  glow?: number;
  /** fade the ends of the wave */
  taper?: boolean;
  /** additional signals summed in (e.g. noise + anti-noise) */
  sumWith?: Array<{ signal: keyof typeof SIGNALS | Harmonic[]; polarity: number; amplitude?: number; phase?: number }>;
  /** draw the centre axis */
  axis?: boolean;
  axisColor?: string;
  fill?: string;
  samples?: number;
  style?: React.CSSProperties;
  id?: string;
};

/** Deterministic SVG waveform. Supports polarity flips, summing (interference) and draw-on. */
export const Waveform: React.FC<WaveformProps> = ({ width, height, cycles = 3, amplitude = 0.8, phase = 0, polarity = 1, signal = "sine", draw = 1, color = "#56C98B", strokeWidth = 5, glow = 0.6, taper = true, sumWith = [], axis = false, axisColor = "rgba(255,255,255,0.14)", fill, samples = 220, style, id = "wf" }) => {
  const h = typeof signal === "string" ? SIGNALS[signal] : signal;
  const mid = height / 2;
  const n = Math.max(2, Math.round(samples * Math.max(0.001, draw)));
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / samples);
    if (u > draw) break;
    const x = u * width;
    let y = polarity * amplitude * sampleSignal(h, u * cycles, phase);
    for (const s of sumWith) {
      const hs = typeof s.signal === "string" ? SIGNALS[s.signal] : s.signal;
      y += s.polarity * (s.amplitude ?? amplitude) * sampleSignal(hs, u * cycles, s.phase ?? phase);
    }
    const t = taper ? Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, u))) * 1.6) : 1;
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)},${(mid - y * t * (height / 2)).toFixed(1)}`);
  }
  const d = pts.join(" ");
  const gid = `${id}-glow`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ overflow: "visible", ...style }}>
      <defs>
        <filter id={gid} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation={strokeWidth * 1.6} />
        </filter>
      </defs>
      {axis ? <line x1={0} x2={width} y1={mid} y2={mid} stroke={axisColor} strokeWidth={2} strokeDasharray="6 8" /> : null}
      {fill ? <path d={`${d} L${(draw * width).toFixed(1)},${mid} L0,${mid} Z`} fill={fill} /> : null}
      {glow > 0 ? <path d={d} fill="none" stroke={color} strokeWidth={strokeWidth * 2.2} opacity={glow * 0.55} filter={`url(#${gid})`} strokeLinecap="round" strokeLinejoin="round" /> : null}
      <path d={d} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};
