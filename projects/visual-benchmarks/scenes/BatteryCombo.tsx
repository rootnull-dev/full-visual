// Benchmark 6 — 3D object + synced animated infographic.
// A generic cylindrical lithium-ion cell with a quarter cut away (two clipping planes, intersection) reveals the rolled
// electrode layers. While charging, lithium ions cross the separator from cathode to anode; the chart below plots the
// standard CC-CV charging profile (constant current until the voltage limit, then constant voltage while the current
// tapers). The ion flow rate in 3D is driven by the same current curve as the chart — one model, two views.
// Shapes of the curves are qualitative (textbook CC-CV); no specific voltages or currents are claimed. Time compressed.
// Round 2 (critic): bare steel can (the green wrap read as plastic), cell ~15 % smaller and clear of the header, fewer
// thicker electrode layers, a magnifier bubble on the cut face that names cathode / separator / anode and shows Li⁺ ions
// visibly crossing toward the anode at a speed set by the same current curve, chart axes + 0 % on frame 0, everything
// inside the Instagram safe area, ions no longer bloom.
import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import type { SceneComponent } from "../../../src/storyboard/SceneContext";
import { EASE3D, Lights, Particles, Scene3D, clamp01, lerp, makeCamera, material, orbitMove, projectPoint, seg, type CamPose, type ParticleFn, type V3 } from "../../../src/three";
import { FONT_MONO, FONT_SANS } from "../../../src/themes/fonts";
import { INK, Kicker, LIME, MUTED } from "./shared";

const H = 2.2;
const RC = 0.5; // can radius
const T0 = 0.6; // charge starts (s)
const T1 = 5.4; // charge ends (s)
const CV_AT = 0.52; // fraction of the charge time where CC → CV

/** normalised CC-CV model on u ∈ [0,1]: current I(u), voltage V(u) (0..1), state of charge (∫I) */
function ccv(u: number) {
  const I = u < CV_AT ? 1 : Math.exp(-(u - CV_AT) * 5.2);
  const V = u < CV_AT ? 0.35 + 0.65 * Math.pow(u / CV_AT, 0.7) : 1;
  // ∫I du (analytic), normalised so the end is 100 %
  const area = (x: number) => (x < CV_AT ? x : CV_AT + (1 - Math.exp(-(x - CV_AT) * 5.2)) / 5.2);
  return { I, V, soc: area(u) / area(1) };
}

// anode = graphite (near-black) on copper foil, cathode = metal oxide (blue-grey) on aluminium foil
const LAYERS = [
  { r: 0.46, color: "#2B2C30", kind: "anode" },
  { r: 0.4, color: "#B9B3A2", kind: "separator" },
  { r: 0.34, color: "#7F8DA6", kind: "cathode" },
  { r: 0.28, color: "#B9B3A2", kind: "separator" },
  { r: 0.22, color: "#2B2C30", kind: "anode" },
  { r: 0.16, color: "#B9B3A2", kind: "separator" },
];

