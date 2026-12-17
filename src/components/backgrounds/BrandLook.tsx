import React, { createContext, useContext, useId } from "react";
import type { BrandBackground, BrandLines } from "../../schemas/brand";
import type { StyleTreatment } from "./brandStyles";

/** Brand backdrop settings resolved for rendering (provided by Production, read by <Stage>). */
export type BrandLookValue = { background: BrandBackground; lines: BrandLines; paper: string; ink: string; accent?: string; treatment?: StyleTreatment };

const Ctx = createContext<BrandLookValue | null>(null);

export const BrandLookProvider: React.FC<{ value: BrandLookValue | null; children: React.ReactNode }> = ({ value, children }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;

/** The active brand look, or null when the brand keeps each scene's own cinematic stage. */
export function useBrandLook(): BrandLookValue | null {
  const v = useContext(Ctx);
  return v && v.background !== "stage" ? v : null;
}

/** True when a brand style treatment redraws scene content (Production paints the backdrop; Stage stays transparent). */
export function useStyleTreatment(): StyleTreatment {
  return useContext(Ctx)?.treatment ?? "none";
}

/** svg-safe unique id prefix */
export function useSvgId(prefix: string): string {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/** Relative luminance (0..1) of a #RRGGBB colour; unknown formats count as dark. */
export function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

export const isLightColor = (hex: string) => luminance(hex) > 0.4;

/** `#RRGGBB` + alpha (0..1) → rgba() */
export function withAlpha(hex: string, a: number): string {
  const m = /^#([0-9a-f]{6})/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const LINE_ALPHA: Record<BrandLines, number> = { light: 0.1, medium: 0.16, bold: 0.26 };
const LINE_WIDTH: Record<BrandLines, number> = { light: 2, medium: 2.5, bold: 3.5 };

/** Flat paper backdrop with the brand pattern (grid, dots or cutting mat). Pure function of its props. */
export const BrandBackdrop: React.FC<{ look: BrandLookValue; width: number; height: number }> = ({ look, width, height }) => {
  const pid = useSvgId("fvpat");
  const gid = useSvgId("fvglow");
  const k = width / 1080;
  const stroke = (a = 1) => withAlpha(look.ink, LINE_ALPHA[look.lines] * a);
  const sw = LINE_WIDTH[look.lines] * k;
  const light = isLightColor(look.paper);
  let pattern: React.ReactNode = null;
  if (look.background === "grid") {
    const c = 72 * k;
    pattern = (
      <pattern id={pid} width={c} height={c} patternUnits="userSpaceOnUse" x={(width / 2) % c} y={(height / 2) % c}>
        <path d={`M ${c} 0 L 0 0 0 ${c}`} fill="none" stroke={stroke()} strokeWidth={sw} />
      </pattern>
    );
  } else if (look.background === "dots") {
    const c = 48 * k;
    pattern = (
      <pattern id={pid} width={c} height={c} patternUnits="userSpaceOnUse" x={(width / 2) % c} y={(height / 2) % c}>
        <circle cx={c / 2} cy={c / 2} r={sw * 1.3} fill={stroke(2.2)} />
      </pattern>
    );
  } else if (look.background === "mat") {
    const c = 36 * k;
    const M = c * 5;
    pattern = (
      <pattern id={pid} width={M} height={M} patternUnits="userSpaceOnUse" x={(width / 2) % M} y={(height / 2) % M}>
        {[1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={i * c} x2={i * c} y1={0} y2={M} stroke={stroke(0.7)} strokeWidth={sw * 0.7} />
            <line y1={i * c} y2={i * c} x1={0} x2={M} stroke={stroke(0.7)} strokeWidth={sw * 0.7} />
          </g>
        ))}
        <path d={`M ${M} 0 L 0 0 0 ${M}`} fill="none" stroke={stroke(1.8)} strokeWidth={sw * 1.2} />
      </pattern>
    );
  }
  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0 }} data-fv-layer="brand-backdrop">
      <rect width={width} height={height} fill={look.paper} />
      {/* soft light falloff so flat paper still has depth */}
      <defs>
        <radialGradient id={gid} cx="50%" cy="42%" r="75%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={light ? 0.16 : 0.05} />
          <stop offset="100%" stopColor="#000000" stopOpacity={light ? 0.06 : 0.35} />
        </radialGradient>
        {pattern}
      </defs>
      {pattern ? <rect width={width} height={height} fill={`url(#${pid})`} /> : null}
      <rect width={width} height={height} fill={`url(#${gid})`} />
    </svg>
  );
};
