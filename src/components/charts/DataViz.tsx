import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { EASE, rand } from "../../animation/motion";
import { FONT_MONO, FONT_SANS } from "../../themes/fonts";

/** Value at a frame from keyframes [{frame, value}] with ease-out between keys (counters that land on words). */
export function valueAt(keys: Array<{ frame: number; value: number }>, frame: number): number {
  if (!keys.length) return 0;
  if (frame <= keys[0].frame) return keys[0].value;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (frame < b.frame) return interpolate(frame, [a.frame, b.frame], [a.value, b.value], { easing: EASE.out, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  }
  return keys[keys.length - 1].value;
}

/**
 * Live readout under/over an object (technique `live-readout-numbers`): a number that drops/rises on cue,
 * turning `alertColor` below `alertBelow`. Use one per sensor to make an invisible quantity measurable.
 */
export const LiveReadout: React.FC<{ x: number; y: number; keys: Array<{ frame: number; value: number }>; unit?: string; label?: string; alertBelow?: number; color?: string; alertColor?: string; size?: number; decimals?: number }> = ({
  x,
  y,
  keys,
  unit = "",
  label,
  alertBelow,
  color = "#E9ECF2",
  alertColor = "#FF6B5E",
  size = 40,
  decimals = 0,
}) => {
  const frame = useCurrentFrame();
  const v = valueAt(keys, frame);
  const alert = alertBelow !== undefined && v < alertBelow;
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: "translateX(-50%)", textAlign: "center", fontFamily: FONT_MONO, color: alert ? alertColor : color }}>
      <div style={{ fontSize: size, fontWeight: 700, fontVariantNumeric: "tabular-nums", textShadow: alert ? `0 0 18px ${alertColor}` : undefined }}>
        {v.toFixed(decimals)}
        <span style={{ fontSize: size * 0.5, opacity: 0.6 }}>{unit}</span>
      </div>
      {label ? <div style={{ fontSize: size * 0.42, opacity: 0.55, letterSpacing: "0.06em" }}>{label}</div> : null}
    </div>
  );
};

/**
 * Small-multiples tile grid (techniques `small-multiples-grid`, `grid-fill-construct`, `shrink-to-tile-grid`):
 * tiles fill in order as `t` 0→1; `state(i)` colours each tile; a counter reports the share of "fail" tiles shown.
 */
export const TileGrid: React.FC<{
  x: number;
  y: number;
  w: number;
  cols: number;
  rows: number;
  t: number;
  state?: (i: number) => "ok" | "fail" | "neutral";
  colors?: { ok: string; fail: string; neutral: string };
  counterLabel?: string;
  highlight?: number | null;
  gap?: number;
}> = ({ x, y, w, cols, rows, t, state = () => "neutral", colors = { ok: "#3FB37F", fail: "#E5534B", neutral: "#3A3F4B" }, counterLabel = "stuck", highlight = null, gap = 6 }) => {
  const n = cols * rows;
  const size = (w - gap * (cols - 1)) / cols;
  const shown = Math.round(n * Math.max(0, Math.min(1, t)));
  let fails = 0;
  for (let i = 0; i < shown; i++) if (state(i) === "fail") fails++;
  const pct = shown ? Math.round((fails / shown) * 100) : 0;
  const h = rows * size + (rows - 1) * gap;
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      {Array.from({ length: n }, (_, i) => {
        const cx = x + (i % cols) * (size + gap);
        const cy = y + Math.floor(i / cols) * (size + gap);
        const k = Math.max(0, Math.min(1, (t * n - i) / 3));
        if (k <= 0) return <rect key={i} x={cx} y={cy} width={size} height={size} rx={3} fill="rgba(255,255,255,0.04)" />;
        const s = state(i);
        const sc = 0.6 + 0.4 * EASE.backOut(k);
        return (
          <rect key={i} x={cx + (size * (1 - sc)) / 2} y={cy + (size * (1 - sc)) / 2} width={size * sc} height={size * sc} rx={3} fill={colors[s]} opacity={0.35 + 0.65 * k} stroke={highlight === i ? "white" : undefined} strokeWidth={highlight === i ? 4 : 0} />
        );
      })}
      {counterLabel ? (
        <g transform={`translate(${x + w}, ${y + h + 28})`}>
          <text textAnchor="end" y={62} fill={colors.fail} style={{ fontFamily: FONT_SANS, fontSize: 76, fontWeight: 800 }}>
            {pct}%
          </text>
          <text textAnchor="end" y={100} fill="rgba(255,255,255,0.7)" style={{ fontFamily: FONT_MONO, fontSize: 24 }}>
            {`${counterLabel} · ${fails} of ${shown}`}
          </text>
        </g>
      ) : null}
    </svg>
  );
};

/** Deterministic helper: mark ~`share` of tiles as failures in a stable pseudo-random pattern. */
export const shareState = (share: number, seed = 9) => (i: number) => (rand(seed * 101 + i) < share ? "fail" : "ok") as "ok" | "fail";

/**
 * Isometric skyscraper bars (techniques `iso-skyscraper-bars`, `axis-rescale-overshoot`): bars grow with `t`;
 * while `rescale` is 0 the axis max is `maxBefore` so a huge value overshoots the frame top, then `rescale` 0→1
 * animates the axis to `maxAfter` and every bar settles to scale — the order-of-magnitude gap becomes physical.
 */
