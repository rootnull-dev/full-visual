import React from "react";
import { useCurrentFrame } from "remotion";
import { FONT_SANS } from "../../themes/fonts";

export type HandlePosition = "top-left" | "top-right" | "bottom-left" | "bottom-right" | "bottom-center";

/** y (design px, 1920-tall frame) of the centred watermark's text centre: ≈ 87 % of the frame height. */
export const HANDLE_CENTER_Y = 1668;

/**
 * Small persistent brand handle (fades in over the first 12 frames). Stays outside the caption band.
 * Corners: white with a soft shadow. "bottom-center": a quiet grey watermark centred under the content,
 * the same on every frame and readable on dark and light backgrounds (keep scene content above ~1630 px).
 */
export const BrandHandle: React.FC<{ text: string; position: HandlePosition; opacity: number; color?: string; size?: number }> = ({ text, position, opacity, color, size }) => {
  const frame = useCurrentFrame();
  const a = Math.min(1, frame / 12) * opacity;
  if (position === "bottom-center") {
    const fs = size ?? 34;
    return (
      <div
        data-fv-layer="brand-handle"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: HANDLE_CENTER_Y - fs * 0.6,
          textAlign: "center",
          fontFamily: `"${FONT_SANS}"`,
          fontSize: fs,
          fontWeight: 500,
          letterSpacing: "0.005em",
          color: color ?? "#8E8E93",
          opacity: a,
        }}
      >
        {text}
      </div>
    );
  }
  const top = position.startsWith("top");
  const left = position.endsWith("left");
  return (
    <div
      data-fv-layer="brand-handle"
      style={{
        position: "absolute",
        [top ? "top" : "bottom"]: top ? 120 : 60,
        [left ? "left" : "right"]: 64,
        fontFamily: `"${FONT_SANS}"`,
        fontSize: size ?? 30,
        fontWeight: 600,
        letterSpacing: "0.01em",
        color: color ?? "#FFFFFF",
        opacity: a,
        textShadow: "0 2px 10px rgba(0,0,0,0.6)",
      }}
    >
      {text}
    </div>
  );
};
