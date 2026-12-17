import React from "react";
import { interpolate } from "remotion";
import { EASE, rand } from "../../animation/motion";

/**
 * "Nova" — the framework's ORIGINAL recurring presenter (not derived from any reference artwork).
 * A layered SVG rig: torso, neck, head (hair back/front, face, brows, eyes with blink, glasses,
 * nose, mouth visemes) and two 2-segment arms whose angles are interpolated between poses, so
 * gestures move instead of popping. Pure function of props → deterministic and seek-safe.
 */

export type Pose = "idle" | "wave" | "point-up" | "point-side" | "open-palm" | "shrug" | "think" | "hold-card" | "hidden";
export type Expression = "neutral" | "smile" | "surprised" | "skeptical" | "excited";
export type HandShape = "rest" | "point" | "open" | "palm-up" | "hold";

type ArmPose = { shoulder: number; elbow: number; wrist: number; hand: HandShape };
type PoseDef = { right: ArmPose; left: ArmPose; headTilt: number; lean: number };

/** Arm angles in degrees. 0 = arm hanging straight down; positive rotates outward/up. */
export const POSES: Record<Exclude<Pose, "hidden">, PoseDef> = {
  idle: { right: { shoulder: 6, elbow: 4, wrist: 0, hand: "rest" }, left: { shoulder: 6, elbow: 4, wrist: 0, hand: "rest" }, headTilt: 0, lean: 0 },
  wave: { right: { shoulder: 28, elbow: 140, wrist: -6, hand: "open" }, left: { shoulder: 6, elbow: 4, wrist: 0, hand: "rest" }, headTilt: -4, lean: -1 },
  "point-up": { right: { shoulder: -2, elbow: 170, wrist: 2, hand: "point" }, left: { shoulder: 6, elbow: 4, wrist: 0, hand: "rest" }, headTilt: -3, lean: 0 },
  "point-side": { right: { shoulder: 62, elbow: 34, wrist: -4, hand: "point" }, left: { shoulder: 6, elbow: 4, wrist: 0, hand: "rest" }, headTilt: -6, lean: -3 },
  "open-palm": { right: { shoulder: 18, elbow: 136, wrist: 36, hand: "palm-up" }, left: { shoulder: 6, elbow: 4, wrist: 0, hand: "rest" }, headTilt: 3, lean: 0 },
  shrug: { right: { shoulder: 30, elbow: 124, wrist: 46, hand: "palm-up" }, left: { shoulder: 30, elbow: 124, wrist: 46, hand: "palm-up" }, headTilt: 5, lean: 0 },
  think: { right: { shoulder: -26, elbow: 182, wrist: -24, hand: "rest" }, left: { shoulder: 6, elbow: 4, wrist: 0, hand: "rest" }, headTilt: 7, lean: 1 },
  "hold-card": { right: { shoulder: 10, elbow: 150, wrist: 6, hand: "hold" }, left: { shoulder: 6, elbow: 4, wrist: 0, hand: "rest" }, headTilt: -2, lean: 0 },
};

export type PresenterState = {
  /** pose blend: from → to at t (0..1) */
  from: Exclude<Pose, "hidden">;
  to: Exclude<Pose, "hidden">;
  t: number;
  expression: Expression;
  /** 0..1 mouth openness */
  mouth: number;
  /** 0..1 (1 = eyes fully closed) */
  blink: number;
  /** frame for idle secondary motion */
  frame: number;
  cardText?: string;
};

const SKIN = "#C98A63";
const SKIN_SHADE = "#A86C4B";
const SKIN_LIGHT = "#DDA27C";
const HAIR = "#1E1A22";
const HAIR_HI = "#3A3046";
const STREAK = "#4FC3A1";
const JACKET = "#2F4A3E";
const JACKET_SHADE = "#22362D";
const JACKET_HI = "#3E5E50";
const TEE = "#ECE9E2";
const GLASSES = "#0F0F12";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const blendArm = (a: ArmPose, b: ArmPose, t: number): ArmPose & { handFrom: HandShape; handTo: HandShape; handT: number } => ({
  shoulder: lerp(a.shoulder, b.shoulder, t),
  elbow: lerp(a.elbow, b.elbow, t),
  wrist: lerp(a.wrist, b.wrist, t),
  hand: t < 0.5 ? a.hand : b.hand,
  handFrom: a.hand,
  handTo: b.hand,
  handT: t,
});

