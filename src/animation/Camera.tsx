import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { EASE } from "./motion";

export type CamKey = { frame: number; zoom: number; x?: number; y?: number; rotate?: number; ease?: "inOut" | "out" | "in" | "linear" };

/** Evaluate camera keys at a frame (keys are in the same frame space as `frame`). */
export function cameraAt(keys: CamKey[], frame: number, w: number, h: number) {
  const base = { zoom: 1, x: w / 2, y: h / 2, rotate: 0 };
  if (!keys.length) return base;
  const norm = keys.map((k) => ({ frame: k.frame, zoom: k.zoom, x: k.x ?? w / 2, y: k.y ?? h / 2, rotate: k.rotate ?? 0, ease: k.ease ?? "inOut" }));
  if (frame <= norm[0].frame) return norm[0];
  const last = norm[norm.length - 1];
  if (frame >= last.frame) return last;
  const i = norm.findIndex((k, j) => frame >= k.frame && frame < norm[j + 1].frame);
  const a = norm[i];
  const b = norm[i + 1];
  const ease = EASE[b.ease === "inOut" ? "inOut" : b.ease === "out" ? "out" : b.ease === "in" ? "in" : "linear"];
  const t = interpolate(frame, [a.frame, b.frame], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  // interpolate zoom in log space so pushes feel linear
  const zoom = Math.exp(Math.log(a.zoom) + (Math.log(b.zoom) - Math.log(a.zoom)) * t);
  return { zoom, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, rotate: a.rotate + (b.rotate - a.rotate) * t };
}

/**
 * 2D camera: keeps the focus point (x,y in design px) centred at the given zoom.
 * Keys use the same frame space as useCurrentFrame() of the wrapping sequence.
 */
export const Camera: React.FC<{ keys: CamKey[]; children: React.ReactNode; designW?: number; designH?: number }> = ({ keys, children, designW = 1080, designH = 1920 }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const c = cameraAt(keys, frame, designW, designH);
  const sx = width / designW;
  const sy = height / designH;
  const tx = (designW / 2 - c.x) * sx;
  const ty = (designH / 2 - c.y) * sy;
  return (
    <AbsoluteFill style={{ transformOrigin: "50% 50%", transform: `scale(${c.zoom}) translate(${tx}px, ${ty}px) rotate(${c.rotate}deg)` }}>
      {children}
    </AbsoluteFill>
  );
};
