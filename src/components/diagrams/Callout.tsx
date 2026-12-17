import React from "react";
import { EASE } from "../../animation/motion";
import { FONT_MONO, FONT_SANS } from "../../themes/fonts";

export type CalloutProps = {
  /** anchor point on the object (px in parent SVG space) */
  ax: number;
  ay: number;
  /** label position (start of text) */
  lx: number;
  ly: number;
  title: string;
  subtitle?: string;
  /** 0..1 reveal progress */
  t: number;
  color?: string;
  align?: "left" | "right";
  titleSize?: number;
};

/**
 * Technical annotation: anchor dot pops, elbow leader line draws, label wipes in.
 * Render inside an <svg>. Progress `t` is usually `p("event", 14)` from useEvents().
 */
export const Callout: React.FC<CalloutProps> = ({ ax, ay, lx, ly, title, subtitle, t, color = "#56C98B", align = "left", titleSize = 34 }) => {
  const dotT = EASE.backOut(Math.min(1, t * 3));
  const lineT = Math.max(0, Math.min(1, (t - 0.15) / 0.45));
  const textT = Math.max(0, Math.min(1, (t - 0.45) / 0.55));
  const elbowX = lx + (align === "left" ? -18 : 18);
  const seg1 = Math.hypot(elbowX - ax, ly - ay);
  const seg2 = Math.abs(lx - elbowX);
  const total = seg1 + seg2;
  const drawn = total * lineT;
  const anchor = align === "left" ? "start" : "end";
  const textW = Math.max(title.length * titleSize * 0.62, (subtitle?.length ?? 0) * 25 * 0.64) + 24; // generous: mask only, text is not scaled
  return (
    <g>
      <path d={`M ${ax} ${ay} L ${elbowX} ${ly} L ${lx} ${ly}`} fill="none" stroke={color} strokeWidth={2.5} strokeDasharray={`${drawn} ${total}`} opacity={0.9} />
      <circle cx={ax} cy={ay} r={12 * dotT} fill={color} opacity={0.25} />
      <circle cx={ax} cy={ay} r={5.5 * dotT} fill={color} />
      <clipPath id={`callout-clip-${ax}-${ay}`}>
        <rect x={align === "left" ? lx + 6 : lx - 6 - textW * textT} y={ly - titleSize - 10} width={textW * textT} height={titleSize + 60} />
      </clipPath>
      <g clipPath={`url(#callout-clip-${ax}-${ay})`} opacity={Math.min(1, textT * 2)}>
        <text x={align === "left" ? lx + 10 : lx - 10} y={ly - 8} textAnchor={anchor} fill="#F4F5F7" style={{ fontFamily: `"${FONT_SANS}"`, fontWeight: 700, fontSize: titleSize }}>
          {title}
        </text>
        {subtitle ? (
          <text x={align === "left" ? lx + 10 : lx - 10} y={ly + 30} textAnchor={anchor} fill="#9A9BA3" style={{ fontFamily: `"${FONT_MONO}"`, fontSize: 25, letterSpacing: "0.02em" }}>
            {subtitle}
          </text>
        ) : null}
      </g>
    </g>
  );
};
