import React from "react";
import { Callout } from "../diagrams/Callout";
import { FONT_MONO } from "../../themes/fonts";

/**
 * Isometric exploded stack (technique `exploded-view-stack`, also `isometric-stack`, `layer-peel-cutaway`):
 * N slabs that separate vertically as `explode` goes 0→1, each with a leader-line label (reuses Callout).
 * Pure SVG + iso maths, so it is deterministic and needs no WebGL. Draw custom lid art per layer with `content`,
 * rendered in flat w×d coordinates and mapped onto the lid by an affine matrix.
 */
export type StackLayer = {
  label: string;
  sub?: string;
  color: string;
  /** slab thickness px (default 26) */
  thickness?: number;
  pattern?: "none" | "grid" | "dots" | "chip" | "traces";
  /** flat art for the lid in [0,w]×[0,d] */
  content?: React.ReactNode;
  /** glass-like translucent slab */
  glass?: boolean;
};

export type ExplodedStackProps = {
  layers: StackLayer[];
  /** centre of the stack's base (px) */
  cx?: number;
  cy?: number;
  w?: number;
  d?: number;
  /** 0 = assembled, 1 = fully separated */
  explode: number;
  /** separation per layer at explode = 1 (px) */
  gap?: number;
  /** label reveal 0..1 (staggered per layer) */
  labels?: number;
  /** highlight one layer (index): brighter + others dimmed */
  focus?: number | null;
  accent?: string;
};

const C30 = Math.cos(Math.PI / 6);
const S30 = 0.5;

function shade(hex: string, k: number) {
  const m = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i);
  if (!m) return hex;
  const ch = (i: number) => Math.max(0, Math.min(255, Math.round(parseInt(m[i], 16) * k)));
  return `rgb(${ch(1)},${ch(2)},${ch(3)})`;
}

const Pattern: React.FC<{ kind: StackLayer["pattern"]; w: number; d: number; color: string }> = ({ kind, w, d, color }) => {
  const line = shade(color, 1.6);
  if (kind === "grid")
    return (
      <g stroke={line} strokeOpacity={0.45} strokeWidth={1.5}>
        {Array.from({ length: 9 }, (_, i) => (
          <React.Fragment key={i}>
            <line x1={(w / 10) * (i + 1)} x2={(w / 10) * (i + 1)} y1={0} y2={d} />
            <line y1={(d / 10) * (i + 1)} y2={(d / 10) * (i + 1)} x1={0} x2={w} />
          </React.Fragment>
        ))}
      </g>
    );
  if (kind === "dots")
    return (
      <g fill={line} fillOpacity={0.6}>
        {Array.from({ length: 100 }, (_, i) => (
          <circle key={i} cx={(w / 11) * ((i % 10) + 1)} cy={(d / 11) * (Math.floor(i / 10) + 1)} r={3} />
        ))}
      </g>
    );
  if (kind === "chip")
    return (
      <g>
        <rect x={w * 0.3} y={d * 0.3} width={w * 0.4} height={d * 0.4} rx={8} fill={shade(color, 0.6)} stroke={line} strokeWidth={2} />
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} stroke={line} strokeWidth={3} strokeOpacity={0.7}>
            <line x1={w * 0.33 + i * w * 0.048} x2={w * 0.33 + i * w * 0.048} y1={d * 0.3} y2={d * 0.22} />
            <line x1={w * 0.33 + i * w * 0.048} x2={w * 0.33 + i * w * 0.048} y1={d * 0.7} y2={d * 0.78} />
          </g>
        ))}
      </g>
    );
  if (kind === "traces")
    return (
      <g stroke={line} strokeOpacity={0.55} strokeWidth={3} fill="none">
        {Array.from({ length: 7 }, (_, i) => (
          <path key={i} d={`M 0 ${d * (0.12 + i * 0.12)} H ${w * (0.3 + (i % 3) * 0.12)} L ${w * (0.38 + (i % 3) * 0.12)} ${d * (0.18 + i * 0.12)} H ${w}`} />
        ))}
      </g>
    );
  return null;
};

