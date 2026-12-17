import React from "react";
import { EASE, mix } from "../../animation/motion";
import { FONT_MONO, FONT_SANS } from "../../themes/fonts";

export type KeyMatrixProps = {
  rows: number;
  cols: number;
  /** px between lines */
  cell: number;
  /** position of the first crossing (row 0, col 0) */
  x: number;
  y: number;
  /** optional key legends [row][col] */
  labels?: string[][];
  /** 0..1 per key, keyed "r,c" */
  pressed?: Record<string, number>;
  /** 0..1 per column: column is being driven (signal sent) */
  colDrive?: number[];
  /** 0..1 per row: row reads HIGH */
  rowRead?: number[];
  /** crossing highlight ("this is your key") */
  hit?: { r: number; c: number; t: number; color?: string } | null;
  /** phantom key that only looks pressed */
  ghost?: { r: number; c: number; t: number } | null;
  /** 0..1 reveal of a diode at every switch */
  diodes?: number;
  /** 0..1 reveal of the whole grid (lines draw on) */
  reveal?: number;
  /** show bit readouts at the row ends and drive markers above the columns */
  showIO?: number;
  rowColor?: string;
  colColor?: string;
  accent?: string;
  keySize?: number;
  lineWidth?: number;
};

export const crossing = (m: Pick<KeyMatrixProps, "x" | "y" | "cell">, r: number, c: number) => ({ x: m.x + c * m.cell, y: m.y + r * m.cell });

/**
 * Keyboard switch matrix: column lines (vertical), row lines (horizontal) and a switch at every crossing.
 * Render inside an <svg>. Drive/read/hit/ghost/diode states are plain props so scenes pin them to narration events.
 */