const Cell: React.FC<{ cut: number }> = ({ cut }) => {
  // the cut wedge faces the camera: remove the region x>0 AND z>0 (clipIntersection)
  const planes = useMemo(() => [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)], []);
  // plane: n·p + c < 0 is clipped → with n = (-1,0,0), x > c is removed; slide c from outside the can to 0
  planes[0].constant = lerp(RC + 0.05, 0, cut);
  planes[1].constant = lerp(RC + 0.05, 0, cut);
  const mats = useMemo(() => {
    const clip = <T extends THREE.Material>(m: T, cap?: string): T => {
      m.clippingPlanes = planes;
      m.clipIntersection = true;
      m.clipShadows = true;
      if (cap) m.side = THREE.FrontSide;
      return m;
    };
    const capMat = (c: string) => new THREE.MeshStandardMaterial({ color: c, side: THREE.BackSide, clippingPlanes: planes, clipIntersection: true, roughness: 0.6 });
    return {
      // nickel-plated steel can (the negative terminal of a cylindrical cell)
      // (a mirror metal reflected the dark studio and read as dark plastic: satin, brighter base colour, some diffuse)
      can: clip(new THREE.MeshPhysicalMaterial({ color: "#C9CDD4", metalness: 0.75, roughness: 0.34, anisotropy: 0.6, clearcoat: 0.3, clearcoatRoughness: 0.3 })),
      canCap: capMat("#6F737B"),
      // electrode coatings (graphite / metal-oxide) and separators are matte; glossy metal here caused rim-light glare
      layers: LAYERS.map((l) => clip(new THREE.MeshStandardMaterial({ color: l.color, roughness: l.kind === "separator" ? 0.75 : 0.7, metalness: l.kind === "cathode" ? 0.3 : 0, side: THREE.DoubleSide }))),
      // nickel-plated steel terminals: satin, so the overhead softbox doesn't mirror into a bloom hot spot
      top: clip(new THREE.MeshStandardMaterial({ color: "#9DA2AA", metalness: 1, roughness: 0.55 })),
      core: clip(new THREE.MeshStandardMaterial({ color: "#1a1b1f", roughness: 0.8 })),
      cutFace: new THREE.MeshStandardMaterial({ color: "#262a22", roughness: 0.8, side: THREE.DoubleSide }),
    };
  }, [planes]);
  return (
    <group>
      {/* steel can */}
      <mesh material={mats.can} castShadow>
        <cylinderGeometry args={[RC, RC, H, 128, 1, true]} />
      </mesh>
      <mesh material={mats.canCap}>
        <cylinderGeometry args={[RC, RC, H, 128, 1, true]} />
      </mesh>
      {/* electrode jelly roll: concentric sheets (simplified from a spiral) */}
      {LAYERS.map((l, i) => (
        <mesh key={i} material={mats.layers[i]}>
          <cylinderGeometry args={[l.r, l.r, H - 0.22, 128, 1, true]} />
        </mesh>
      ))}
      <mesh material={mats.core}>
        <cylinderGeometry args={[0.1, 0.1, H - 0.2, 48, 1, true]} />
      </mesh>
      {/* positive terminal cap and bottom */}
      <mesh material={mats.top} position={[0, H / 2 + 0.01, 0]} castShadow>
        <cylinderGeometry args={[RC, RC, 0.04, 128]} />
      </mesh>
      <mesh material={mats.top} position={[0, H / 2 + 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.22, 0.08, 64]} />
      </mesh>
      <mesh material={mats.top} position={[0, -H / 2 - 0.01, 0]}>
        <cylinderGeometry args={[RC, RC, 0.04, 128]} />
      </mesh>
    </group>
  );
};

/** Li⁺ ions on the cut faces: cathode (r 0.34) → across a separator → anode (r 0.46 or 0.22). The clock is the
 *  integrated current (state of charge), so ions slow down exactly when the chart's current tapers. */
function ions(clock: number, charging: number): ParticleFn {
  return (i, r, o) => {
    const outward = i % 2 === 0;
    const ra = 0.34;
    const rb = outward ? 0.455 : 0.225;
    const ph = (clock * (2.2 + r[2] * 1.2) + r[3]) % 1;
    const u = EASE3D.inOutSine(ph);
    const rad = lerp(ra, rb, u);
    const onX = i % 4 < 2; // half on each cut face
    o.x = onX ? 0.004 : rad;
    o.z = onX ? rad : 0.004;
    o.y = -H / 2 + 0.2 + r[1] * (H - 0.4);
    o.size = 0.9 + r[0] * 0.3;
    o.alpha = charging * Math.min(1, Math.sin(Math.PI * ph) * 2.2);
  };
}

const W_CH = 952;
const H_CH = 270;
function path(fn: (u: number) => number, upto: number, n = 120) {
  let d = "";
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * upto;
    const x = u * W_CH;
    const y = H_CH - fn(u) * H_CH;
    d += `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)} `;
  }
  return d;
}

