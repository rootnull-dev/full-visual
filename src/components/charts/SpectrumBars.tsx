import React from "react";
import { FONT_MONO } from "../../themes/fonts";

export type SpectrumRegion = { from: number; to: number; label: string; color: string; t: number };

/**
 * Frequency "spectrum" bar chart (low → high, left → right). `levels[i]` is 0..1.
 * Regions draw a labelled bracket above a band range (t = 0..1 reveal). Original, data-free illustration:
 * callers pass illustrative levels, not measurements.
 */
export const SpectrumBars: React.FC<{
  width: number;
  height: number;
  levels: number[];
  colorAt?: (i: number, n: number) => string;
  regions?: SpectrumRegion[];
  lowLabel?: string;
  highLabel?: string;
  dimmed?: (i: number) => number;
}> = ({ width, height, levels, colorAt, regions = [], lowLabel = "LOW", highLabel = "HIGH", dimmed }) => {
  const n = levels.length;
  const gap = 6;
  const bw = (width - gap * (n - 1)) / n;
  const chartTop = 90;
  const chartH = height - chartTop - 56;
  return (
    <svg width={width} height={height} style={{ overflow: "visible" }}>
      {regions.map((r, k) => {
        const x0 = r.from * (bw + gap);
        const x1 = (r.to + 1) * (bw + gap) - gap;
        const w = (x1 - x0) * Math.min(1, r.t * 1.4);
        return (
          <g key={k} opacity={Math.min(1, r.t * 2)}>
            <path d={`M ${x0} ${chartTop - 14} L ${x0} ${chartTop - 34} L ${x0 + w} ${chartTop - 34} L ${x0 + w} ${chartTop - 14}`} fill="none" stroke={r.color} strokeWidth={4} strokeLinejoin="round" />
            <rect x={x0} y={chartTop} width={x1 - x0} height={chartH} fill={r.color} opacity={0.07 * r.t} rx={10} />
            <text x={x0 + (x1 - x0) / 2} y={chartTop - 48} textAnchor="middle" fill={r.color} style={{ fontFamily: `"${FONT_MONO}"`, fontSize: 32, fontWeight: 700, letterSpacing: "0.05em" }} opacity={Math.max(0, r.t * 1.6 - 0.6)}>
              {r.label}
            </text>
          </g>
        );
      })}
      {levels.map((lv, i) => {
        const h = Math.max(6, lv * chartH);
        const col = colorAt ? colorAt(i, n) : "#F2B24C";
        return <rect key={i} x={i * (bw + gap)} y={chartTop + chartH - h} width={bw} height={h} rx={Math.min(6, bw / 3)} fill={col} opacity={dimmed ? dimmed(i) : 1} />;
      })}
      <line x1={0} x2={width} y1={chartTop + chartH + 10} y2={chartTop + chartH + 10} stroke="rgba(255,255,255,0.18)" strokeWidth={2} />
      <text x={0} y={chartTop + chartH + 46} fill="#8C8E97" style={{ fontFamily: `"${FONT_MONO}"`, fontSize: 28, letterSpacing: "0.06em" }}>
        {lowLabel}
      </text>
      <text x={width} y={chartTop + chartH + 46} textAnchor="end" fill="#8C8E97" style={{ fontFamily: `"${FONT_MONO}"`, fontSize: 28, letterSpacing: "0.06em" }}>
        {highLabel}
      </text>
      <text x={width / 2} y={chartTop + chartH + 46} textAnchor="middle" fill="#5C5D66" style={{ fontFamily: `"${FONT_MONO}"`, fontSize: 26 }}>
        pitch →
      </text>
    </svg>
  );
};
