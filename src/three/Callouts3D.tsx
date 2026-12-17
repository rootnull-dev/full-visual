/**
 * Labels pinned to 3D anchors, drawn as a crisp 2D overlay (SVG) above the WebGL canvas.
 * Anchors are projected with the same pose function that drives the WebGL camera (camera.ts), so they track exactly.
 *
 * Layout "column" (motion-video-kit quality bar, MIT): labels sit in an evenly spaced column on one side, joined by
 * drawn-on elbow leaders — never scattered, never overlapping. Rows are STABLE: each item owns a slot (its `slot`, else
 * its order among the items on that side), computed from all items whether visible or not, so a label never snaps when
 * another appears or when anchors cross during a camera move. The band is clamped to the Instagram safe area (top 220 px,
 * bottom 330 px). A box never covers its own anchor dot: if it would, it moves above/below the anchor. Dots are drawn
 * last, on top of every box. "free" uses layoutCallouts.
 * Motion: dot pops, leader draws on (smootherstep), then the label fades/slides in.
 */
import React from "react";
import { layoutCallouts } from "../components/three-dimensional/BlenderShot";
import { FONT_MONO, FONT_SANS } from "../themes/fonts";
import { makeCamera, projectPoint, type CamPose, type V3 } from "./camera";
import { EASE3D, clamp01 } from "./timing";

export type Callout3D = {
  anchor: V3;
  label: string;
  sub?: string;
  /** 0..1 visibility progress (drive it from narration events: seg(t, at, 0.6)) */
  k: number;
  side?: "left" | "right";
  color?: string;
  /** fixed row in its column (0 = top); default = order among the items on the same side */
  slot?: number;
  /** pin the label's vertical centre (px); overrides the slot */
  y?: number;
  /** leader route: "elbow" (default: diagonal to a knee, then horizontal), "vertical" (straight up/down from the anchor
   *  into the label — use when the anchor sits above/below its label), "side" (out horizontally past the subject to the
   *  column's outer edge, then vertical — keeps the leader off the object) */
  route?: "elbow" | "vertical" | "side";
};

/** Instagram Reels UI: keep important content out of the top 220 px and the bottom 330 px (1920 px frame). */
export const SAFE_TOP = 220;
export const SAFE_BOTTOM = 330;