export const ExplodedStack: React.FC<ExplodedStackProps> = ({ layers, cx = 540, cy = 1180, w = 440, d = 440, explode, gap = 120, labels = 1, focus = null, accent = "#56C98B" }) => {
  // iso: screen = (cx + (u - v)·c30 + ox, cy + (u + v)·s30 - z + oy), centred so the footprint centre sits at (cx, cy)
  const ox = -(w / 2 - d / 2) * C30;
  const oy = -(w / 2 + d / 2) * S30;
  const P = (u: number, v: number, z: number) => [cx + (u - v) * C30 + ox, cy + (u + v) * S30 - z + oy] as const;
  let zAcc = 0;
  const placed = layers.map((l, i) => {
    const th = l.thickness ?? 26;
    const z0 = zAcc + i * gap * explode;
    zAcc += th;
    return { l, i, th, z0 };
  });
  const pts = (arr: ReadonlyArray<readonly [number, number]>) => arr.map((p) => p.join(",")).join(" ");
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <defs>
        <filter id="xs-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={18} />
        </filter>
      </defs>
      {/* soft floor shadow */}
      <ellipse cx={cx} cy={cy + 40} rx={(w + d) * 0.62} ry={(w + d) * 0.2} fill="black" opacity={0.55} filter="url(#xs-glow)" />
      {placed.map(({ l, i, th, z0 }) => {
        const zt = z0 + th;
        const dim = focus !== null && focus !== i ? 0.35 : 1;
        const lit = focus === i;
        const top = [P(0, 0, zt), P(w, 0, zt), P(w, d, zt), P(0, d, zt)];
        const left = [P(0, d, zt), P(w, d, zt), P(w, d, z0), P(0, d, z0)];
        const right = [P(w, 0, zt), P(w, d, zt), P(w, d, z0), P(w, 0, z0)];
        const [ex, ey] = P(0, 0, zt);
        const op = l.glass ? 0.35 : 1;
        return (
          <g key={i} opacity={dim}>
            {lit ? <polygon points={pts(top)} fill={l.color} opacity={0.55} filter="url(#xs-glow)" /> : null}
            <polygon points={pts(left)} fill={shade(l.color, 0.55)} opacity={op} />
            <polygon points={pts(right)} fill={shade(l.color, 0.75)} opacity={op} />
            <polygon points={pts(top)} fill={l.color} opacity={l.glass ? 0.28 : 1} stroke={lit ? accent : "rgba(255,255,255,0.22)"} strokeWidth={lit ? 3 : 1.2} />
            <g transform={`matrix(${C30},${S30},${-C30},${S30},${ex},${ey})`} opacity={l.glass ? 0.7 : 1}>
              <Pattern kind={l.pattern ?? "none"} w={w} d={d} color={l.color} />
              {l.content}
            </g>
          </g>
        );
      })}
      {/* labels after all slabs so leaders sit on top */}
      {placed.map(({ l, i, th, z0 }) => {
        const [ax, ay] = P(w, d * 0.5, z0 + th * 0.5);
        const per = 1 / Math.max(1, layers.length);
        const t = Math.max(0, Math.min(1, (labels - i * per * 0.6) / (per * 1.6 + 0.2)));
        if (t <= 0) return null;
        return <Callout key={`l${i}`} ax={ax} ay={ay} lx={Math.min(cx + (w + d) * C30 * 0.5 + 70, 860)} ly={ay - 6} title={l.label} subtitle={l.sub} t={t} color={focus === i ? accent : "#D9DCE3"} titleSize={30} />;
      })}
      <text x={cx} y={cy + (w + d) * S30 * 0.5 + 120} fill="rgba(255,255,255,0.35)" textAnchor="middle" style={{ fontFamily: FONT_MONO, fontSize: 20, letterSpacing: "0.08em" }}>
        {explode > 0.05 ? "EXPLODED VIEW" : ""}
      </text>
    </svg>
  );
};
