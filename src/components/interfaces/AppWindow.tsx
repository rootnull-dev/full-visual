import React from "react";
import { FONT_MONO, FONT_SANS } from "../../themes/fonts";

export type AppWindowProps = {
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  /** small status on the right side of the title bar */
  status?: string;
  statusColor?: string;
  tabs?: string[];
  activeTab?: number;
  theme?: "dark" | "light";
  children?: React.ReactNode;
  style?: React.CSSProperties;
};

/**
 * Realistic desktop app window (original chrome): traffic lights, title, optional tabs, content.
 * Use inside an absolutely positioned layer; animate via `style` (scale/translate/opacity).
 */
export const AppWindow: React.FC<AppWindowProps> = ({ x, y, width, height, title, status, statusColor = "#56C98B", tabs, activeTab = 0, theme = "dark", children, style }) => {
  const dark = theme === "dark";
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width,
        height,
        borderRadius: 22,
        background: dark ? "linear-gradient(180deg, #1B1C22 0%, #131419 100%)" : "#F7F7F5",
        border: `1.5px solid ${dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.12)"}`,
        boxShadow: "0 40px 90px rgba(0,0,0,0.55), 0 8px 24px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.06)",
        overflow: "hidden",
        ...style,
      }}
    >
      <div style={{ height: 64, display: "flex", alignItems: "center", padding: "0 24px", borderBottom: `1px solid ${dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.08)"}`, background: dark ? "rgba(255,255,255,0.02)" : "#EFEFEC" }}>
        {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => (
          <div key={c} style={{ width: 17, height: 17, borderRadius: 9, background: c, marginRight: 10, opacity: 0.9 }} />
        ))}
        <div style={{ flex: 1, textAlign: "center", fontFamily: `"${FONT_SANS}"`, fontSize: 24, fontWeight: 500, color: dark ? "#A8AAB2" : "#55565C", marginRight: 60 }}>{title}</div>
        {status ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontFamily: `"${FONT_MONO}"`, fontSize: 19, color: statusColor }}>
            <div style={{ width: 10, height: 10, borderRadius: 5, background: statusColor, boxShadow: `0 0 12px ${statusColor}` }} />
            {status}
          </div>
        ) : null}
      </div>
      {tabs ? (
        <div style={{ display: "flex", gap: 6, padding: "12px 20px 0", borderBottom: `1px solid ${dark ? "rgba(255,255,255,0.07)" : "rgba(0,0,0,0.08)"}` }}>
          {tabs.map((t, i) => (
            <div key={t} style={{ fontFamily: `"${FONT_SANS}"`, fontSize: 21, padding: "10px 18px", borderRadius: "10px 10px 0 0", color: i === activeTab ? (dark ? "#F4F5F7" : "#111") : dark ? "#6F717A" : "#888", background: i === activeTab ? (dark ? "rgba(255,255,255,0.06)" : "#fff") : "transparent" }}>
              {t}
            </div>
          ))}
        </div>
      ) : null}
      <div style={{ position: "relative", width: "100%", height: height - 64 - (tabs ? 56 : 0) }}>{children}</div>
    </div>
  );
};
