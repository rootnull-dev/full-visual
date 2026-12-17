// Benchmark 2 — microscopic technical mechanism (Three.js + particles + DOF).
// Schematic NMOS transistor cross-section (not to scale). Physics shown (standard textbook behaviour):
//  gate off → electrons sit in the n+ source/drain wells, no channel;
//  positive gate voltage → holes in the p-type substrate are pushed away from the surface, a thin n-type inversion
//  layer (the channel) forms under the gate oxide, electrons drift source → drain.
// Round 2: holes fill the whole p-substrate and a depletion region opens under the gate; label says ELECTRONS FLOW
// (conventional current runs the other way); source and drain wells hold equal, calmer electron clouds; every label and
// readout sits inside the Instagram safe area.
// Round 3: channel glow capped (individual electrons readable), fewer drifting electrons, metal contacts labelled, a real
// orbit (the section face turns toward camera), dots kept on the face so none poke past the block edge.
import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { SceneComponent } from "../../../src/storyboard/SceneContext";
import { Callouts3D, EASE3D, Lights, Particles, Scene3D, fitDistance, hdr, lerp, material, noiseTexture, orbitMove, seg, type CamPose, type ParticleFn } from "../../../src/three";
import { FONT_MONO } from "../../../src/themes/fonts";
import { AMBER, CYAN, INK, Kicker, MUTED } from "./shared";

const X = 1.6; // half width
const Z = 0.62; // half depth
const WELL = { x0: 0.62, y: -0.34 }; // wells span |x| ∈ [0.62, 1.6], depth 0.34
const T_ON = 1.3; // gate voltage on (s)
const T_CH = 1.9; // channel formed
const T_FLOW = 2.3; // electrons start drifting

const Device: React.FC<{ on: number; ch: number }> = ({ on, ch }) => {
  const g = useMemo(() => {
    const box = (w: number, h: number, d: number, r = 0.006) => new RoundedBoxGeometry(w, h, d, 2, r);
    return {
      sub: box(2 * X, 1.1, 2 * Z, 0.01),
      well: box(X - WELL.x0, -WELL.y, 2 * Z + 0.004),
      oxide: box(1.3, 0.05, 2 * Z),
      gate: box(1.16, 0.3, 2 * Z - 0.08, 0.012),
      contact: new THREE.CylinderGeometry(0.11, 0.11, 0.62, 40),
      line: box(0.62, 0.1, 2 * Z - 0.06, 0.01),
      channel: new THREE.BoxGeometry(1.22, 0.035, 2 * Z + 0.006),
    };
  }, []);
  const m = useMemo(
    () => ({
      sub: new THREE.MeshPhysicalMaterial({ color: "#4B4560", roughness: 0.55, metalness: 0.1, roughnessMap: noiseTexture(31, 256, 0.3, 0.6), clearcoat: 0.4, clearcoatRoughness: 0.4 }),
      well: new THREE.MeshPhysicalMaterial({ color: "#1F5F7A", roughness: 0.45, metalness: 0.1, clearcoat: 0.5 }),
      oxide: new THREE.MeshPhysicalMaterial({ color: "#e8f4ff", roughness: 0.05, transmission: 1, thickness: 0.05, ior: 1.46, envMapIntensity: 1.5 }),
      gate: material("gold"),
      contact: material("brushedMetal", { color: "#9BA0AA" }),
      line: material("copper"),
      channel: new THREE.MeshBasicMaterial({ color: hdr(CYAN, 0.7), transparent: true, opacity: 0, depthWrite: false, toneMapped: true }),
    }),
    [],
  );
  m.channel.opacity = 0.45 * ch;
  m.gate.emissive = new THREE.Color(AMBER);
  m.gate.emissiveIntensity = 0.18 * on;
  return (
    <group>
      <mesh geometry={g.sub} material={m.sub} position={[0, -0.55, 0]} receiveShadow castShadow />
      <mesh geometry={g.well} material={m.well} position={[-(WELL.x0 + X) / 2, WELL.y / 2 + 0.002, 0]} />
      <mesh geometry={g.well} material={m.well} position={[(WELL.x0 + X) / 2, WELL.y / 2 + 0.002, 0]} />
      <mesh geometry={g.channel} material={m.channel} position={[0, -0.016, 0]} renderOrder={2} />
      <mesh geometry={g.oxide} material={m.oxide} position={[0, 0.027, 0]} />
      <mesh geometry={g.gate} material={m.gate} position={[0, 0.205, 0.04]} castShadow />
      {/* tungsten contacts up to the first copper layer (one metal level: the upper stack was decoration, removed in round 2) */}
      {[-1.12, 1.12].map((x) => (
        <group key={x}>
          <mesh geometry={g.contact} material={m.contact} position={[x, 0.31, 0]} castShadow />
          <mesh geometry={g.line} material={m.line} position={[x, 0.67, 0.03]} castShadow />
        </group>
      ))}
      <mesh geometry={g.contact} material={m.contact} position={[0, 0.5, 0.04]} scale={[0.8, 0.45, 0.8]} />
      <mesh geometry={g.line} material={m.line} position={[0, 0.67, 0.03]} scale={[1.1, 1, 1]} castShadow />
    </group>
  );
};