export const KeyMatrix: React.FC<KeyMatrixProps> = ({
  rows,
  cols,
  cell,
  x,
  y,
  labels,
  pressed = {},
  colDrive = [],
  rowRead = [],
  hit = null,
  ghost = null,
  diodes = 0,
  reveal = 1,
  showIO = 0,
  rowColor = "#5AB8FF",
  colColor = "#F2B24C",
  accent = "#56C98B",
  keySize,
  lineWidth = 5,
}) => {
  const ks = keySize ?? cell * 0.46;
  const top = y - cell * 0.7;
  const bottom = y + (rows - 1) * cell + cell * 0.55;
  const left = x - cell * 0.6;
  const right = x + (cols - 1) * cell + cell * 0.7;
  const lineT = EASE.inOut(Math.min(1, reveal * 1.4));
  const keyT = Math.max(0, Math.min(1, (reveal - 0.45) / 0.55));
  return (
    <g>
      {/* column lines */}
      {Array.from({ length: cols }).map((_, c) => {
        const cx = x + c * cell;
        const d = colDrive[c] ?? 0;
        const len = (bottom - top) * lineT;
        return (
          <g key={`c${c}`}>
            <line x1={cx} x2={cx} y1={top} y2={top + len} stroke={colColor} strokeOpacity={0.35 + 0.65 * d} strokeWidth={lineWidth + d * 3} strokeLinecap="round" />
            {d > 0.01 ? <line x1={cx} x2={cx} y1={top} y2={top + len} stroke={colColor} strokeOpacity={0.25 * d} strokeWidth={lineWidth * 5} strokeLinecap="round" /> : null}
            {showIO > 0 ? (
              <g opacity={showIO}>
                <rect x={cx - 26} y={top - 62} width={52} height={44} rx={9} fill={d > 0.5 ? colColor : "rgba(20,22,28,0.9)"} stroke={colColor} strokeOpacity={0.7} strokeWidth={2} />
                <text x={cx} y={top - 31} textAnchor="middle" fontFamily={`"${FONT_MONO}"`} fontWeight={800} fontSize={26} fill={d > 0.5 ? "#16120A" : colColor}>
                  {d > 0.5 ? "1" : "0"}
                </text>
              </g>
            ) : null}
          </g>
        );
      })}
      {/* row lines */}
      {Array.from({ length: rows }).map((_, r) => {
        const ry = y + r * cell;
        const h = rowRead[r] ?? 0;
        const len = (right - left) * lineT;
        return (
          <g key={`r${r}`}>
            <line x1={left} x2={left + len} y1={ry} y2={ry} stroke={rowColor} strokeOpacity={0.35 + 0.65 * h} strokeWidth={lineWidth + h * 3} strokeLinecap="round" />
            {h > 0.01 ? <line x1={left} x2={left + len} y1={ry} y2={ry} stroke={rowColor} strokeOpacity={0.25 * h} strokeWidth={lineWidth * 5} strokeLinecap="round" /> : null}
            {showIO > 0 ? (
              <g opacity={showIO}>
                <rect x={right + 14} y={ry - 22} width={52} height={44} rx={9} fill={h > 0.5 ? rowColor : "rgba(20,22,28,0.9)"} stroke={rowColor} strokeOpacity={0.7} strokeWidth={2} />
                <text x={right + 40} y={ry + 9} textAnchor="middle" fontFamily={`"${FONT_MONO}"`} fontWeight={800} fontSize={26} fill={h > 0.5 ? "#06131F" : rowColor}>
                  {h > 0.5 ? "1" : "0"}
                </text>
              </g>
            ) : null}
          </g>
        );
      })}
      {/* switches */}
      {Array.from({ length: rows }).flatMap((_, r) =>
        Array.from({ length: cols }).map((__, c) => {
          const { x: px, y: py } = crossing({ x, y, cell }, r, c);
          const p = pressed[`${r},${c}`] ?? 0;
          const isGhost = ghost && ghost.r === r && ghost.c === c ? ghost.t : 0;
          const isHit = hit && hit.r === r && hit.c === c ? hit.t : 0;
          const hitColor = hit?.color ?? accent;
          const s = ks * mix(1, 0.86, p) * mix(0.6, 1, EASE.backOut(keyT));
          const fill = p > 0.01 ? `rgba(86,201,139,${0.25 + 0.65 * p})` : "rgba(28,31,38,0.95)";
          return (
            <g key={`k${r}-${c}`} opacity={keyT}>
              {isHit > 0 ? <circle cx={px} cy={py} r={ks * (0.8 + 0.6 * isHit)} fill="none" stroke={hitColor} strokeWidth={4} opacity={isHit * 0.9} /> : null}
              {isGhost > 0 ? <rect x={px - s * 0.75} y={py - s * 0.75} width={s * 1.5} height={s * 1.5} rx={s * 0.3} fill="none" stroke="#E8779F" strokeWidth={4} strokeDasharray="10 8" opacity={isGhost} /> : null}
              <rect
                x={px - s / 2}
                y={py - s / 2}
                width={s}
                height={s}
                rx={s * 0.22}
                fill={isGhost > 0 ? `rgba(232,119,159,${0.18 + 0.5 * isGhost})` : fill}
                stroke={isGhost > 0 ? "#E8779F" : p > 0.01 ? accent : "rgba(170,176,190,0.55)"}
                strokeWidth={2.5}
              />
              {labels?.[r]?.[c] ? (
                <text x={px} y={py + s * 0.16} textAnchor="middle" fontFamily={`"${FONT_SANS}"`} fontWeight={700} fontSize={s * 0.44} fill={p > 0.5 ? "#06140D" : "#E9EBF0"}>
                  {labels[r][c]}
                </text>
              ) : null}
              {diodes > 0 ? (
                <g opacity={diodes} transform={`translate(${px + s * 0.5 + 16} ${py - s * 0.1}) scale(${mix(0.4, 1, EASE.backOut(diodes))})`}>
                  {/* diode symbol: triangle pointing down (column -> row) with bar */}
                  <path d="M -12 -12 L 12 -12 L 0 8 Z" fill={accent} />
                  <line x1={-13} x2={13} y1={10} y2={10} stroke={accent} strokeWidth={4} />
                </g>
              ) : null}
            </g>
          );
        }),
      )}
    </g>
  );
};