export const IsoBars: React.FC<{
  bars: Array<{ label: string; value: number; color: string; unit?: string }>;
  baseY: number;
  x0?: number;
  spacing?: number;
  axisH?: number;
  t: number;
  maxBefore: number;
  maxAfter: number;
  rescale: number;
  barW?: number;
}> = ({ bars, baseY, x0 = 260, spacing = 300, axisH = 900, t, maxBefore, maxAfter, rescale, barW = 150 }) => {
  const r = EASE.inOut(Math.max(0, Math.min(1, rescale)));
  const max = Math.exp(Math.log(maxBefore) + (Math.log(maxAfter) - Math.log(maxBefore)) * r);
  const depth = barW * 0.45;
  const ticks = 5;
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <line x1={x0 - 120} x2={x0 - 120} y1={baseY} y2={baseY - axisH} stroke="rgba(255,255,255,0.3)" strokeWidth={2} />
      {Array.from({ length: ticks + 1 }, (_, k) => {
        const yy = baseY - (axisH * k) / ticks;
        return (
          <g key={k}>
            <line x1={x0 - 128} x2={x0 - 112} y1={yy} y2={yy} stroke="rgba(255,255,255,0.4)" strokeWidth={2} />
            <text x={x0 - 140} y={yy + 8} textAnchor="end" fill="rgba(255,255,255,0.55)" style={{ fontFamily: FONT_MONO, fontSize: 22 }}>
              {Math.round((max * k) / ticks).toLocaleString("en-US")}
            </text>
          </g>
        );
      })}
      <line x1={x0 - 140} x2={x0 + spacing * bars.length} y1={baseY} y2={baseY} stroke="rgba(255,255,255,0.3)" strokeWidth={2} />
      {bars.map((b, i) => {
        const grow = EASE.out(Math.max(0, Math.min(1, t * 1.3 - i * 0.15)));
        const val = b.value * grow;
        const hpx = (val / max) * axisH;
        const x = x0 + i * spacing;
        const top = baseY - hpx;
        const front = `${x},${baseY} ${x + barW},${baseY} ${x + barW},${top} ${x},${top}`;
        const side = `${x + barW},${baseY} ${x + barW + depth},${baseY - depth * 0.55} ${x + barW + depth},${top - depth * 0.55} ${x + barW},${top}`;
        const lid = `${x},${top} ${x + barW},${top} ${x + barW + depth},${top - depth * 0.55} ${x + depth},${top - depth * 0.55}`;
        const floors = Math.floor(hpx / 34);
        const labelY = Math.max(top - depth * 0.55 - 24, 360); // keep clear of the caption/title band when the bar overshoots
        return (
          <g key={i}>
            <polygon points={side} fill={b.color} opacity={0.55} />
            <polygon points={front} fill={b.color} />
            {Array.from({ length: Math.min(floors, 120) }, (_, f) => (
              <line key={f} x1={x + 10} x2={x + barW - 10} y1={baseY - 17 - f * 34} y2={baseY - 17 - f * 34} stroke="rgba(0,0,0,0.25)" strokeWidth={6} strokeDasharray="14 8" />
            ))}
            <polygon points={lid} fill="white" opacity={0.25} />
            <text x={x + barW / 2} y={labelY} textAnchor="middle" fill="white" style={{ fontFamily: FONT_SANS, fontSize: 40, fontWeight: 800 }}>
              {`${Math.round(val).toLocaleString("en-US")}${b.unit ?? ""}`}
            </text>
            <text x={x + barW / 2} y={baseY + 42} textAnchor="middle" fill="rgba(255,255,255,0.7)" style={{ fontFamily: FONT_MONO, fontSize: 22 }}>
              {b.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/**
 * Stamp slam (technique `stamp-slam`): a bordered verdict lands with overshoot, tilt and a short shake.
 * `t` = frames since the cue word / duration (use p("verdict", 12)).
 */
export const StampSlam: React.FC<{ text: string; x?: number; y?: number; t: number; color?: string; rotate?: number; size?: number }> = ({ text, x = 540, y = 960, t, color = "#FF5A4E", rotate = -8, size = 92 }) => {
  const frame = useCurrentFrame();
  if (t <= 0) return null;
  const k = Math.min(1, t);
  const scale = interpolate(k, [0, 0.35, 0.55, 1], [2.4, 0.94, 1.03, 1]);
  const shake = k > 0.3 && k < 0.7 ? Math.sin(frame * 2.7) * 6 * (0.7 - k) : 0;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(-50%, -50%) translate(${shake}px, ${shake * 0.6}px) rotate(${rotate}deg) scale(${scale})`,
        opacity: Math.min(1, k * 4),
        border: `${size * 0.07}px solid ${color}`,
        outline: `${size * 0.025}px solid ${color}`,
        outlineOffset: size * 0.06,
        borderRadius: size * 0.12,
        padding: `${size * 0.08}px ${size * 0.3}px`,
        color,
        fontFamily: FONT_SANS,
        fontWeight: 900,
        fontSize: size,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        background: "rgba(10,10,14,0.35)",
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </div>
  );
};

/**
 * Honesty micro-note (techniques `honesty-footnote`, `spec-citation-microtext`): tiny "illustration / values
 * illustrative / source" text. Keep it inside the safe area and away from captions and the presenter.
 */
export const MicroNote: React.FC<{ text: string; corner?: "bottom-left" | "bottom-right" | "top-left" | "top-right"; y?: number; opacity?: number }> = ({ text, corner = "bottom-left", y, opacity = 0.55 }) => {
  const right = corner.endsWith("right");
  const top = corner.startsWith("top");
  return (
    <div
      style={{
        position: "absolute",
        [right ? "right" : "left"]: 88,
        [top ? "top" : "bottom"]: y ?? (top ? 300 : 330),
        maxWidth: 520,
        textAlign: right ? "right" : "left",
        fontFamily: FONT_MONO,
        fontSize: 22,
        lineHeight: 1.35,
        color: `rgba(255,255,255,${opacity})`,
      }}
    >
      {text}
    </div>
  );
};
