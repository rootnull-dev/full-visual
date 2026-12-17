import React from "react";
import { getLength, getPointAtLength } from "@remotion/paths";

export type SignalPathProps = {
  d: string;
  /** 0..1 how much of the path is drawn */
  draw: number;
  /** packet travel phase (e.g. frame / 30). Packets are only shown on the drawn part. */
  travel?: number;
  packets?: number;
  color?: string;
  width?: number;
  dashed?: boolean;
  packetColor?: string;
  arrow?: boolean;
  opacity?: number;
};

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

/** Animated connection: stroke draws on, glowing packets flow along it, optional arrow head. */
export const SignalPath: React.FC<SignalPathProps> = ({ d, draw, travel = 0, packets = 3, color = "rgba(86,201,139,0.75)", width = 4, dashed = false, packetColor = "#9BF0C4", arrow = true, opacity = 1 }) => {
  const len = getLength(d);
  const maskId = `sp-${Math.abs(hashStr(d))}`;
  const shown = len * Math.max(0, Math.min(1, draw));
  const tip = shown > 1 ? getPointAtLength(d, shown) : null;
  const before = shown > 4 ? getPointAtLength(d, shown - 4) : null;
  const ang = tip && before ? Math.atan2(tip.y - before.y, tip.x - before.x) : 0;
  return (
    <g opacity={opacity}>
      {dashed ? (
        <>
          <defs>
            <mask id={maskId} maskUnits="userSpaceOnUse">
              <path d={d} fill="none" stroke="#fff" strokeWidth={width * 4} strokeDasharray={`${shown} ${len + 1}`} />
            </mask>
          </defs>
          <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={`${width * 2.5} ${width * 2.5}`} mask={`url(#${maskId})`} />
        </>
      ) : (
        <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeDasharray={`${shown} ${len + 1}`} />
      )}
      {Array.from({ length: packets }).map((_, i) => {
        const u = (((travel + i / packets) % 1) + 1) % 1;
        const at = u * len;
        if (at > shown || draw < 0.05) return null;
        const p = getPointAtLength(d, at);
        if (!p) return null;
        return (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={width * 3.2} fill={packetColor} opacity={0.18} />
            <circle cx={p.x} cy={p.y} r={width * 1.3} fill={packetColor} />
          </g>
        );
      })}
      {arrow && tip && draw > 0.02 ? (
        <path d={`M ${-width * 3} ${-width * 2.6} L ${width * 1.2} 0 L ${-width * 3} ${width * 2.6} Z`} fill={color} transform={`translate(${tip.x} ${tip.y}) rotate(${(ang * 180) / Math.PI})`} />
      ) : null}
    </g>
  );
};
