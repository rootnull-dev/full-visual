import React from "react";
import { useCurrentFrame } from "remotion";

/**
 * Field-line arcs between emitters (technique `field-line-arcs`): glowing arcs link neighbouring emitters along a
 * baseline; an `attractor` (finger, droplet, magnet) bends nearby arcs toward itself and "steals" some lines,
 * which is how an invisible field change is made visible. Dashes flow along arcs (`flow` px/frame).
 */
export const FieldLines: React.FC<{
  emitters: number[];
  y: number;
  height?: number;
  attractor?: { x: number; y: number; strength: number } | null;
  color?: string;
  flow?: number;
  /** 0..1 reveal */
  t?: number;
  /** draw emitter pads */
  pads?: boolean;
}> = ({ emitters, y, height = 110, attractor = null, color = "#FFC45C", flow = 1.5, t = 1, pads = true }) => {
  const frame = useCurrentFrame();
  const arcs: Array<{ d: string; w: number; o: number }> = [];
  for (let i = 0; i < emitters.length; i++) {
    for (const span of [1, 2]) {
      const j = i + span;
      if (j >= emitters.length) continue;
      const x0 = emitters[i];
      const x1 = emitters[j];
      const mx = (x0 + x1) / 2;
      let cx = mx;
      let cy = y - height * span * 1.25;
      let o = span === 1 ? 0.95 : 0.45;
      if (attractor) {
        const dist = Math.abs(attractor.x - mx);
        const pull = attractor.strength * Math.exp(-(dist * dist) / (2 * 140 * 140));
        cx = mx + (attractor.x - mx) * pull * 0.8;
        cy = cy + (attractor.y - cy) * pull;
        o *= 1 - pull * 0.35;
      }
      arcs.push({ d: `M ${x0} ${y} Q ${cx} ${cy} ${x1} ${y}`, w: span === 1 ? 3.5 : 2.2, o });
    }
  }
  // lines captured by the attractor
  const stolen: string[] = [];
  if (attractor && attractor.strength > 0.05) {
    for (const x0 of emitters) {
      const dist = Math.abs(attractor.x - x0);
      if (dist > 260) continue;
      stolen.push(`M ${x0} ${y} Q ${(x0 + attractor.x) / 2} ${y - height * 0.4} ${attractor.x} ${attractor.y}`);
    }
  }
  const total = Math.max(0, Math.min(1, t));
  return (
    <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <defs>
        <filter id="fl-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation={6} result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter="url(#fl-glow)" fill="none" strokeLinecap="round">
        {arcs.map((a, i) => (
          <path key={i} d={a.d} stroke={color} strokeWidth={a.w} opacity={a.o * total} pathLength={100} strokeDasharray={`${total * 100} 100`} />
        ))}
        {arcs.map((a, i) => (
          <path key={`f${i}`} d={a.d} stroke="white" strokeWidth={a.w * 0.6} opacity={0.5 * a.o * total} pathLength={100} strokeDasharray="3 9" strokeDashoffset={-frame * flow} />
        ))}
        {stolen.map((d, i) => (
          <path key={`s${i}`} d={d} stroke={color} strokeWidth={3} opacity={(attractor?.strength ?? 0) * total} strokeDasharray="5 7" strokeDashoffset={-frame * flow * 3} />
        ))}
      </g>
      {pads
        ? emitters.map((x, i) => <rect key={i} x={x - 16} y={y - 4} width={32} height={10} rx={3} fill="#E9ECF2" opacity={0.9 * total} />)
        : null}
    </svg>
  );
};