const Hand: React.FC<{ shape: HandShape; side: 1 | -1; opacity?: number; cardText?: string; screenAngle?: number; mirror?: boolean }> = ({ shape, side, opacity = 1, cardText, screenAngle = 0, mirror = false }) => {
  // drawn pointing "down the forearm" (+y); origin = wrist
  const s = side;
  switch (shape) {
    case "point":
      return (
        <g opacity={opacity}>
          {/* fist */}
          <rect x={-26} y={-6} width={52} height={50} rx={20} fill={SKIN} />
          <rect x={-26} y={22} width={52} height={22} rx={11} fill={SKIN_SHADE} opacity={0.35} />
          {/* index finger extended */}
          <rect x={-10 * s - 9} y={30} width={18} height={62} rx={9} fill={SKIN} />
          <rect x={-10 * s - 9} y={78} width={18} height={14} rx={7} fill={SKIN_LIGHT} opacity={0.5} />
          {/* curled fingers */}
          <path d={`M ${-24} 30 q 26 18 48 0`} stroke={SKIN_SHADE} strokeWidth={3} fill="none" opacity={0.6} />
          {/* thumb */}
          <rect x={14 * s - 8} y={6} width={16} height={36} rx={8} fill={SKIN_LIGHT} transform={`rotate(${-24 * s} ${14 * s} 10)`} />
        </g>
      );
    case "open":
      return (
        <g opacity={opacity}>
          <ellipse cx={0} cy={22} rx={30} ry={32} fill={SKIN} />
          {[-21, -7, 7, 21].map((x, i) => (
            <rect key={i} x={x - 7} y={34} width={14} height={i === 0 || i === 3 ? 40 : 50} rx={7} fill={SKIN} transform={`rotate(${(x / 21) * 9} ${x} 34)`} />
          ))}
          <rect x={26 * s - 8} y={0} width={16} height={42} rx={8} fill={SKIN_LIGHT} transform={`rotate(${-48 * s} ${26 * s} 4)`} />
          <ellipse cx={0} cy={28} rx={18} ry={14} fill={SKIN_SHADE} opacity={0.25} />
        </g>
      );
    case "palm-up":
      return (
        <g opacity={opacity}>
          <ellipse cx={0} cy={24} rx={34} ry={24} fill={SKIN} />
          <ellipse cx={0} cy={22} rx={20} ry={12} fill={SKIN_LIGHT} opacity={0.6} />
          {[-22, -8, 6, 20].map((x, i) => (
            <rect key={i} x={x - 7} y={30} width={14} height={30} rx={7} fill={SKIN} />
          ))}
          <rect x={30 * s - 8} y={4} width={16} height={34} rx={8} fill={SKIN} transform={`rotate(${-60 * s} ${30 * s} 8)`} />
        </g>
      );
    case "hold":
      return (
        <g opacity={opacity}>
          {/* card kept upright in screen space, held above the fist */}
          <g transform={`rotate(${-screenAngle}) translate(${-60 * side} ${-118}) ${mirror ? "scale(-1 1)" : ""}`}>
            <rect x={-82} y={-56} width={164} height={104} rx={12} fill="#16171C" stroke="rgba(255,255,255,0.25)" strokeWidth={2.5} />
            <rect x={-66} y={-40} width={64} height={9} rx={4.5} fill="rgba(255,255,255,0.35)" />
            {cardText ? (
              <text x={-66} y={22} fill="#F4F5F7" style={{ fontFamily: '"Google Sans"', fontSize: 40, fontWeight: 700 }}>
                {cardText}
              </text>
            ) : (
              <rect x={-66} y={0} width={120} height={14} rx={7} fill="rgba(86,201,139,0.85)" />
            )}
          </g>
          <rect x={-26} y={-4} width={52} height={48} rx={20} fill={SKIN} />
          <rect x={18 * side - 8} y={-4} width={16} height={38} rx={8} fill={SKIN_LIGHT} transform={`rotate(${-30 * side} ${18 * side} 0)`} />
        </g>
      );
    case "rest":
    default:
      return (
        <g opacity={opacity}>
          <rect x={-24} y={-4} width={48} height={52} rx={20} fill={SKIN} />
          <rect x={-24} y={28} width={48} height={18} rx={9} fill={SKIN_SHADE} opacity={0.3} />
        </g>
      );
  }
};

