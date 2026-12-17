import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import { useEvents, useSceneCtx, withEditable, type EditableValues, type SceneComponent } from "../../storyboard/SceneContext";
import { Stage, type StageTint } from "../backgrounds/Stage";
import { EASE, mix, progress } from "../../animation/motion";
import { FONT_MONO } from "../../themes/fonts";

/**
 * A Blender-rendered shot inside the Remotion timeline.
 *
 * `fv blender <id> --scene <scene>` renders the scene's `props.blender` job (model from the asset library, presets,
 * animation windows pinned to the scene's events) to a transparent PNG sequence; `fv stage` injects `_clip` (where the
 * frames are, plus per-part screen tracks). This component plays the frames by scene-local frame (seek-safe: frame
 * f shows Blender frame f+1, or the nearest earlier proxy frame), over the brand stage, and draws crisp callouts that
 * follow the tracked parts and appear on their narration events. Without a render it shows a labelled placeholder.
 *
 * props: { blender: {...job, see scripts/lib/blender.ts}, callouts?: [{ part, label, sub?, event, side? }], tint, floorGlow }
 */
type Clip = { src: string; frames: number; step: number; quality: string; stale: boolean; ext: string; tracks: Record<string, Array<[number, number]>> };
type Callout = {
  part: string;
  label: string;
  sub?: string;
  event: string;
  /** event id that fades the callout out */
  out?: string;
  side?: "left" | "right";
  /** label offset from the anchor in design px (default ±150, -120) */
  dx?: number;
  dy?: number;
  /** nudge the anchor from the part's centre, design px */
  anchor?: [number, number];
};

/** monospace width estimate (glyph ≈ 0.62 em + 0.04 em tracking) */
const textWidth = (s: string, size: number) => s.length * size * 0.66;

export type CalloutBox = { x: number; y: number; w: number; h: number; side: "left" | "right" };
/**
 * Place label boxes next to their anchors without overlapping each other or leaving the frame: default offset
 * ±150 px sideways (side = the half of the frame the anchor is in) and 120 px up; a box that hits an earlier one moves
 * up (then down) in 12 px steps. Pure and deterministic, so labels never jitter between renders.
 */
export function layoutCallouts(items: Array<{ x: number; y: number; w: number; h: number; side?: "left" | "right"; dx?: number; dy?: number }>, width: number, margin = 48): CalloutBox[] {
  const placed: CalloutBox[] = [];
  const hit = (a: CalloutBox) => placed.some((b) => a.x < b.x + b.w + 12 && b.x < a.x + a.w + 12 && a.y < b.y + b.h + 12 && b.y < a.y + a.h + 12);
  for (const it of items) {
    const side = it.side ?? (it.x > width / 2 ? "right" : "left");
    const dx = it.dx ?? (side === "right" ? 150 : -150);
    const dy = it.dy ?? -120;
    let x = side === "right" ? it.x + dx : it.x + dx - it.w;
    x = Math.max(margin, Math.min(width - margin - it.w, x));
    const y0 = it.y + dy - it.h / 2;
    let box: CalloutBox = { x, y: y0, w: it.w, h: it.h, side };
    for (let step = 1; hit(box) && step < 80; step++) box = { ...box, y: y0 + (step % 2 ? -1 : 1) * Math.ceil(step / 2) * 12 };
    placed.push(box);
  }
  return placed;
}

const pad4 = (n: number) => String(n).padStart(4, "0");

/** Blender frame file to show for a scene-local frame (1-based, snapped to the proxy step, clamped). */
export function clipFrameFor(frame: number, clip: Pick<Clip, "frames" | "step">): number {
  const b = Math.min(clip.frames, Math.max(1, frame + 1));
  const snapped = 1 + Math.floor((b - 1) / clip.step) * clip.step;
  return Math.min(snapped, clip.frames);
}

const FIELDS = {
  tint: { type: "select" as const, label: "Stage tint", default: "black", options: ["black", "neutral", "indigo", "green", "warm"] },
  floorGlow: { type: "number" as const, label: "Floor glow", default: 0.5, min: 0, max: 1, step: 0.05 },
  calloutSize: { type: "number" as const, label: "Callout text size", default: 40, min: 20, max: 60, step: 1 },
};

