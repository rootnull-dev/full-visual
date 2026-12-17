import React from "react";
import {
  AbsoluteFill,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { Word } from "../../schemas/words";
import type { ResolvedProject } from "../../storyboard/timeline";
import { EASE, progress, rand } from "../../animation/motion";
import {
  blinkAt,
  PresenterFigure,
  type Expression,
  type Pose,
} from "./Presenter";
import { SpritePresenter } from "./SpritePresenter";

/** Mouth openness from aligned words: open while a word is spoken, syllable-like pulses. */
export function mouthAt(words: Word[], frame: number, fps: number): number {
  const t = frame / fps;
  const w = words.find((x) => t >= x.start - 0.02 && t <= x.end);
  if (!w) return 0;
  const vowels = Math.max(
    1,
    (w.word.toLowerCase().match(/[aeiouy]+/g) ?? []).length,
  );
  const local = (t - w.start) / Math.max(0.05, w.end - w.start);
  const pulse = Math.abs(Math.sin(local * Math.PI * vowels));
  return 0.25 + 0.75 * pulse * (0.7 + 0.3 * rand(w.id));
}

/**
 * Persistent presenter overlay driven by storyboard presenter keys. Moves between corners with a
 * slide, blends poses over 9 frames, talks with the narration, blinks deterministically.
 */
export const PresenterTrack: React.FC<{
  presenter: NonNullable<ResolvedProject["presenter"]>;
  words: Word[];
}> = ({ presenter, words }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const keys = presenter.keys.length
    ? presenter.keys
    : [{ frame: 0, pose: "idle" as Pose }];
  const idx = Math.max(
    0,
    keys.findLastIndex((k) => k.frame <= frame),
  );
  const cur = keys[idx];
  const prev = keys[Math.max(0, idx - 1)];
  const BLEND = presenter.sprite ? 6 : 9;

  // visibility: "hidden" pose slides the presenter out
  const curHidden = cur.pose === "hidden";
  const prevHidden = prev.pose === "hidden" || (idx === 0 && cur.frame > 0);
  const inT = progress(frame, cur.frame, 14, EASE.out);
  // a first key that is "hidden" means "not shown from the start" (nothing to slide out of)
  let visible = curHidden
    ? idx === 0
      ? 0
      : 1 - progress(frame, cur.frame, 10, EASE.in)
    : prevHidden || idx === 0
      ? inT
      : 1;
  if (frame < keys[0].frame) visible = 0;
  if (visible <= 0.001) return null;

  const side = (k: (typeof keys)[number]) => k.side ?? presenter.side;
  const curSide = side(cur);
  const prevSide = side(prev);
  const sideT =
    curSide !== prevSide ? progress(frame, cur.frame, 16, EASE.inOut) : 1;

  const sprite = presenter.sprite;
  // sprite: head centred in the image; figure bottom sits on the frame edge. vector: legacy Nova layout.
  const size = sprite
    ? Math.min(width, height) * 0.8
    : Math.min(width, height) * 0.46;
  const figH = sprite
    ? (size * sprite.height) / sprite.width / 0.9
    : (size * 760) / 600;
  const xFor = sprite
    ? (s: "left" | "right") =>
        s === "left" ? width * 0.2 - size / 2 : width * 0.8 - size / 2
    : (s: "left" | "right") =>
        s === "left" ? -size * 0.08 : width - size * 0.92;
  // when switching sides, slide down out and up in
  const switching = curSide !== prevSide && sideT < 1;
  const x = switching
    ? sideT < 0.5
      ? xFor(prevSide)
      : xFor(curSide)
    : xFor(curSide);
  const dip = switching ? Math.sin(sideT * Math.PI) * figH * 0.9 : 0;
  const y = height - figH * 0.9 + (1 - visible) * figH + dip;

  const fromPose = (prev.pose === "hidden" ? "idle" : prev.pose) as Exclude<
    Pose,
    "hidden"
  >;
  const toPose = (cur.pose === "hidden" ? fromPose : cur.pose) as Exclude<
    Pose,
    "hidden"
  >;
  const t =
    idx === 0
      ? 1
      : interpolate(frame, [cur.frame, cur.frame + BLEND], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
  const expression: Expression = cur.expression ?? "smile";
  const mirror =
    (switching ? (sideT < 0.5 ? prevSide : curSide) : curSide) === "left";

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }} data-fv-layer="presenter">
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          width: size,
          height: figH,
          filter: "drop-shadow(0 30px 40px rgba(0,0,0,0.55))",
        }}
      >
        {sprite ? (
          <SpritePresenter
            sprite={sprite}
            width={size}
            side={mirror ? "left" : "right"}
            state={{
              from: fromPose,
              to: toPose,
              t,
              mouth: mouthAt(words, frame, fps),
              frame,
              fps,
            }}
          />
        ) : (
          <PresenterFigure
            size={size}
            mirror={mirror}
            state={{
              from: fromPose,
              to: toPose,
              t,
              expression,
              mouth: mouthAt(words, frame, fps),
              blink: blinkAt(frame, fps),
              frame,
              cardText: cur.cardText,
            }}
          />
        )}
      </div>
    </AbsoluteFill>
  );
};
