import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { SceneComponent } from "../storyboard/SceneContext";
import { Stage, type StageTint } from "../components/backgrounds/Stage";
import { ExplodedStack } from "../components/objects/ExplodedStack";
import { BlenderShot } from "../components/three-dimensional/BlenderShot";
import { useSceneCtx } from "../storyboard/SceneContext";
import { EASE, progress } from "../animation/motion";

/** Plain cinematic stage. props: { tint, grid } */
const StageScene: SceneComponent = ({ props }) => (
  <Stage tint={(props.tint as StageTint) ?? "black"} grid={Boolean(props.grid)} dust={(props.dust as number) ?? 18} />
);

/** Solid colour card (for tests/fixtures). props: { color } */
const Solid: SceneComponent = ({ props }) => <AbsoluteFill style={{ backgroundColor: (props.color as string) ?? "#08080C" }} />;

StageScene.editable = {
  tint: { type: "select", label: "Tint", default: "black", options: ["black", "neutral", "indigo", "green", "warm"] },
  grid: { type: "boolean", label: "Grid", default: false },
  dust: { type: "number", label: "Dust particles", default: 18, min: 0, max: 80, step: 1 },
};
Solid.editable = { color: { type: "color", label: "Colour", default: "#08080C" } };

/**
 * Neutral sample object for brand/style previews: an isometric exploded stack on the stage (reuses ExplodedStack).
 * props: { tint } — colours come from the theme, so brand palettes and drawing styles show on a real object.
 */
const BrandSample: SceneComponent = ({ props }) => {
  const frame = useCurrentFrame();
  const { theme } = useSceneCtx();
  const t = progress(frame, 20, 40, EASE.inOut);
  return (
    <Stage tint={(props.tint as StageTint) ?? "indigo"} dust={10}>
      <ExplodedStack
        cx={540}
        cy={1270}
        w={380}
        d={380}
        explode={t}
        labels={progress(frame, 50, 30)}
        accent={theme.color.accent}
        layers={[
          { label: "BASE", sub: "plate", color: "#3A3F4B", pattern: "grid" },
          { label: "CIRCUIT", sub: "row × column", color: "#2C6E58", pattern: "traces" },
          { label: "SWITCH", sub: "contact", color: theme.color.accent, pattern: "chip" },
          { label: "CAP", sub: "you press this", color: "#D9DCE3" },
        ]}
      />
    </Stage>
  );
};
BrandSample.editable = { tint: { type: "select", label: "Tint", default: "indigo", options: ["black", "neutral", "indigo", "green", "warm"] } };

export const GENERIC_SCENES: Record<string, SceneComponent> = {
  Stage: StageScene,
  BrandSample,
  Solid,
  BlenderShot,
};
