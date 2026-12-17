import React from "react";
import { Img, staticFile } from "remotion";
import type { Character } from "../../schemas/character";
import type { Pose } from "./Presenter";

export type SpriteState = {
  from: Exclude<Pose, "hidden">;
  to: Exclude<Pose, "hidden">;
  /** 0..1 cross-fade progress from -> to */
  t: number;
  /** 0..1 speech energy from aligned words */
  mouth: number;
  frame: number;
  fps: number;
};

/**
 * Pre-drawn sprite presenter (character sheet cut by tools/python/cut_sprites.py). Poses cross-fade with a small
 * scale pop; secondary motion (breathing, idle sway, a speech bob driven by the narration) keeps the still art alive.
 * All motion is a pure function of the frame. Expressions are baked into each pose image.
 */
export const SpritePresenter: React.FC<{ sprite: Character & { dir: string }; width: number; side: "left" | "right"; state: SpriteState }> = ({
  sprite,
  width,
  side,
  state,
}) => {
  // Sprite art faces the viewer, so the figure is not mirrored per side; only a pose whose gesture points away from
  // the content (the screen centre) is flipped, and never one with baked-in text.
  const toward = side === "right" ? "left" : "right";
  const mirrorPose = (p: Exclude<Pose, "hidden">) => {
    const d = sprite.poses[p];
    return !!d?.gesture && d.gesture !== toward && !d.textBaked;
  };
  const height = (width * sprite.height) / sprite.width;
  const { frame, fps, t, mouth } = state;
  const sec = frame / fps;
  const breathe = 1 + 0.007 * Math.sin((sec / 3.4) * Math.PI * 2);
  const sway = 0.55 * Math.sin((sec / 5.3) * Math.PI * 2);
  const talkBob = -mouth * width * 0.006;
  const talkTilt = mouth * 0.6 * Math.sin(sec * 2.1);
  const pop = t < 1 ? Math.sin(t * Math.PI) * 0.035 : 0;
  const lift = t < 1 ? -Math.sin(t * Math.PI) * width * 0.012 : 0;
  const ease = t * t * (3 - 2 * t);
  const src = (p: Exclude<Pose, "hidden">) => staticFile(`${sprite.dir}/${(sprite.poses[p] ?? sprite.poses.idle)!.file}`);
  const layer = (p: Exclude<Pose, "hidden">, opacity: number) => (
    <Img
      key={p}
      src={src(p)}
      style={{ position: "absolute", left: 0, top: 0, width, height, opacity, transform: mirrorPose(p) ? "scaleX(-1)" : undefined }}
    />
  );
  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        transformOrigin: "50% 100%",
        transform: `translateY(${talkBob + lift}px) rotate(${sway + talkTilt}deg) scale(${(1 + pop) * (1 + (breathe - 1) * 0.5)}, ${(1 + pop) * breathe})`,
      }}
    >
      {state.from !== state.to && ease < 1 ? layer(state.from, 1 - ease) : null}
      {layer(state.to, state.from !== state.to ? ease : 1)}
    </div>
  );
};
