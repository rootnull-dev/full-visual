// Shared look for the visual benchmark scenes (silent, 6 s each, 1080x1920).
import React from "react";
import { FONT_MONO, FONT_SANS } from "../../../src/themes/fonts";

export const INK = "#F2F2F0";
export const MUTED = "#8E8F96";
export const LIME = "#C6F432"; // brand accent (Qwiklo)
export const CYAN = "#5FD4FF";
export const AMBER = "#FFB547";
export const RED = "#FF5A4E";

export const BG_GRAPHITE = { top: "#202127", bottom: "#07070A", glow: { color: "rgba(120,130,160,0.22)", x: 0.5, y: 0.5, r: 0.75 } };

/** Small benchmark tag, top-left, inside the 9:16 safe area. Information, not decoration: number + what is shown.
 *  Three treatments so the set doesn't share one header: "mono" (number — dash — caps), "sans" (editorial: large title +
 *  small mono number), "pill" (filled tag + title, for light/diagram looks). */
export const Kicker: React.FC<{ n: string; text: string; opacity?: number; color?: string; ink?: string; look?: "mono" | "sans" | "pill"; title?: string }> = ({
  n,
  text,
  opacity = 1,
  color = LIME,
  ink = INK,
  look = "mono",
  title,
}) => {
  const base: React.CSSProperties = { position: "absolute", left: 64, right: 64, top: 236, opacity }; // below the 220 px UI zone
  if (look === "sans")
    return (
      <div style={base}>
        <div style={{ fontFamily: `"${FONT_MONO}"`, fontSize: 24, letterSpacing: "0.12em", color, fontWeight: 700 }}>
          {n} · {text}
        </div>
        {title ? <div style={{ fontFamily: `"${FONT_SANS}"`, fontSize: 54, fontWeight: 700, color: ink, letterSpacing: "-0.01em", marginTop: 6 }}>{title}</div> : null}
      </div>
    );
  if (look === "pill")
    return (
      <div style={{ ...base, display: "flex", gap: 16, alignItems: "center", fontFamily: `"${FONT_SANS}"`, fontSize: 34, fontWeight: 700, color: ink }}>
        <span style={{ background: color, color: "#fff", borderRadius: 999, padding: "4px 16px", fontFamily: `"${FONT_MONO}"`, fontSize: 24 }}>{n}</span>
        <span>{title ?? text}</span>
      </div>
    );
  return (
    <div style={{ ...base, right: undefined, fontFamily: `"${FONT_MONO}"`, fontSize: 30, fontWeight: 700, letterSpacing: "0.08em", color: ink, display: "flex", gap: 18, alignItems: "center" }}>
      <span style={{ color }}>{n}</span>
      <span style={{ width: 36, height: 3, background: color, display: "inline-block" }} />
      <span>{text}</span>
    </div>
  );
};