const BlenderShotImpl: React.FC<{ props: Record<string, unknown>; v: EditableValues<typeof FIELDS> }> = ({ props, v }) => {
  const frame = useCurrentFrame();
  const { project, theme } = useSceneCtx();
  const { at, p } = useEvents();
  const clip = (props._clip ?? null) as Clip | null;
  const callouts = (props.callouts ?? []) as Callout[];
  const accent = theme.color.accent;
  const bf = clip ? clipFrameFor(frame, clip) : 1;
  const target = clip?.tracks?._target?.[bf - 1] ?? [project.width / 2, project.height * 0.42];

  return (
    <Stage tint={v.tint as StageTint} dust={0}>
      {/* soft floor glow under the subject (follows the tracked centre) */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 520px 180px at ${target[0]}px ${target[1] + 430}px, ${accent}${Math.round(v.floorGlow * 40)
            .toString(16)
            .padStart(2, "0")}, transparent 70%)`,
        }}
      />
      {clip ? (
        <Img src={staticFile(`${project.publicDir}/${clip.src}/${pad4(bf)}.${clip.ext}`)} style={{ position: "absolute", left: 0, top: 0, width: project.width, height: project.height }} />
      ) : (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontFamily: `"${FONT_MONO}"`, fontSize: 34, color: "#9a9aa0", textAlign: "center", lineHeight: 1.5, border: "2px dashed #55555c", borderRadius: 16, padding: "36px 48px" }}>
            Blender render pending
            <br />
            <span style={{ fontSize: 26 }}>fv blender {project.id} --scene …</span>
          </div>
        </AbsoluteFill>
      )}
      {clip?.stale ? (
        <div style={{ position: "absolute", left: 40, top: 40, fontFamily: `"${FONT_MONO}"`, fontSize: 24, color: "#FFB020" }}>stale {clip.quality} render</div>
      ) : null}
      <svg width={project.width} height={project.height} style={{ position: "absolute", left: 0, top: 0 }}>
        {(() => {
          const live = callouts
            .map((c) => {
              const track = clip?.tracks?.[c.part];
              if (!track) return null;
              let t: number;
              try {
                t = p(c.event, 14, EASE.out);
              } catch {
                return null;
              }
              const out = c.out ? (frame >= at(c.out) ? 1 - progress(frame, at(c.out), 10) : 1) : 1;
              const [x0, y0] = track[bf - 1] ?? track[track.length - 1];
              const [ox, oy] = c.anchor ?? [0, 0];
              return { c, k: t * out, x: x0 + ox, y: y0 + oy };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);
          const boxes = layoutCallouts(
            live.map((l) => ({ x: l.x, y: l.y, side: l.c.side, dx: l.c.dx, dy: l.c.dy, w: textWidth(l.c.label, v.calloutSize) + 36, h: v.calloutSize + 28 })),
            project.width,
          );
          return live.map(({ c, k, x, y }, i) => {
            if (k <= 0) return null;
            const b = boxes[i];
            const elbowX = b.side === "right" ? b.x : b.x + b.w;
            const ex = mix(x, elbowX, k);
            const ey = mix(y, b.y + b.h / 2, k);
            return (
              <g key={c.part + i} opacity={Math.min(1, k * 1.4)}>
                <circle cx={x} cy={y} r={8 * k} fill={accent} />
                <circle cx={x} cy={y} r={17 * k} fill="none" stroke={accent} strokeWidth={2} opacity={0.55} />
                <line x1={x} y1={y} x2={ex} y2={ey} stroke={accent} strokeWidth={3} />
                <g opacity={progress(k, 0.4, 0.6)} transform={`translate(${b.x} ${b.y})`}>
                  <rect width={b.w} height={b.h} rx={10} fill="rgba(12,12,16,0.88)" stroke={accent} strokeWidth={2} />
                  <text x={18} y={b.h / 2 + v.calloutSize * 0.35} fontFamily={FONT_MONO} fontWeight={700} fontSize={v.calloutSize} fill="#F2F2F0" letterSpacing="0.04em">
                    {c.label}
                  </text>
                </g>
                {c.sub ? (
                  <text x={b.x + 4} y={b.y + b.h + v.calloutSize * 0.9} fontFamily={FONT_MONO} fontSize={v.calloutSize * 0.66} fill="#A8A8AE" opacity={progress(k, 0.5, 0.5)}>
                    {c.sub}
                  </text>
                ) : null}
              </g>
            );
          });
        })()}
      </svg>
    </Stage>
  );
};

export const BlenderShot: SceneComponent = withEditable(FIELDS, BlenderShotImpl);