/** Magnified slice of the cut face: cathode | separator | anode with Li⁺ ions crossing (2D, same clock as the 3D ions). */
const Magnifier: React.FC<{ cx: number; cy: number; R: number; clock: number; soc: number; charging: number; k: number; from: { x: number; y: number } }> = ({ cx, cy, R, clock, soc, charging, k, from }) => {
  const x0 = cx - R;
  const bandC = [x0, cx - R * 0.28]; // cathode
  const bandS = [cx - R * 0.28, cx + R * 0.22]; // separator
  const bandA = [cx + R * 0.22, cx + R]; // anode
  const lanes = Array.from({ length: 9 }, (_, i) => cy - R * 0.72 + i * ((R * 1.44) / 8));
  const ions = Array.from({ length: 14 }, (_, i) => {
    const r1 = ((i * 0.6180339) % 1 + 1) % 1;
    const ph = (clock * (2.2 + r1 * 1.2) + r1 * 3.1) % 1;
    const lane = lanes[i % lanes.length];
    const x = lerp(bandC[0] + R * 0.25 + r1 * R * 0.3, bandA[0] + R * 0.12 + r1 * R * 0.45, EASE3D.inOutSine(ph));
    return { x, y: lane + Math.sin(ph * 9 + i) * 4, a: charging * Math.min(1, Math.sin(Math.PI * ph) * 2.5) };
  });
  const parked = Math.round(soc * 26); // ions stored between graphite layers grow with state of charge
  const tanY = R * 0.72;
  return (
    <g opacity={k}>
      {/* magnifier cone from the cut face */}
      <path d={`M ${from.x} ${from.y - 10} L ${cx - R * 0.7} ${cy - tanY} M ${from.x} ${from.y + 10} L ${cx - R * 0.7} ${cy + tanY}`} stroke="#C6F432" strokeOpacity={0.5} strokeWidth={2} />
      <circle cx={from.x} cy={from.y} r={14} fill="none" stroke="#C6F432" strokeWidth={3} />
      <defs>
        <clipPath id="bat-mag">
          <circle cx={cx} cy={cy} r={R} />
        </clipPath>
      </defs>
      <g clipPath="url(#bat-mag)">
        <rect x={cx - R} y={cy - R} width={2 * R} height={2 * R} fill="#0E1015" />
        {/* cathode: oxide grains on aluminium foil */}
        <rect x={bandC[0]} y={cy - R} width={R * 0.12} height={2 * R} fill="#C9CED6" />
        {Array.from({ length: 70 }, (_, i) => {
          const gx = bandC[0] + R * 0.16 + ((i * 37) % 100) / 100 * (bandC[1] - bandC[0] - R * 0.2);
          const gy = cy - R + ((i * 61) % 100) / 100 * 2 * R;
          return <circle key={i} cx={gx} cy={gy} r={10 + (i % 3) * 3} fill="#7F8DA6" opacity={0.9} />;
        })}
        {/* separator: porous film */}
        <rect x={bandS[0]} y={cy - R} width={bandS[1] - bandS[0]} height={2 * R} fill="#E9E6DC" opacity={0.14} />
        {Array.from({ length: 22 }, (_, i) => (
          <line key={i} x1={bandS[0] + ((i * 29) % 100) / 100 * (bandS[1] - bandS[0])} x2={bandS[0] + ((i * 29 + 17) % 100) / 100 * (bandS[1] - bandS[0])} y1={cy - R} y2={cy + R} stroke="#E9E6DC" strokeOpacity={0.18} strokeWidth={2} />
        ))}
        {/* anode: graphite layers on copper foil */}
        {lanes.map((y, i) => (
          <rect key={i} x={bandA[0]} y={y + 9} width={bandA[1] - bandA[0]} height={9} fill="#3A3C44" />
        ))}
        <rect x={bandA[1] - R * 0.12} y={cy - R} width={R * 0.12} height={2 * R} fill="#C08550" />
        {Array.from({ length: parked }, (_, i) => (
          <circle key={`p${i}`} cx={bandA[0] + R * 0.1 + ((i * 41) % 100) / 100 * (bandA[1] - bandA[0] - R * 0.3)} cy={lanes[i % lanes.length]} r={6} fill="#C6F432" opacity={0.75} />
        ))}
        {ions.map((p, i) => (
          <g key={i} opacity={p.a}>
            <circle cx={p.x} cy={p.y} r={9} fill="#C6F432" />
            <text x={p.x} y={p.y + 5} textAnchor="middle" fontFamily={FONT_MONO} fontWeight={700} fontSize={13} fill="#0E1015">+</text>
          </g>
        ))}
      </g>
      <circle cx={cx} cy={cy} r={R} fill="none" stroke="#C6F432" strokeWidth={3} />
      <g fontFamily={FONT_MONO} fontWeight={700} fontSize={18} textAnchor="middle" letterSpacing="0.02em">
        <text x={(bandC[0] + bandC[1]) / 2 - 4} y={cy + R + 38} fill="#AEB8CC">CATHODE</text>
        <text x={(bandS[0] + bandS[1]) / 2} y={cy + R + 38} fill="#E9E6DC">SEPARATOR</text>
        <text x={(bandA[0] + bandA[1]) / 2 + 6} y={cy + R + 38} fill="#E3A77A">ANODE</text>
      </g>
      <text x={cx} y={cy - R - 22} textAnchor="middle" fontFamily={FONT_MONO} fontSize={22} fill="#C6F432">Li⁺ → anode, speed = current</text>
    </g>
  );
};