export const Callouts3D: React.FC<{
  pose: CamPose;
  width: number;
  height: number;
  items: Callout3D[];
  accent?: string;
  fontSize?: number;
  /** "column": fixed rows in a band. "track": each label rides level with its anchor (exploded views: the label moves
   *  with its layer), then rows are pushed apart in slot order so they never overlap. "free": layoutCallouts. */
  layout?: "column" | "track" | "free";
  /** column x positions (px from the left / right edge) */
  columnInset?: number;
  /** vertical band for the column [top, bottom] in px */
  band?: [number, number];
  /** "chip": boxed label (default). "plain": open type on a hairline, no box — for product/editorial looks. */
  variant?: "chip" | "plain";
  /** label text + box colours (light backgrounds: ink dark, panel light) */
  ink?: string;
  subInk?: string;
  panel?: string;
}> = ({ pose, width, height, items, accent = "#FFB547", fontSize = 38, layout = "column", columnInset = 64, band, variant = "chip", ink = "#F4F4F2", subInk = "#B9BAC2", panel = "rgba(10,10,14,0.86)" }) => {
  const cam = makeCamera(pose, width, height);
  const live = items
    .map((it, i) => ({ it, i, p: projectPoint(pose, it.anchor, width, height, cam) }))
    .filter((x) => x.it.k > 0.001 && x.p.visible);
  const chipH = fontSize + 26;
  const wOf = (s: string) => s.length * fontSize * 0.62 + 36;

  type Placed = { x: number; y: number; w: number; h: number; side: "left" | "right" };
  const boxes = new Map<number, Placed>();
  const sideOf = (it: Callout3D, px: number) => it.side ?? (px > width / 2 ? "right" : "left");
  if (layout === "track") {
    const sTop = (SAFE_TOP / 1920) * height + chipH;
    const sBot = height - (SAFE_BOTTOM / 1920) * height - chipH;
    const all = items.map((it, i) => ({ it, i, p: projectPoint(pose, it.anchor, width, height, cam) }));
    for (const side of ["left", "right"] as const) {
      const group = all
        .filter((g) => (g.it.side ?? sideOf(g.it, g.p.x)) === side)
        .map((g, j) => ({ ...g, slot: g.it.slot ?? j }))
        .sort((a, b) => a.slot - b.slot);
      const minGap = chipH + 14;
      const ys = group.map((g) => Math.max(sTop, Math.min(sBot, g.it.y ?? g.p.y)));
      for (let j = 1; j < ys.length; j++) ys[j] = Math.max(ys[j], ys[j - 1] + minGap);
      for (let j = ys.length - 1; j >= 0; j--) {
        if (ys[j] > sBot) ys[j] = sBot;
        if (j < ys.length - 1) ys[j] = Math.min(ys[j], ys[j + 1] - minGap);
      }
      group.forEach((g, j) => {
        const w = wOf(g.it.label);
        const x = side === "left" ? columnInset : width - columnInset - w;
        boxes.set(g.i, { x, y: ys[j] - chipH / 2, w, h: chipH, side });
      });
    }
  } else if (layout === "column") {
    const sTop = (SAFE_TOP / 1920) * height + chipH;
    const sBot = height - (SAFE_BOTTOM / 1920) * height - chipH;
    const [b0, b1] = band ?? [height * 0.24, height * 0.72];
    const top = Math.max(sTop, b0);
    const bottom = Math.min(sBot, b1);
    // slots from ALL items (visible or not) → stable rows
    const all = items.map((it, i) => ({ it, i, side: it.side ?? sideOf(it, projectPoint(pose, it.anchor, width, height, cam).x) }));
    for (const side of ["left", "right"] as const) {
      const group = all.filter((g) => g.side === side).map((g, j) => ({ ...g, slot: g.it.slot ?? j }));
      if (!group.length) continue;
      const n = Math.max(...group.map((g) => g.slot)) + 1;
      const gap = n > 1 ? Math.min(chipH * 2.6, (bottom - top) / (n - 1)) : 0;
      const y0 = (top + bottom) / 2 - (gap * (n - 1)) / 2;
      for (const g of group) {
        const w = wOf(g.it.label);
        const x = side === "left" ? columnInset : width - columnInset - w;
        const cy = g.it.y ?? y0 + g.slot * gap;
        boxes.set(g.i, { x, y: cy - chipH / 2, w, h: chipH, side });
      }
    }
  } else {
    const placed = layoutCallouts(
      live.map((l) => ({ x: l.p.x, y: l.p.y, side: l.it.side, w: wOf(l.it.label), h: chipH })),
      width,
    );
    live.forEach((l, j) => boxes.set(l.i, placed[j]));
  }
  // never cover the own anchor: push the box clear above/below it
  for (const l of live) {
    const b = boxes.get(l.i);
    if (!b) continue;
    const m = 22;
    if (l.p.x > b.x - m && l.p.x < b.x + b.w + m && l.p.y > b.y - m && l.p.y < b.y + b.h + m) {
      const above = l.p.y - b.h - 46;
      const below = l.p.y + 46;
      b.y = above > (SAFE_TOP / 1920) * height ? above : below;
    }
  }

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {live.map(({ it, i, p }) => {
        const b = boxes.get(i)!;
        const col = it.color ?? accent;
        const k = clamp01(it.k);
        const dot = EASE3D.pop(clamp01(k / 0.25));
        const draw = EASE3D.smoother(clamp01((k - 0.1) / 0.55));
        const lab = EASE3D.enter(clamp01((k - 0.5) / 0.5));
        const ex = b.side === "right" ? b.x : b.x + b.w;
        const ey = b.y + b.h / 2;
        // plain variant: the leader continues under the whole label as its hairline
        const ex2 = variant === "plain" ? (b.side === "right" ? b.x + b.w : b.x) : ex;
        const route = it.route ?? "elbow";
        let path: string;
        let total: number;
        if (route === "vertical") {
          // straight up/down from the anchor into the label (plain: its hairline; chip: its near edge)
          const yEnd = variant === "plain" ? ey : p.y < b.y ? b.y : b.y + b.h;
          const xin = Math.max(b.x + 8, Math.min(b.x + b.w - 8, p.x));
          path = variant === "plain" ? `M ${p.x} ${p.y} L ${xin} ${yEnd} L ${ex2} ${ey}` : `M ${p.x} ${p.y} L ${xin} ${yEnd}`;
          total = Math.hypot(xin - p.x, yEnd - p.y) + (variant === "plain" ? Math.abs(ex2 - xin) : 0);
        } else if (route === "side") {
          // out to the outer edge of the column, down/up, then along the label
          const xo = b.side === "right" ? b.x + b.w : b.x;
          const xEnd = variant === "plain" ? (b.side === "right" ? b.x : b.x + b.w) : ex;
          path = `M ${p.x} ${p.y} L ${xo} ${p.y} L ${xo} ${ey} L ${xEnd} ${ey}`;
          total = Math.abs(xo - p.x) + Math.abs(ey - p.y) + Math.abs(xEnd - xo);
        } else {
          // elbow: horizontal run into the label from a knee above/below the anchor
          const kneeX = b.side === "right" ? Math.min(ex - 28, Math.max(p.x + 40, ex - 120)) : Math.max(ex + 28, Math.min(p.x - 40, ex + 120));
          const seg1 = Math.hypot(kneeX - p.x, ey - p.y);
          const seg2 = Math.abs(ex2 - kneeX);
          total = seg1 + seg2;
          path = `M ${p.x} ${p.y} L ${kneeX} ${ey} L ${ex2} ${ey}`;
        }
        return (
          <g key={i}>
            <path d={path} fill="none" stroke={col} strokeWidth={variant === "plain" ? 2 : 3} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={total} strokeDashoffset={total * (1 - draw)} />
            <g opacity={lab} transform={`translate(${b.x + (b.side === "right" ? 1 : -1) * 16 * (1 - lab)} ${b.y})`}>
              {variant === "chip" ? (
                <>
                  <rect width={b.w} height={b.h} rx={12} fill={panel} stroke={col} strokeOpacity={0.9} strokeWidth={2} />
                  <text x={18} y={b.h / 2 + fontSize * 0.36} fontFamily={FONT_MONO} fontWeight={700} fontSize={fontSize} fill={ink} letterSpacing="0.02em">
                    {it.label}
                  </text>
                </>
              ) : (
                <text x={b.side === "right" ? 6 : b.w - 6} textAnchor={b.side === "right" ? "start" : "end"} y={b.h / 2 - 6} fontFamily={FONT_SANS} fontWeight={700} fontSize={fontSize} fill={ink} letterSpacing="0.01em" style={{ paintOrder: "stroke" }} stroke="rgba(0,0,0,0.55)" strokeWidth={4}>
                  {it.label}
                </text>
              )}
              {it.sub ? (
                <text x={b.side === "right" ? 6 : b.w - 6} textAnchor={b.side === "right" ? "start" : "end"} y={variant === "chip" ? b.h + fontSize * 0.95 : b.h / 2 + fontSize * 0.95} fontFamily={variant === "chip" ? FONT_SANS : FONT_MONO} fontWeight={500} fontSize={fontSize * 0.66} fill={subInk}>
                  {it.sub}
                </text>
              ) : null}
            </g>
          </g>
        );
      })}
      {live.map(({ it, i, p }) => {
        const dot = EASE3D.pop(clamp01(clamp01(it.k) / 0.25));
        const col = it.color ?? accent;
        return (
          <g key={`d${i}`}>
            <circle cx={p.x} cy={p.y} r={18 * dot} fill="none" stroke={col} strokeWidth={2} opacity={0.5 * dot} />
            <circle cx={p.x} cy={p.y} r={9 * dot} fill={col} stroke="rgba(0,0,0,0.65)" strokeWidth={2} />
          </g>
        );
      })}
    </svg>
  );
};
