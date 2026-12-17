import React from "react";

/**
 * Side cross-section of an over-ear headphone cup sitting on an ear (original illustration).
 * Cut faces use diagonal hatching (technical-drawing convention). Coordinates: 700 x 760 box,
 * outside world on the LEFT, the ear/head on the RIGHT.
 *
 * Exposed anchor points (for callouts / signal paths) are exported as EARCUP_ANCHORS.
 */
export const EARCUP_ANCHORS = {
  mic: { x: 128, y: 214 },
  chip: { x: 300, y: 380 },
  driver: { x: 430, y: 380 },
  /** feedback (error) microphone inside the cup, between driver and ear */
  innerMic: { x: 506, y: 300 },
  /** cushion (padding) centres */
  padTop: { x: 500, y: 150 },
  padBottom: { x: 500, y: 610 },
  ear: { x: 610, y: 380 },
  outside: { x: 20, y: 380 },
};

export type EarcupCutawayProps = {
  /** 0..1 glow on the outside microphone */
  micGlow?: number;
  chipGlow?: number;
  driverGlow?: number;
  /** speaker cone excursion -1..1 (animate with the anti-noise wave) */
  cone?: number;
  accent?: string;
  /** 0..1 reveal (cut-plane wipes across the cup) */
  reveal?: number;
  /** show the feedback microphone inside the cup (0 hides it, 0..1 = glow) */
  innerMic?: number;
  showInnerMic?: boolean;
  /** 0..1 highlight on the cushions (passive padding) */
  paddingGlow?: number;
};