/** Two-segment arm. side: 1 = character's right arm (screen left), -1 = character's left arm. */
const Arm: React.FC<{ pose: ReturnType<typeof blendArm>; side: 1 | -1; shoulderX: number; shoulderY: number; cardText?: string; front: boolean; mirror?: boolean }> = ({ pose, side, shoulderX, shoulderY, cardText, mirror = false }) => {
  const UPPER = 178;
  const FORE = 196;
  const W = 66;
  // positive angle swings the arm outward (away from body centre) and up
  const a1 = pose.shoulder * side;
  const a2 = pose.elbow * side;
  const handFromOp = pose.handT < 0.5 ? 1 - pose.handT * 2 : 0;
  const handToOp = pose.handT >= 0.5 ? (pose.handT - 0.5) * 2 : 0;
  const sameHand = pose.handFrom === pose.handTo;
  const screenAngle = a1 + a2 + pose.wrist * side;
  return (
    <g transform={`translate(${shoulderX} ${shoulderY}) rotate(${a1})`}>
      <rect x={-W / 2} y={-20} width={W} height={UPPER + 30} rx={W / 2} fill={JACKET} />
      <rect x={(-W / 2) * side} y={-10} width={W * 0.32} height={UPPER} rx={10} fill={side === 1 ? JACKET_HI : JACKET_SHADE} opacity={0.55} />
      <g transform={`translate(0 ${UPPER}) rotate(${a2})`}>
        <rect x={-W / 2 + 3} y={-22} width={W - 6} height={FORE + 18} rx={(W - 6) / 2} fill={JACKET} />
        {/* cuff */}
        <rect x={-W / 2 + 3} y={FORE - 22} width={W - 6} height={18} rx={9} fill={JACKET_SHADE} />
        <g transform={`translate(0 ${FORE - 4}) rotate(${pose.wrist * side}) scale(1.4)`}>
          {sameHand ? (
            <Hand shape={pose.handTo} side={side} cardText={cardText} screenAngle={screenAngle} mirror={mirror} />
          ) : (
            <>
              <Hand shape={pose.handFrom} side={side} opacity={handFromOp} cardText={cardText} screenAngle={screenAngle} mirror={mirror} />
              <Hand shape={pose.handTo} side={side} opacity={handToOp} cardText={cardText} screenAngle={screenAngle} mirror={mirror} />
            </>
          )}
        </g>
      </g>
    </g>
  );
};

const Eye: React.FC<{ cx: number; cy: number; blink: number; look: number; wide: number }> = ({ cx, cy, blink, look, wide }) => {
  const ry = 15 * (1 - blink) * (1 + wide * 0.18) + 0.8;
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={19} ry={ry} fill="#FBFAF7" />
      {blink < 0.85 ? (
        <>
          <circle cx={cx + look * 5} cy={cy + 1} r={10} fill="#3B2A22" />
          <circle cx={cx + look * 5} cy={cy + 1} r={5.2} fill="#120D0B" />
          <circle cx={cx + look * 5 + 3.5} cy={cy - 3} r={2.6} fill="white" />
        </>
      ) : null}
      {/* upper lid line */}
      <path d={`M ${cx - 21} ${cy - ry * 0.35} Q ${cx} ${cy - ry - 4} ${cx + 21} ${cy - ry * 0.35}`} stroke="#1B1414" strokeWidth={4} fill="none" strokeLinecap="round" />
    </g>
  );
};

const Mouth: React.FC<{ open: number; expression: Expression }> = ({ open, expression }) => {
  const smile = expression === "smile" || expression === "excited" ? 1 : expression === "skeptical" ? -0.3 : 0.35;
  const w = expression === "surprised" ? 26 : 38;
  const h = 4 + open * (expression === "surprised" ? 30 : 24);
  const cy = 372;
  if (h < 7) {
    // closed: curved line
    return <path d={`M ${300 - w} ${cy - smile * 2} Q 300 ${cy + 10 * smile + 3} ${300 + w} ${cy - smile * 2 - (expression === "skeptical" ? 6 : 0)}`} stroke="#5A2B25" strokeWidth={5} fill="none" strokeLinecap="round" />;
  }
  return (
    <g>
      <path
        d={`M ${300 - w} ${cy - 2 - smile * 2} Q 300 ${cy - 6 + smile * 2} ${300 + w} ${cy - 2 - smile * 2} Q ${300 + w * 0.7} ${cy + h} 300 ${cy + h + 2} Q ${300 - w * 0.7} ${cy + h} ${300 - w} ${cy - 2 - smile * 2} Z`}
        fill="#3D1A18"
      />
      <path d={`M ${300 - w * 0.75} ${cy - 1} Q 300 ${cy + 4} ${300 + w * 0.75} ${cy - 1} L ${300 + w * 0.6} ${cy + 6} Q 300 ${cy + 9} ${300 - w * 0.6} ${cy + 6} Z`} fill="#F4F1EA" opacity={open > 0.25 ? 1 : 0} />
      <ellipse cx={300} cy={cy + h - 3} rx={w * 0.42} ry={Math.max(2, h * 0.22)} fill="#C2585A" opacity={0.85} />
    </g>
  );
};