export const BatteryCombo: SceneComponent = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const cut = seg(t, 0.15, 0.9, EASE3D.smoother);
  const u = clamp01((t - T0) / (T1 - T0));
  const m = ccv(u);
  const charging = seg(t, T0, 0.3, EASE3D.linear) * (1 - seg(t, T1 - 0.1, 0.4, EASE3D.linear));
  // ion clock = integrated current (normalised charge): ions move fast in CC, slow down as CV tapers
  const clock = m.soc * 4.2;
  // cell on the left third, upper half: look-at offset along the camera's right vector (yaw ≈ 38°) and down
  const pose: CamPose = orbitMove({ target: [0, 0, 0], dist: [13.4, 12.6], yaw: [30, 46], pitch: [16, 22], fov: 30, start: 0, dur: 6, ease: EASE3D.inOutSine, lookOffset: [0.74, -1.1, -0.58] }, t);
  const cam = makeCamera(pose, width, height);
  const cutPt = projectPoint(pose, [0.37, 0.15, 0.004] as V3, width, height, cam);
  const plus = projectPoint(pose, [0, H / 2 + 0.16, 0] as V3, width, height, cam);
  const minus = projectPoint(pose, [RC * 0.7, -H / 2, RC * 0.7] as V3, width, height, cam);
  const cx = 64;
  const cy = 1160;
  const phase = u < CV_AT ? "CONSTANT CURRENT" : "CONSTANT VOLTAGE";
  const magK = seg(t, 0.9, 0.5, EASE3D.enter);
  return (
    <AbsoluteFill style={{ background: "#07070A" }}>
      <Scene3D camera={pose} background={{ top: "#1C1E24", bottom: "#060608", glow: { color: "rgba(198,244,50,0.06)", x: 0.3, y: 0.32, r: 0.55 } }} env="studio" envIntensity={0.7} exposure={1.05} post={{ bloom: { strength: 0.4, radius: 0.45, threshold: 2.6 }, clamp: 2.5, vignette: 0.4, grain: 0.025 }}>
        <Lights rig="product" intensity={1} shadowRadius={6} />
        <Cell cut={cut} />
        <Particles count={420} fn={ions(clock, charging)} size={0.04} color={LIME} intensity={1.6} core={0.6} seed={21} maxPx={12} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -H / 2 - 0.03, 0]} receiveShadow>
          <circleGeometry args={[3, 64]} />
          <shadowMaterial opacity={0.35} />
        </mesh>
      </Scene3D>
      <Kicker n="06" text="3D + DATA · LI-ION CHARGING" />
      {/* state of charge: big tabular number tied to ∫I */}
      <div style={{ position: "absolute", right: 64, top: 300, textAlign: "right", fontFamily: `"${FONT_SANS}"`, color: INK }}>
        <div style={{ fontSize: 132, fontWeight: 700, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
          {Math.round(m.soc * 100)}
          <span style={{ fontSize: 62, color: MUTED }}>%</span>
        </div>
        <div style={{ fontFamily: `"${FONT_MONO}"`, fontSize: 24, color: MUTED, marginTop: 8 }}>STATE OF CHARGE</div>
      </div>
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        {/* terminals: + cap (cathode side), − can (anode side) */}
        <g fontFamily={FONT_MONO} fontWeight={700} fontSize={26} opacity={seg(t, 0.3, 0.5, EASE3D.enter)}>
          <text x={plus.x - 34} y={plus.y - 18} textAnchor="end" fill={INK}>+</text>
          <text x={minus.x + 30} y={minus.y + 34} fill={INK}>−  can</text>
        </g>
        <Magnifier cx={810} cy={770} R={190} clock={clock} soc={m.soc} charging={charging} k={magK} from={cutPt} />
        <g transform={`translate(${cx} ${cy})`}>
          <rect x={-24} y={-86} width={W_CH + 48} height={H_CH + 160} rx={22} fill="rgba(14,15,19,0.82)" stroke="#2A2C33" />
          <text x={0} y={-36} fontFamily={FONT_MONO} fontWeight={700} fontSize={28} fill={u > 0 ? INK : MUTED} letterSpacing="0.06em">
            {u > 0 ? phase : "READY TO CHARGE"}
          </text>
          <text x={W_CH} y={-36} textAnchor="end" fontFamily={FONT_MONO} fontSize={24} fill={MUTED}>
            time (compressed) →
          </text>
          {[0.25, 0.5, 0.75, 1].map((g) => (
            <line key={g} x1={0} x2={W_CH} y1={H_CH - g * H_CH} y2={H_CH - g * H_CH} stroke="#23252B" strokeWidth={2} />
          ))}
          <line x1={0} x2={W_CH} y1={H_CH} y2={H_CH} stroke="#4A4C55" strokeWidth={2} />
          <line x1={0} x2={0} y1={0} y2={H_CH} stroke="#4A4C55" strokeWidth={2} />
          {/* CC | CV divider */}
          <line x1={CV_AT * W_CH} x2={CV_AT * W_CH} y1={0} y2={H_CH} stroke="#4A4C55" strokeDasharray="8 8" strokeWidth={2} opacity={seg(u, CV_AT - 0.02, 0.06, EASE3D.linear)} />
          <path d={path((x) => ccv(x).V * 0.92, u)} fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          <path d={path((x) => ccv(x).I * 0.62, u)} fill="none" stroke={LIME} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
          {u > 0 ? (
            <g>
              <circle cx={u * W_CH} cy={H_CH - m.V * 0.92 * H_CH} r={10} fill={INK} />
              <circle cx={u * W_CH} cy={H_CH - m.I * 0.62 * H_CH} r={11} fill={LIME} />
            </g>
          ) : null}
          <g fontFamily={FONT_MONO} fontSize={26} fontWeight={700}>
            <text x={0} y={H_CH + 50} fill={INK}>
              — VOLTAGE
            </text>
            <text x={240} y={H_CH + 50} fill={LIME}>
              — CURRENT
            </text>
          </g>
        </g>
      </svg>
    </AbsoluteFill>
  );
};