export const EarcupCutaway: React.FC<EarcupCutawayProps> = ({ micGlow = 0, chipGlow = 0, driverGlow = 0, cone = 0, accent = "#56C98B", reveal = 1, innerMic = 0, showInnerMic = false, paddingGlow = 0 }) => {
  const shell = "M 470 92 C 300 70 150 110 112 250 C 92 330 92 430 112 510 C 150 650 300 690 470 668 L 470 612 C 320 628 200 600 172 500 C 156 430 156 330 172 260 C 200 160 320 132 470 148 Z";
  const r = Math.max(0, Math.min(1, reveal));
  // content starts at x≈95, so the cut plane starts there instead of sweeping empty space
  const cutX = 90 + (700 - 90) * r;
  return (
    <svg viewBox="0 0 700 760" width="100%" height="100%" style={{ overflow: "visible" }}>
      <defs>
        <pattern id="hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="12" height="12" fill="#2A2E36" />
          <line x1="0" y1="0" x2="0" y2="12" stroke="#454B56" strokeWidth="3" />
        </pattern>
        <linearGradient id="skin" x1="0" x2="1">
          <stop offset="0" stopColor="#B57B58" />
          <stop offset="1" stopColor="#8E5A3E" />
        </linearGradient>
        <radialGradient id="cushion" cx="0.4" cy="0.4" r="0.8">
          <stop offset="0" stopColor="#2C2E35" />
          <stop offset="1" stopColor="#121317" />
        </radialGradient>
        <radialGradient id="glowR">
          <stop offset="0" stopColor={accent} stopOpacity="0.9" />
          <stop offset="1" stopColor={accent} stopOpacity="0" />
        </radialGradient>
        <clipPath id="revealClip">
          <rect x={0} y={0} width={cutX} height={760} />
        </clipPath>
      </defs>

      <g clipPath="url(#revealClip)">
        {/* head + ear on the right */}
        <path d="M 560 40 C 640 60 700 160 700 380 C 700 600 640 700 560 720 L 700 760 L 700 0 Z" fill="url(#skin)" opacity={0.95} />
        <path d="M 588 250 C 540 270 528 330 548 380 C 528 430 540 490 588 510 C 612 470 616 290 588 250 Z" fill="#A86E4F" />
        <ellipse cx={600} cy={380} rx={16} ry={34} fill="#3B2418" />
        {/* cushions (cut) */}
        <ellipse cx={500} cy={150} rx={44} ry={70} fill="url(#cushion)" />
        <ellipse cx={500} cy={610} rx={44} ry={70} fill="url(#cushion)" />
        {paddingGlow > 0 ? (
          <g opacity={paddingGlow}>
            <ellipse cx={500} cy={150} rx={48} ry={74} fill="none" stroke="#F2B24C" strokeWidth={4} />
            <ellipse cx={500} cy={610} rx={48} ry={74} fill="none" stroke="#F2B24C" strokeWidth={4} />
            <ellipse cx={500} cy={150} rx={44} ry={70} fill="#F2B24C" opacity={0.16} />
            <ellipse cx={500} cy={610} rx={44} ry={70} fill="#F2B24C" opacity={0.16} />
          </g>
        ) : null}
        {/* shell cut face */}
        <path d={shell} fill="url(#hatch)" stroke="#5B6270" strokeWidth={3} />
        {/* inner cavity */}
        <path d="M 470 160 C 330 146 214 172 186 268 C 172 330 172 430 186 492 C 214 588 330 614 470 600 Z" fill="#0E0F13" />
        {/* baffle plate */}
        <rect x={392} y={160} width={18} height={440} rx={4} fill="#3A3F48" />

        {/* DSP board + chip */}
        <rect x={236} y={300} width={14} height={160} rx={3} fill="#1F5B40" />
        <g>
          <rect x={250} y={344} width={96} height={72} rx={8} fill="#16171B" stroke={chipGlow > 0.05 ? accent : "#3A3F48"} strokeWidth={3} />
          {Array.from({ length: 6 }).map((_, i) => (
            <rect key={i} x={260 + i * 14} y={336} width={6} height={8} fill="#8A919C" />
          ))}
          {Array.from({ length: 6 }).map((_, i) => (
            <rect key={`b${i}`} x={260 + i * 14} y={416} width={6} height={8} fill="#8A919C" />
          ))}
          <text x={298} y={388} textAnchor="middle" fill={chipGlow > 0.3 ? accent : "#7D838E"} style={{ fontFamily: '"JetBrains Mono"', fontSize: 20, fontWeight: 700 }}>
            DSP
          </text>
          <rect x={250} y={344} width={96} height={72} rx={8} fill={accent} opacity={chipGlow * 0.25} />
        </g>

        {/* driver (side view cone) */}
        <g transform={`translate(${cone * 6} 0)`}>
          <path d="M 392 250 L 452 300 L 452 460 L 392 510 Z" fill="#2B2C31" stroke="#4A4E57" strokeWidth={3} />
          <rect x={450} y={300} width={12} height={160} rx={4} fill="#55606E" />
          <rect x={364} y={330} width={30} height={100} rx={6} fill="#3A3C42" />
          <path d="M 392 250 L 452 300 L 452 460 L 392 510 Z" fill={accent} opacity={driverGlow * 0.28} />
        </g>

        {/* outside microphone (feed-forward) */}
        <g>
          <circle cx={EARCUP_ANCHORS.mic.x} cy={EARCUP_ANCHORS.mic.y} r={70} fill="url(#glowR)" opacity={micGlow * 0.8} />
          <rect x={104} y={196} width={42} height={36} rx={10} fill="#0B0C0F" stroke={micGlow > 0.05 ? accent : "#5B6270"} strokeWidth={3} transform="rotate(-28 125 214)" />
          {Array.from({ length: 4 }).map((_, i) => (
            <line key={i} x1={112 + i * 8} y1={202} x2={112 + i * 8} y2={226} stroke="#5B6270" strokeWidth={2} transform="rotate(-28 125 214)" />
          ))}
        </g>
        {/* feedback microphone inside the cup */}
        {showInnerMic ? (
          <g>
            <circle cx={EARCUP_ANCHORS.innerMic.x} cy={EARCUP_ANCHORS.innerMic.y} r={56} fill="url(#glowR)" opacity={innerMic * 0.8} />
            <rect x={EARCUP_ANCHORS.innerMic.x - 14} y={EARCUP_ANCHORS.innerMic.y - 18} width={28} height={36} rx={9} fill="#0B0C0F" stroke={innerMic > 0.05 ? accent : "#5B6270"} strokeWidth={3} />
            <line x1={EARCUP_ANCHORS.innerMic.x - 5} x2={EARCUP_ANCHORS.innerMic.x - 5} y1={EARCUP_ANCHORS.innerMic.y - 10} y2={EARCUP_ANCHORS.innerMic.y + 10} stroke="#5B6270" strokeWidth={2} />
            <line x1={EARCUP_ANCHORS.innerMic.x + 5} x2={EARCUP_ANCHORS.innerMic.x + 5} y1={EARCUP_ANCHORS.innerMic.y - 10} y2={EARCUP_ANCHORS.innerMic.y + 10} stroke="#5B6270" strokeWidth={2} />
          </g>
        ) : null}
        {/* wiring mic → board */}
        <path d="M 150 222 C 190 240 214 300 240 330" fill="none" stroke="#4A4E57" strokeWidth={3} />
        <path d="M 346 380 C 360 380 364 380 368 380" fill="none" stroke="#4A4E57" strokeWidth={3} />
      </g>
      {/* cut-plane line during reveal */}
      {r > 0 && r < 1 ? <line x1={cutX} x2={cutX} y1={40} y2={720} stroke={accent} strokeWidth={3} opacity={0.8} /> : null}
    </svg>
  );
};