export const PresenterFigure: React.FC<{ state: PresenterState; mirror?: boolean; size?: number }> = ({ state, mirror = false, size = 600 }) => {
  const a = POSES[state.from];
  const b = POSES[state.to];
  const t = EASE.inOut(Math.max(0, Math.min(1, state.t)));
  const right = blendArm(a.right, b.right, t);
  const left = blendArm(a.left, b.left, t);
  const f = state.frame;
  const breathe = Math.sin(f * 0.11) * 0.006;
  const sway = Math.sin(f * 0.037) * 1.2 + lerp(a.lean, b.lean, t);
  const headTilt = lerp(a.headTilt, b.headTilt, t) + Math.sin(f * 0.05 + 1) * 1.2 + state.mouth * 1.5;
  const nod = state.mouth * 3;
  const wide = state.expression === "surprised" || state.expression === "excited" ? 1 : 0;
  const browLift = state.expression === "surprised" ? -10 : state.expression === "excited" ? -6 : 0;
  const skeptical = state.expression === "skeptical";
  const look = Math.sin(f * 0.021) * 0.4 + (mirror ? 0.5 : -0.5);
  // the arm that is raised should render in front of the torso
  const rightFront = right.shoulder > 30 || right.elbow > 60;
  const leftFront = left.shoulder > 30 || left.elbow > 60;
  const waveWiggle = state.to === "wave" ? Math.sin(f * 0.45) * 12 * t : 0;
  const rightAnimated = { ...right, wrist: right.wrist + waveWiggle };

  return (
    <svg viewBox="0 0 600 760" width={size} height={(size * 760) / 600} style={{ overflow: "visible", transform: mirror ? "scaleX(-1)" : undefined }}>
      <defs>
        <radialGradient id="nova-face" cx="45%" cy="38%" r="70%">
          <stop offset="0%" stopColor={SKIN_LIGHT} />
          <stop offset="65%" stopColor={SKIN} />
          <stop offset="100%" stopColor={SKIN_SHADE} />
        </radialGradient>
        <linearGradient id="nova-jacket" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stopColor={JACKET_HI} />
          <stop offset="60%" stopColor={JACKET} />
          <stop offset="100%" stopColor={JACKET_SHADE} />
        </linearGradient>
        <filter id="nova-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>
      <g transform={`rotate(${sway} 300 760) scale(1 ${1 + breathe})`} style={{ transformOrigin: "300px 760px" }}>
        {/* rim light glow behind body */}
        <ellipse cx={300} cy={620} rx={250} ry={160} fill="rgba(86,201,139,0.10)" filter="url(#nova-soft)" />
        {!rightFront ? <Arm pose={rightAnimated} side={1} shoulderX={150} shoulderY={548} front={false} cardText={state.cardText} mirror={mirror} /> : null}
        {!leftFront ? <Arm pose={left} side={-1} shoulderX={450} shoulderY={548} front={false} cardText={state.cardText} mirror={mirror} /> : null}
        {/* torso */}
        <path d="M 120 760 L 132 590 Q 150 520 230 506 L 370 506 Q 450 520 468 590 L 480 760 Z" fill="url(#nova-jacket)" />
        <path d="M 250 506 L 350 506 L 334 760 L 266 760 Z" fill={TEE} />
        <path d="M 250 506 L 300 560 L 350 506" fill="none" stroke="#D6D2C8" strokeWidth={4} />
        {/* jacket lapels */}
        <path d="M 236 508 L 272 600 L 262 760 L 214 760 L 226 560 Z" fill={JACKET_HI} opacity={0.9} />
        <path d="M 364 508 L 328 600 L 338 760 L 386 760 L 374 560 Z" fill={JACKET_SHADE} opacity={0.9} />
        {/* small badge (brandable) */}
        <rect x={394} y={612} width={34} height={22} rx={5} fill={STREAK} opacity={0.9} />
        {/* neck */}
        <path d="M 262 420 L 338 420 L 344 512 Q 300 536 256 512 Z" fill={SKIN_SHADE} />
        <g transform={`rotate(${headTilt} 300 430) translate(0 ${nod * 0.4})`}>
          {/* hair back */}
          <path d="M 160 250 Q 150 110 300 96 Q 452 104 446 252 L 452 372 Q 420 410 394 380 L 206 380 Q 178 410 150 372 Z" fill={HAIR} />
          {/* ears */}
          <ellipse cx={180} cy={300} rx={18} ry={30} fill={SKIN_SHADE} />
          <ellipse cx={420} cy={300} rx={18} ry={30} fill={SKIN_SHADE} />
          {/* face */}
          <path d="M 184 230 Q 184 150 300 146 Q 416 150 416 230 L 414 320 Q 406 412 300 438 Q 194 412 186 320 Z" fill="url(#nova-face)" />
          {/* cheek warmth */}
          <ellipse cx={230} cy={345} rx={26} ry={14} fill="#D9786A" opacity={0.22} />
          <ellipse cx={370} cy={345} rx={26} ry={14} fill="#D9786A" opacity={0.22} />
          {/* brows */}
          <path d={`M 222 ${254 + browLift} Q 246 ${242 + browLift} 272 ${252 + browLift}`} stroke={HAIR} strokeWidth={9} strokeLinecap="round" fill="none" />
          <path d={`M 328 ${252 + browLift - (skeptical ? 10 : 0)} Q 354 ${242 + browLift - (skeptical ? 12 : 0)} 378 ${254 + browLift}`} stroke={HAIR} strokeWidth={9} strokeLinecap="round" fill="none" />
          <Eye cx={248} cy={296} blink={state.blink} look={look} wide={wide} />
          <Eye cx={352} cy={296} blink={state.blink} look={look} wide={wide} />
          {/* glasses */}
          <rect x={210} y={266} width={78} height={60} rx={22} fill="rgba(255,255,255,0.05)" stroke={GLASSES} strokeWidth={6} />
          <rect x={312} y={266} width={78} height={60} rx={22} fill="rgba(255,255,255,0.05)" stroke={GLASSES} strokeWidth={6} />
          <path d="M 288 290 Q 300 282 312 290" stroke={GLASSES} strokeWidth={6} fill="none" />
          <path d="M 222 274 L 238 270" stroke="white" strokeWidth={3} opacity={0.5} strokeLinecap="round" />
          {/* nose */}
          <path d="M 300 304 Q 292 334 286 340 Q 300 348 314 340" stroke={SKIN_SHADE} strokeWidth={5} fill="none" strokeLinecap="round" />
          <Mouth open={state.mouth} expression={state.expression} />
          {/* hair front: asymmetric fringe + teal streak */}
          <path d="M 170 240 Q 178 120 300 112 Q 420 116 432 236 Q 400 190 352 178 Q 330 214 270 222 Q 220 228 196 262 Z" fill={HAIR} />
          <path d="M 300 116 Q 360 128 392 170 Q 356 160 330 172 Q 322 140 300 116 Z" fill={HAIR_HI} />
          <path d="M 236 140 Q 262 128 290 126 Q 262 160 248 214 Q 236 222 226 226 Q 224 176 236 140 Z" fill={STREAK} opacity={0.95} />
        </g>
        {rightFront ? <Arm pose={rightAnimated} side={1} shoulderX={150} shoulderY={548} front cardText={state.cardText} mirror={mirror} /> : null}
        {leftFront ? <Arm pose={left} side={-1} shoulderX={450} shoulderY={548} front cardText={state.cardText} mirror={mirror} /> : null}
      </g>
    </svg>
  );
};

/** Deterministic blink curve: returns 0..1 eyelid closure at frame. */
export function blinkAt(frame: number, fps: number, seed = 3): number {
  const period = Math.round(fps * 3.4);
  const cycle = Math.floor(frame / period);
  const offset = Math.floor(rand(cycle * 13 + seed) * (period - 8));
  const local = frame - cycle * period - offset;
  if (local < 0 || local > 5) return 0;
  return interpolate(local, [0, 2, 5], [0, 1, 0]);
}
