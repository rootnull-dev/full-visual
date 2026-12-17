import React from "react";
import { FONT_MONO, FONT_SANS } from "../../themes/fonts";

/** Segmented level meter (vertical). level 0..1; colours shift green→amber→red by segment. */
export const LevelMeter: React.FC<{ level: number; segments?: number; width?: number; height?: number; label?: string; valueLabel?: string; peak?: number }> = ({ level, segments = 18, width = 70, height = 420, label, valueLabel, peak }) => {
  const gap = 5;
  const segH = (height - gap * (segments - 1)) / segments;
  const lit = level * segments;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14 }}>
      {valueLabel ? <div style={{ fontFamily: `"${FONT_SANS}"`, fontWeight: 700, fontSize: 34, color: "#F4F5F7" }}>{valueLabel}</div> : null}
      <div style={{ position: "relative", width, height, padding: 8, borderRadius: 14, background: "rgba(255,255,255,0.04)", border: "1.5px solid rgba(255,255,255,0.1)", boxSizing: "content-box" }}>
        {Array.from({ length: segments }).map((_, i) => {
          const fromBottom = i;
          const on = Math.max(0, Math.min(1, lit - fromBottom));
          const u = fromBottom / segments;
          const col = u > 0.8 ? "#F0605D" : u > 0.6 ? "#F2B24C" : "#56C98B";
          const isPeak = peak !== undefined && Math.floor(peak * segments) === fromBottom;
          return (
            <div
              key={i}
              style={{
                position: "absolute",
                left: 8,
                bottom: 8 + i * (segH + gap),
                width,
                height: segH,
                borderRadius: 4,
                background: col,
                opacity: isPeak ? 0.95 : 0.12 + on * 0.88,
                boxShadow: on > 0.5 ? `0 0 14px ${col}88` : undefined,
              }}
            />
          );
        })}
      </div>
      {label ? <div style={{ fontFamily: `"${FONT_MONO}"`, fontSize: 24, color: "#8C8E97", letterSpacing: "0.06em" }}>{label}</div> : null}
    </div>
  );
};