/** electrons: resident in the wells + a drifting population once the channel is open */
function electrons(t: number): ParticleFn {
  const flowT = Math.max(0, t - T_FLOW);
  const flowOn = seg(t, T_FLOW, 0.4, EASE3D.linear);
  return (i, r, o) => {
    const jitter = (k: number) => Math.sin(t * (5 + r[k] * 7) + r[(k + 1) % 4] * 40) * 0.012;
    const side = r[0] < 0.5 ? -1 : 1;
    const inWell = (u: number, v: number, w: number) => {
      o.x = side * (WELL.x0 + 0.03 + u * (X - WELL.x0 - 0.06));
      o.y = -0.02 - v * (-WELL.y - 0.05);
      o.z = Z + 0.008 + w * 0.02; // on the section face
    };
    if (i < 1400) {
      inWell(r[1], r[2], r[3]);
      o.x += jitter(0);
      o.y += jitter(1);
      o.z += jitter(2);
      o.size = 0.55 + r[3] * 0.45;
      o.alpha = 0.6;
      return;
    }
    // drifting electrons (start in the source well, follow the channel, sink into the drain well; loop)
    const speed = 0.55 + r[1] * 0.25;
    const u = (r[0] + flowT * speed) % 1;
    const z = Z + 0.008 + r[3] * 0.02;
    const srcX = -(WELL.x0 + 0.05 + r[2] * 0.8);
    const srcY = -0.05 - r[1] * 0.22;
    const dstX = WELL.x0 + 0.05 + r[3] * 0.8;
    const dstY = -0.05 - r[2] * 0.22;
    let x: number;
    let y: number;
    if (u < 0.2) {
      const k = u / 0.2;
      x = lerp(srcX, -0.62, k);
      y = lerp(srcY, -0.018, EASE3D.smoother(k));
    } else if (u < 0.8) {
      const k = (u - 0.2) / 0.6;
      x = lerp(-0.62, 0.62, k);
      y = -0.018 + Math.sin(k * 40 + r[2] * 9) * 0.006;
    } else {
      const k = (u - 0.8) / 0.2;
      x = lerp(0.62, dstX, k);
      y = lerp(-0.018, dstY, EASE3D.smoother(k));
    }
    // before flow: these electrons wait in the source well
    const wx = srcX + jitter(0);
    const wy = srcY + jitter(1);
    o.x = lerp(wx, x, flowOn);
    o.y = lerp(wy, y, flowOn);
    o.z = z + jitter(2);
    o.size = 0.75 + r[2] * 0.4;
    o.alpha = 0.95;
    // brighter in the channel
    const inCh = flowOn * (u > 0.2 && u < 0.8 ? 1 : 0);
    o.r = lerp(0.37, 0.75, inCh);
    o.g = lerp(0.83, 0.97, inCh);
    o.b = 1;
  };
}

/** holes: spread through the whole p-substrate (outside the n+ wells). Gate on → a depletion region opens under the
 *  gate: holes near the surface are pushed down (and slightly outward), leaving a hole-free band below the channel. */
function holes(t: number, on: number): ParticleFn {
  const DEPTH = 1.05;
  return (i, r, o) => {
    let x = (r[0] * 2 - 1) * (X - 0.04);
    let d = 0.03 + r[1] * (DEPTH - 0.06); // depth below the surface
    // not inside the wells: push those down below the well floor
    if (Math.abs(x) > WELL.x0 - 0.02 && d < -WELL.y + 0.04) d = -WELL.y + 0.04 + r[1] * (DEPTH + WELL.y - 0.1);
    // depletion under the gate: remap [0, DEPTH] → [D, DEPTH], D largest at the centre
    const ax = Math.abs(x);
    const D = on * 0.5 * (1 - Math.min(1, Math.max(0, (ax - 0.45) / 0.35)));
    d = D + d * (DEPTH - D) / DEPTH;
    x += Math.sign(x) * on * 0.06 * (1 - Math.min(1, ax / 0.8));
    const j = Math.sin(t * (4 + r[3] * 6) + r[0] * 30) * 0.008;
    o.x = x + j;
    o.y = -d + j * 0.6;
    o.z = Z + 0.015 + r[2] * 0.05;
    o.size = 0.75;
    o.alpha = 0.9;
  };
}

