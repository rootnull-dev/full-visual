import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { drift, rand } from "../../animation/motion";
import { BrandBackdrop, isLightColor, useBrandLook, useStyleTreatment, withAlpha } from "./BrandLook";

export type StageTint = "neutral" | "indigo" | "green" | "warm" | "black";

const TINTS: Record<StageTint, { top: string; bottom: string; glow: string; grid: string }> = {
  neutral: { top: "#16171D", bottom: "#060609", glow: "rgba(150,160,190,0.10)", grid: "rgba(255,255,255,0.05)" },
  indigo: { top: "#17143A", bottom: "#06050E", glow: "rgba(110,100,230,0.16)", grid: "rgba(150,150,255,0.09)" },
  green: { top: "#0D1E16", bottom: "#020504", glow: "rgba(86,201,139,0.12)", grid: "rgba(120,220,170,0.08)" },
  warm: { top: "#33271D", bottom: "#0A0706", glow: "rgba(255,180,110,0.12)", grid: "rgba(255,220,180,0.05)" },
  black: { top: "#0C0C10", bottom: "#050507", glow: "rgba(255,255,255,0.05)", grid: "rgba(255,255,255,0.04)" },
};

export type StageProps = {
  tint?: StageTint;
  /** perspective floor grid */
  grid?: boolean;
  /** horizon y (px) for the perspective grid */
  horizon?: number;
  /** spotlight centre in px */
  spot?: { x: number; y: number; r?: number };
  dust?: number;
  grain?: number;
  vignette?: number;
  children?: React.ReactNode;
  /** offset for grid scrolling / parallax (px) */
  gridShift?: number;
};

/**
 * Cinematic dark stage: vertical gradient, soft spotlight, optional perspective grid floor,
 * deterministic dust motes, film grain and vignette. Everything is a pure function of the frame.
 */
export const Stage: React.FC<StageProps> = ({ tint = "neutral", grid = false, horizon, spot, dust = 26, grain = 0.06, vignette = 0.75, children, gridShift = 0 }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const t = TINTS[tint];
  const sp = spot ?? { x: width * 0.5, y: height * 0.45, r: width * 0.9 };
  const hz = horizon ?? height * 0.42;
  const brand = useBrandLook();
  const treatment = useStyleTreatment();

  if (treatment !== "none") {
    // a brand drawing style redraws the scene; Production paints the paper underneath, so the stage stays clear
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        {grid ? <PerspectiveGrid width={width} height={height} horizon={hz} color="rgba(255,255,255,0.1)" shift={gridShift + frame * 0.6} /> : null}
        {children}
      </AbsoluteFill>
    );
  }

  if (brand) {
    // brand look: the brand's paper + pattern replaces the scene tint (consistent backdrop across scenes)
    const light = isLightColor(brand.paper);
    return (
      <AbsoluteFill style={{ background: brand.paper, overflow: "hidden" }}>
        <BrandBackdrop look={brand} width={width} height={height} />
        {grid ? <PerspectiveGrid width={width} height={height} horizon={hz} color={withAlpha(brand.ink, 0.12)} shift={gridShift + frame * 0.6} /> : null}
        {children}
        {!light && vignette > 0 ? (
          <AbsoluteFill style={{ background: `radial-gradient(ellipse 85% 70% at 50% 48%, transparent 55%, rgba(0,0,0,${Math.min(vignette, 0.4)}) 100%)`, pointerEvents: "none" }} />
        ) : null}
        {!light && grain > 0 ? <Grain frame={frame} opacity={Math.min(grain, 0.035)} /> : null}
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ background: `linear-gradient(180deg, ${t.top} 0%, ${t.bottom} 100%)`, overflow: "hidden" }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at ${sp.x}px ${sp.y}px, ${t.glow} 0%, transparent ${(sp.r ?? width) * 0.75}px)` }} />
      {grid ? <PerspectiveGrid width={width} height={height} horizon={hz} color={t.grid} shift={gridShift + frame * 0.6} /> : null}
      {dust > 0 ? <Dust count={dust} frame={frame} width={width} height={height} /> : null}
      {children}
      {vignette > 0 ? (
        <AbsoluteFill style={{ background: `radial-gradient(ellipse 85% 70% at 50% 48%, transparent 45%, rgba(0,0,0,${vignette}) 100%)`, pointerEvents: "none" }} />
      ) : null}
      {grain > 0 ? <Grain frame={frame} opacity={grain} /> : null}
    </AbsoluteFill>
  );
};

export const PerspectiveGrid: React.FC<{ width: number; height: number; horizon: number; color: string; shift: number; spacing?: number }> = ({ width, height, horizon, color, shift, spacing = 120 }) => {
  const lines: React.ReactNode[] = [];
  const vpX = width / 2;
  // receding lines toward the vanishing point
  for (let i = -14; i <= 14; i++) {
    const xBottom = vpX + i * spacing * 2.2;
    lines.push(<line key={`v${i}`} x1={vpX + i * 6} y1={horizon} x2={xBottom} y2={height + 200} stroke={color} strokeWidth={1.2} />);
  }
  // horizontal lines spaced by perspective
  const depthCount = 16;
  const phase = (shift % spacing) / spacing;
  for (let k = 0; k < depthCount; k++) {
    const z = k + 1 - phase;
    const y = horizon + (height - horizon) * (1 / (depthCount - z + 1)) ** 0.9 * 1.4;
    if (y < horizon || y > height + 50) continue;
    const a = Math.min(1, (y - horizon) / (height * 0.25));
    lines.push(<line key={`h${k}`} x1={0} x2={width} y1={y} y2={y} stroke={color} strokeWidth={1.2} opacity={a} />);
  }
  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
      <defs>
        <linearGradient id="gridFade" x1="0" x2="0" y1="0" y2="1">
          <stop offset={`${(horizon / height) * 100}%`} stopColor="white" stopOpacity={0} />
          <stop offset={`${((horizon + (height - horizon) * 0.35) / height) * 100}%`} stopColor="white" stopOpacity={1} />
        </linearGradient>
        <mask id="gridMask">
          <rect width={width} height={height} fill="url(#gridFade)" />
        </mask>
      </defs>
      <g mask="url(#gridMask)">{lines}</g>
    </svg>
  );
};

const Dust: React.FC<{ count: number; frame: number; width: number; height: number }> = ({ count, frame, width, height }) => (
  <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
    {Array.from({ length: count }).map((_, i) => {
      const x = rand(i * 3) * width + drift(frame, i * 7, 18, 0.6);
      const y = ((rand(i * 3 + 1) * height - frame * (0.15 + rand(i) * 0.35)) % height + height) % height;
      const r = 0.8 + rand(i * 3 + 2) * 1.8;
      const o = 0.12 + 0.25 * (0.5 + 0.5 * Math.sin(frame * 0.05 + i));
      return <circle key={i} cx={x} cy={y} r={r} fill="white" opacity={o} />;
    })}
  </svg>
);

/** Film grain via deterministic SVG turbulence; seed cycles with the frame (seek-safe). */
export const Grain: React.FC<{ frame: number; opacity: number }> = ({ frame, opacity }) => {
  const { width, height } = useVideoConfig();
  const seed = frame % 12;
  return (
    <svg width={width} height={height} style={{ position: "absolute", inset: 0, opacity, mixBlendMode: "overlay", pointerEvents: "none" }}>
      <filter id={`grain-${seed}`}>
        <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={seed} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width={width} height={height} filter={`url(#grain-${seed})`} />
    </svg>
  );
};
