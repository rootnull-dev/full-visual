// Benchmark 5 — particle scientific visualisation (Three.js, ~34k deterministic particles).
// Two-source interference on a surface: height = Σ A(r)·sin(k·r − ω·t) for each source, only inside each expanding
// wavefront. Source B switches on later, so the viewer sees a single ring pattern turn into the interference pattern:
// constructive ridges where path difference = nλ, still "nodal lines" where it is (n+½)λ. Physics is exact for the
// model (linear superposition); amplitudes are illustrative.
// Round 2 (critic): the still lines are SHOWN, not asserted. Each point's local amplitude |A·e^{ikr₁} + B·e^{ikr₂}| is
// computed and points where the two waves cancel turn amber and lie flat. Camera higher and steeper, sources mid-frame
// (out of the bottom UI zone), sources no longer blown out, stable label rows, explanation on a readable panel.
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { SceneComponent } from "../../../src/storyboard/SceneContext";
import { Callouts3D, EASE3D, Particles, Scene3D, clamp01, lerp, orbitMove, seg, type CamPose, type ParticleFn, type V3 } from "../../../src/three";
import { FONT_SANS } from "../../../src/themes/fonts";
import { AMBER, CYAN, INK, Kicker } from "./shared";

const NX = 150;
const NZ = 225;
const SX = 2.6; // half extent x
const Z0 = 2.9; // front edge (near camera)
const Z1 = -4.6; // far edge
const LAMBDA = 0.5;
const K = (2 * Math.PI) / LAMBDA;
const C = 1.7; // wave speed (units/s)
const W = K * C;
const D = 1.1; // source separation
const SRC_A: V3 = [-D / 2, 0, 2.2];
const SRC_B: V3 = [D / 2, 0, 2.2];
const T_A = -1.6; // A already running at frame 0 (finished first frame)
const T_B = 1.4;

function parts(x: number, z: number, t: number) {
  const one = (s: V3, t0: number) => {
    const dt = t - t0;
    if (dt <= 0) return { h: 0, a: 0, ph: 0 };
    const r = Math.hypot(x - s[0], z - s[2]);
    const front = clamp01((C * dt - r) / 0.35); // soft leading edge
    // 2D (circular) waves: amplitude falls as 1/√r
    const a = front / Math.sqrt(1 + 2.2 * r);
    return { h: a * Math.sin(K * r - W * dt), a, ph: K * r - W * dt };
  };
  const A = one(SRC_A, T_A);
  const B = one(SRC_B, T_B);
  // local amplitude of the sum (phasor addition) → 0 on the nodal lines
  const amp = Math.sqrt(Math.max(0, A.a * A.a + B.a * B.a + 2 * A.a * B.a * Math.cos(A.ph - B.ph)));
  const both = Math.min(A.a, B.a) / Math.max(1e-6, Math.max(A.a, B.a)); // 0..1: are both waves present here?
  return { h: A.h + B.h, amp, ref: A.a + B.a, both };
}

function surface(t: number): ParticleFn {
  return (i, r, o) => {
    const ix = i % NX;
    const iz = Math.floor(i / NX);
    const x = -SX + (ix / (NX - 1)) * 2 * SX + (r[0] - 0.5) * 0.008;
    const z = Z0 + (iz / (NZ - 1)) * (Z1 - Z0) + (r[1] - 0.5) * 0.008;
    const f = parts(x, z, t);
    const h = f.h;
    o.x = x;
    o.z = z;
    o.y = h * 0.32;
    // colour by height: troughs deep blue → crests white-cyan
    const u = clamp01(0.5 + h * 0.9);
    const hot = clamp01((h - 0.85) / 0.5) * 0.4;
    let cr = lerp(0.07, 0.75, u * u) + hot;
    let cg = lerp(0.16, 0.95, u) + hot * 1.1;
    let cb = lerp(0.5, 1.0, u) + hot * 0.4;
    // nodal (still) lines: both waves present and their sum's amplitude ≈ 0 → amber
    const still = f.both * clamp01(1.25 - f.amp / Math.max(1e-6, 0.3 * f.ref));
    cr = lerp(cr, 1.25, still);
    cg = lerp(cg, 0.72, still);
    cb = lerp(cb, 0.2, still);
    o.r = cr;
    o.g = cg;
    o.b = cb;
    o.size = 0.75 + 0.6 * Math.abs(h) + 0.9 * still;
    // fade the far edge into darkness (depth cue), keep the near field crisp
    const far = clamp01((z - Z1) / 2.2);
    o.alpha = Math.max(0.35 + 0.65 * Math.min(1, Math.abs(h) * 1.6 + 0.15), still) * far;
  };
}