export const MicroTransistor: SceneComponent = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const on = seg(t, T_ON, 0.6, EASE3D.smoother);
  const ch = seg(t, T_CH - 0.3, 0.7, EASE3D.smoother);
  const pose: CamPose = orbitMove(
    { target: [0, -0.2, 0], dist: [fitDistance(1.75, 30, width / height, 0.95), fitDistance(1.68, 30, width / height, 0.95)], yaw: [-24, 4], pitch: [22, 12], fov: 30, start: 0, dur: 6, ease: EASE3D.inOutSine, lookOffset: [0, -0.5, 0] },
    t,
  );
  const camToChannel = Math.hypot(pose.pos[0], pose.pos[1] + 0.02, pose.pos[2] - Z);
  // labels pinned (y) to rows outside the device so no box sits on the region it names
  const items = [
    { anchor: [1.12, 0.67, 0.25] as [number, number, number], label: "METAL CONTACT", side: "right" as const, k: seg(t, 0.95, 0.7, EASE3D.linear), color: AMBER, y: 470 },
    { anchor: [-1.1, -0.17, Z + 0.03] as [number, number, number], label: "SOURCE (n+)", side: "left" as const, k: seg(t, 0.35, 0.7, EASE3D.linear), y: 1250 },
    { anchor: [1.1, -0.17, Z + 0.03] as [number, number, number], label: "DRAIN (n+)", side: "right" as const, k: seg(t, 0.55, 0.7, EASE3D.linear), y: 1250 },
    { anchor: [-0.3, 0.33, Z - 0.05] as [number, number, number], label: "GATE", side: "left" as const, k: seg(t, T_ON - 0.1, 0.7, EASE3D.linear), color: AMBER, y: 470 },
    { anchor: [0.25, -0.017, Z + 0.03] as [number, number, number], label: "CHANNEL", side: "right" as const, k: seg(t, T_CH, 0.7, EASE3D.linear), color: CYAN, y: 1345 },
    { anchor: [-0.05, -0.75, Z + 0.03] as [number, number, number], label: "p-SUBSTRATE", side: "left" as const, k: seg(t, 0.75, 0.7, EASE3D.linear), color: AMBER, y: 1345 },
  ];
  const state = t < T_ON ? 0 : t < T_FLOW ? 1 : 2;
  return (
    <AbsoluteFill style={{ background: "#030407" }}>
      <Scene3D
        camera={pose}
        background={{ top: "#0E1626", bottom: "#020306", glow: { color: "rgba(70,140,200,0.18)", x: 0.5, y: 0.52, r: 0.7 } }}
        env="lab"
        envIntensity={0.7}
        exposure={1.0}
        post={{ bloom: { strength: 0.6, radius: 0.5, threshold: 1.6 }, clamp: 3, dof: { focus: camToChannel, aperture: 0.0012, maxblur: 0.006 }, vignette: 0.45, grain: 0.03 }}
      >
        <Lights rig="lab" intensity={0.9} shadowRadius={6} />
        <Device on={on} ch={ch} />
        <Particles count={1650} fn={electrons(t)} size={0.032} color={CYAN} intensity={1.3} core={0.5} seed={4} maxPx={12} />
        <Particles count={1100} fn={holes(t, on)} size={0.03} color={AMBER} intensity={1.5} core={0.35} seed={9} maxPx={12} />
      </Scene3D>
      <Callouts3D pose={pose} width={width} height={height} items={items} accent={CYAN} fontSize={32} layout="column" panel="rgba(4,10,20,0.88)" />
      <Kicker n="02" text="MICRO · TRANSISTOR SECTION" color={CYAN} />
      {/* state readout: what the gate is doing, in words (no invented voltages) */}
      <div style={{ position: "absolute", left: 64, right: 64, top: 1480, display: "flex", justifyContent: "space-between", alignItems: "center", fontFamily: `"${FONT_MONO}"` }}>
        <div style={{ display: "flex", gap: 14, alignItems: "center", fontSize: 34, fontWeight: 700, color: INK }}>
          <span style={{ width: 22, height: 22, borderRadius: 11, background: state ? AMBER : "#3A3B42", boxShadow: state ? `0 0 18px ${AMBER}` : "none" }} />
          GATE {state ? "ON" : "OFF"}
        </div>
        <div style={{ fontSize: 34, fontWeight: 700, color: state === 2 ? CYAN : MUTED }}>{state === 2 ? "ELECTRONS FLOW →" : state === 1 ? "CHANNEL FORMING" : "NO CHANNEL"}</div>
      </div>
      <div style={{ position: "absolute", left: 64, top: 1546, fontFamily: `"${FONT_MONO}"`, fontSize: 24, color: MUTED, opacity: 0.8 }}>
        <span style={{ color: CYAN }}>●</span> electrons&nbsp;&nbsp;<span style={{ color: AMBER }}>●</span> holes&nbsp;&nbsp;· schematic, not to scale
      </div>
    </AbsoluteFill>
  );
};
