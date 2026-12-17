import React from "react";
import { Img, staticFile, useCurrentFrame } from "remotion";
import type { ResolvedScene } from "../../storyboard/timeline";
import { EASE } from "../../animation/motion";
import { FONT_MONO, FONT_SANS } from "../../themes/fonts";

type O = ResolvedScene["overlays"][number];

/** Resolve an overlay image path: `assets/x.png` → the project's staged assets; other paths are public/ paths. */
const srcFor = (src: string, publicDir: string) => (/^https?:\/\//.test(src) ? src : src.startsWith("assets/") ? staticFile(`${publicDir}/${src}`) : staticFile(src));

/**
 * Workspace-editable overlays for one scene. `frame` is scene-local (inside the scene Sequence); overlay frames are
 * absolute, so `sceneStart` converts them.
 */
export const SceneOverlays: React.FC<{ overlays: O[]; sceneStart: number; publicDir: string }> = ({ overlays, sceneStart, publicDir }) => {
  const frame = useCurrentFrame() + sceneStart;
  return (
    <>
      {overlays.map((o) => {
        if (frame < o.startFrame || frame >= o.endFrame) return null;
        const tIn = o.enter === "none" ? 1 : EASE.out(Math.min(1, (frame - o.startFrame) / o.enterFrames));
        const tOut = o.exit === "fade" ? Math.min(1, (o.endFrame - frame) / 6) : 1;
        const opacity = (o.enter === "type" ? 1 : tIn) * tOut;
        const translateY = o.enter === "slide-up" ? (1 - tIn) * 40 : 0;
        const scale = o.enter === "pop" ? 0.7 + 0.3 * EASE.backOut(tIn) : 1;
        const text = o.enter === "type" && o.text ? o.text.slice(0, Math.round(o.text.length * tIn)) : o.text;
        const anchorX = o.align === "center" ? "-50%" : o.align === "right" ? "-100%" : "0";
        const base: React.CSSProperties = {
          position: "absolute",
          left: o.x,
          top: o.y,
          width: o.w,
          height: o.h,
          opacity,
          transform: `translate(${anchorX}, 0) translateY(${translateY}px) scale(${scale})`,
          transformOrigin: o.align === "center" ? "50% 50%" : o.align === "right" ? "100% 50%" : "0% 50%",
        };
        const font = o.font === "mono" ? FONT_MONO : FONT_SANS;
        if (o.type === "image") return <Img key={o.id} src={srcFor(o.src!, publicDir)} style={{ ...base, objectFit: "contain", borderRadius: o.radius }} />;
        if (o.type === "box") return <div key={o.id} style={{ ...base, background: o.bg ?? "rgba(255,255,255,0.08)", border: `2px solid ${o.color}`, borderRadius: o.radius }} />;
        if (o.type === "chip")
          return (
            <div
              key={o.id}
              style={{
                ...base,
                display: "flex",
                alignItems: "center",
                gap: o.size * 0.4,
                padding: `${o.size * 0.4}px ${o.size * 0.7}px`,
                borderRadius: 999,
                background: o.bg ?? "rgba(12,13,18,0.88)",
                border: `1.5px solid ${o.color}88`,
                boxShadow: `0 10px 30px rgba(0,0,0,0.45), 0 0 24px ${o.color}33`,
                fontFamily: `"${font}"`,
                fontSize: o.size,
                fontWeight: o.weight,
                color: o.color,
                whiteSpace: "nowrap",
                letterSpacing: "0.04em",
              }}
            >
              <div style={{ width: o.size * 0.42, height: o.size * 0.42, borderRadius: 99, background: o.color, boxShadow: `0 0 12px ${o.color}` }} />
              {text}
            </div>
          );
        return (
          <div
            key={o.id}
            style={{
              ...base,
              fontFamily: `"${font}"`,
              fontSize: o.size,
              fontWeight: o.weight,
              color: o.color,
              textAlign: o.align,
              lineHeight: 1.12,
              whiteSpace: o.w ? "pre-wrap" : "pre",
              background: o.bg,
              padding: o.bg ? `${o.size * 0.25}px ${o.size * 0.4}px` : undefined,
              borderRadius: o.bg ? o.radius : undefined,
              textShadow: o.bg ? undefined : "0 4px 24px rgba(0,0,0,0.55)",
            }}
          >
            {text}
          </div>
        );
      })}
    </>
  );
};
