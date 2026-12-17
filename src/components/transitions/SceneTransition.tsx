import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { Transition } from "../../schemas/storyboard";
import { EASE, progress } from "../../animation/motion";

/**
 * Wraps a scene and applies its enter transition (over `enter.frames` from scene-local 0) and the
 * NEXT scene's exit treatment (over the last `exit.frames` of this scene's extended window).
 * The incoming scene is always rendered above the outgoing one.
 */
export const SceneTransition: React.FC<{
  enter: Transition;
  exit?: Transition;
  /** scene-local frame where the next scene starts (exit begins) */
  exitStart: number;
  children: React.ReactNode;
}> = ({ enter, exit, exitStart, children }) => {
  const frame = useCurrentFrame();
  const { height, width } = useVideoConfig();

  // ENTER
  const e = enter.frames > 0 ? progress(frame, 0, enter.frames, EASE.out) : 1;
  let enterStyle: React.CSSProperties = {};
  switch (enter.type) {
    case "cut":
      break;
    case "crossfade":
      enterStyle = { opacity: e };
      break;
    case "blur":
      enterStyle = { opacity: e, filter: e < 1 ? `blur(${(1 - e) * 24}px)` : undefined, scale: String(1.04 - 0.04 * e) };
      break;
    case "push-up":
      enterStyle = { translate: `0px ${(1 - e) * height}px` };
      break;
    case "push-left":
      enterStyle = { translate: `${(1 - e) * width}px 0px` };
      break;
    case "whip-up": {
      const w = enter.frames > 0 ? progress(frame, 0, enter.frames, EASE.out) : 1;
      enterStyle = { translate: `0px ${(1 - w) * height * 1.05}px`, filter: w < 0.98 ? `blur(${(1 - w) * 18}px)` : undefined };
      break;
    }
    case "zoom-through":
    {
      // linear clock so the outgoing zoom stays visible for the first ~third of the overlap
      const tl = enter.frames > 0 ? Math.min(1, frame / enter.frames) : 1;
      const z = EASE.out(interpolate(tl, [0.25, 1], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
      enterStyle = { opacity: interpolate(tl, [0.25, 0.7], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }), scale: String(0.7 + 0.3 * z), filter: z < 1 ? `blur(${(1 - z) * 18}px)` : undefined };
    }
      break;
    case "iris":
      enterStyle = { clipPath: `circle(${e * Math.hypot(width, height) * 0.6}px at 50% 50%)` };
      break;
  }

  // EXIT (driven by the next scene's transition type)
  let exitStyle: React.CSSProperties = {};
  if (exit && exit.frames > 0 && frame >= exitStart) {
    const x = progress(frame, exitStart, exit.frames, EASE.inOut);
    switch (exit.type) {
      case "blur":
        exitStyle = { filter: `blur(${x * 14}px) brightness(${1 - 0.5 * x})`, scale: String(1 + 0.05 * x) };
        break;
      case "push-up":
        exitStyle = { translate: `0px ${-x * height * 0.35}px`, filter: `brightness(${1 - 0.6 * x})` };
        break;
      case "push-left":
        exitStyle = { translate: `${-x * width * 0.35}px 0px`, filter: `brightness(${1 - 0.6 * x})` };
        break;
      case "whip-up":
        exitStyle = { translate: `0px ${-x * height * 0.25}px`, filter: `blur(${x * 10}px) brightness(${1 - 0.5 * x})` };
        break;
      case "zoom-through":
        {
          // fly INTO the outgoing scene from the first frame (linear clock; the incoming scene covers it by ~70%)
          const z = progress(frame, exitStart, exit.frames, EASE.linear);
          exitStyle = { scale: String(1 + 2.2 * z), filter: `blur(${z * 16}px) brightness(${1 + 0.4 * z})` };
        }
        break;
      case "crossfade":
      case "iris":
      case "cut":
        break;
    }
  }

  return (
    <AbsoluteFill style={{ ...exitStyle }}>
      <AbsoluteFill style={{ ...enterStyle }}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};
