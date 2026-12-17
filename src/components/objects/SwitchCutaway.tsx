import React from "react";
import { mix } from "../../animation/motion";
import { SignalPath } from "../diagrams/SignalPath";

/** Anchor points (local SVG px, 760x760 box) for callouts. */
export const SWITCH_ANCHORS = {
  cap: { x: 380, y: 200 },
  spring: { x: 300, y: 470 },
  contacts: { x: 492, y: 450 },
  board: { x: 380, y: 680 },
};

const lerp = mix;

/**
 * Side cross-section of a contact key switch: keycap, stem, spring, two metal contact leaves and the circuit loop on
 * the board. `press` moves the cap down; the moving leaf meets the fixed leaf near the bottom of travel, then
 * `current` (0..1 flow phase) runs around the closed loop. Illustrative geometry, not a specific product.
 */
export const SwitchCutaway: React.FC<{
  press: number;
  /** 0..1 flow animation phase once the circuit is closed */
  current?: number;
  /** 0..1 visibility of the circuit loop */
  loop?: number;
  accent?: string;
  metal?: string;
  reveal?: number;
}> = ({ press, current = 0, loop = 1, accent = "#56C98B", metal = "#C9CED8", reveal = 1 }) => {
  const travel = 74 * press;
  const contact = Math.max(0, Math.min(1, (press - 0.55) / 0.3));
  const closed = contact >= 0.999;
  const tipX = lerp(526, 478, contact);
  const capY = 150 + travel;
  // spring coil between housing floor (600) and stem collar
  const springTop = 330 + travel;
  const coils = 7;
  const springPts: string[] = [];
  for (let i = 0; i <= coils * 2; i++) {
    const y = lerp(600, springTop, i / (coils * 2));
    const x = i % 2 === 0 ? 318 : 442;
    springPts.push(`${x},${y}`);
  }
  const loopD = "M 470 600 L 470 640 L 150 640 L 150 720 L 610 720 L 610 640 L 530 640 L 530 600";
  const loopColor = closed ? accent : "rgba(160,166,178,0.45)";
  return (
    <svg width={760} height={760} viewBox="0 0 760 760" style={{ overflow: "visible", opacity: reveal }}>
      <defs>
        <pattern id="sw-hatch" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="14" stroke="rgba(255,255,255,0.07)" strokeWidth="3" />
        </pattern>
        <linearGradient id="sw-cap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3B3F4A" />
          <stop offset="1" stopColor="#23262D" />
        </linearGradient>
        <linearGradient id="sw-metal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={metal} />
          <stop offset="1" stopColor="#8D93A0" />
        </linearGradient>
      </defs>
      {/* board */}
      <rect x={60} y={600} width={640} height={150} rx={18} fill="#0E3B2A" stroke="#1F6B4C" strokeWidth={2} />
      <rect x={60} y={600} width={640} height={150} rx={18} fill="url(#sw-hatch)" />
      {/* circuit loop on the board */}
      <g opacity={loop}>
        <SignalPath d={loopD} draw={1} travel={closed ? current : 0} packets={closed ? 5 : 0} color={loopColor} width={closed ? 7 : 5} arrow={false} packetColor="#C9FFE2" />
      </g>
      {/* housing */}
      <path d="M 220 600 L 220 400 Q 220 380 240 380 L 520 380 Q 540 380 540 400 L 540 600 Z" fill="rgba(30,33,40,0.85)" stroke="#5C6270" strokeWidth={3} />
      <path d="M 220 600 L 220 400 Q 220 380 240 380 L 520 380 Q 540 380 540 400 L 540 600 Z" fill="url(#sw-hatch)" />
      {/* spring */}
      <polyline points={springPts.join(" ")} fill="none" stroke="#9AA2B2" strokeWidth={5} strokeLinejoin="round" />
      {/* stem */}
      <rect x={346} y={230 + travel} width={68} height={300} rx={8} fill="#3E4350" stroke="#717888" strokeWidth={2} />
      {/* slider cam that holds the moving leaf open until near bottom */}
      <path d={`M 414 ${400 + travel} L 470 ${420 + travel} L 470 ${470 + travel} L 414 ${490 + travel} Z`} fill="#4B5160" stroke="#717888" strokeWidth={2} opacity={1 - contact * 0.7} />
      {/* fixed contact leaf */}
      <path d="M 470 600 L 470 430" stroke="url(#sw-metal)" strokeWidth={9} strokeLinecap="round" />
      {/* moving contact leaf (bends toward the fixed leaf) */}
      <path d={`M 530 600 Q 532 520 ${tipX} 440`} fill="none" stroke="url(#sw-metal)" strokeWidth={9} strokeLinecap="round" />
      {closed ? <circle cx={474} cy={442} r={16 + 4 * Math.sin(current * Math.PI * 6)} fill={accent} opacity={0.35} /> : null}
      <circle cx={474} cy={442} r={6} fill={closed ? "#E9FFF3" : "transparent"} />
      {/* keycap */}
      <path
        d={`M 170 ${capY + 90} L 196 ${capY + 6} Q 200 ${capY - 6} 214 ${capY - 6} L 546 ${capY - 6} Q 560 ${capY - 6} 564 ${capY + 6} L 590 ${capY + 90} Z`}
        fill="url(#sw-cap)"
        stroke="#6B7280"
        strokeWidth={3}
      />
      <path d={`M 214 ${capY + 2} Q 380 ${capY + 22} 546 ${capY + 2}`} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={3} />
    </svg>
  );
};