/** nodal-line point (path difference λ/2) at distance `dist` in front of the sources, and the centre (constructive) */
function anchorsAt(dist: number): { nodal: V3; centre: V3 } {
  const theta = Math.asin(LAMBDA / 2 / D);
  const z = SRC_A[2] - dist;
  return { nodal: [Math.tan(theta) * dist, 0.02, z], centre: [0, 0.32 * 0.9, z] };
}

export const WaveInterference: SceneComponent = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const bOn = seg(t, T_B - 0.1, 0.4, EASE3D.enter);
  const pose: CamPose = orbitMove({ target: [0, 0, 0.9], dist: [8.6, 7.9], yaw: [-10, 8], pitch: [58, 50], fov: 34, start: 0, dur: 6, ease: EASE3D.inOutSine, lookOffset: [0, 0, -0.35] }, t);
  const a = anchorsAt(3.4);
  const bob = (t0: number) => (t > t0 ? Math.sin(-W * (t - t0)) * 0.32 * 0.6 : 0);
  const srcY = (t0: number) => 0.08 + bob(t0);
  // anchors follow the bobbing source spheres; fixed slots so labels never re-sort
  const items = [
    { anchor: [SRC_A[0], srcY(T_A), SRC_A[2]] as V3, label: "SOURCE A", side: "left" as const, k: seg(t, 0.2, 0.7, EASE3D.linear), slot: 1 },
    { anchor: [SRC_B[0], srcY(T_B), SRC_B[2]] as V3, label: "SOURCE B", side: "right" as const, k: seg(t, T_B, 0.7, EASE3D.linear), slot: 1 },
    { anchor: a.centre, label: "WAVES ADD", side: "left" as const, k: seg(t, 3.5, 0.7, EASE3D.linear), color: CYAN, slot: 0 },
    { anchor: a.nodal, label: "WAVES CANCEL", side: "right" as const, k: seg(t, 3.9, 0.7, EASE3D.linear), color: AMBER, slot: 0 },
  ];
  return (
    <AbsoluteFill style={{ background: "#020308" }}>
      <Scene3D camera={pose} background={{ top: "#060914", bottom: "#010103", glow: { color: "rgba(60,110,220,0.16)", x: 0.5, y: 0.6, r: 0.8 } }} env="none" shadows={false} exposure={1} post={{ bloom: { strength: 0.5, radius: 0.5, threshold: 1.5 }, clamp: 3, vignette: 0.45, grain: 0.02 }}>
        <Particles count={NX * NZ} fn={surface(t)} size={0.03} color="#ffffff" intensity={1.1} core={0.4} seed={2} maxPx={9} />
        {[
          [SRC_A, T_A, 1],
          [SRC_B, T_B, bOn],
        ].map(([s, t0, k], i) => (
          <mesh key={i} position={[(s as V3)[0], srcY(t0 as number), (s as V3)[2]]} scale={0.001 + (k as number)}>
            <sphereGeometry args={[0.05, 24, 16]} />
            <meshBasicMaterial color={[0.95, 0.98, 1.0]} toneMapped />
          </mesh>
        ))}
      </Scene3D>
      <Callouts3D pose={pose} width={width} height={height} items={items} accent={CYAN} fontSize={32} layout="column" band={[height * 0.42, height * 0.76]} panel="rgba(2,6,16,0.9)" />
      <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 470, background: "linear-gradient(#020308 0%, rgba(2,3,8,0.9) 60%, rgba(2,3,8,0) 100%)" }} />
      <Kicker n="05" text="PHYSICS · WAVE INTERFERENCE" color={CYAN} />
      <div style={{ position: "absolute", left: 64, right: 64, top: 300, fontFamily: `"${FONT_SANS}"`, fontSize: 34, fontWeight: 600, color: INK, lineHeight: 1.45, opacity: seg(t, 4.2, 0.6, EASE3D.enter) }}>
        <div>
          <span style={{ color: CYAN }}>Crest meets crest:</span> the waves add.
        </div>
        <div>
          <span style={{ color: AMBER }}>Crest meets trough:</span> they cancel, the water stays still.
        </div>
      </div>
    </AbsoluteFill>
  );
};
