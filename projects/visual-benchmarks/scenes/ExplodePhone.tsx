// Benchmark 1 — realistic hardware exploded view (Three.js).
// A generic, original smartphone built procedurally (no model download, not any specific product). Six layers lift
// apart along the stacking axis while the camera pulls back and orbits; projected callouts name each layer.
// Round 2: frame 0 is already partly exploded and fills ~70 % of the frame; the cover glass refracts and has a lit edge;
// anchors sit on the part they name (glass front edge, bare battery shell); HDR clamp 3 stops the frame-corner glare.
// Round 3: white studio look (the set had five dark scenes), labels ride level with their layer ("track" layout, so no
// leader crosses another part), glass gets a sheen layer so it reads clear on any background, back glass labelled,
// labels from 0.3 s, wider orbit so layer thickness reads.
import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { SceneComponent } from "../../../src/storyboard/SceneContext";
import { Callouts3D, ContactShadows, EASE3D, Lights, Scene3D, explodeOffset, fitDistance, material, noiseTexture, orbitMove, seg, type CamPose, type V3 } from "../../../src/three";
import { rng } from "../../../src/three/timing";
import { Kicker } from "./shared";

const ACCENT = "#E4572E";
const INK_DARK = "#15171C";

const L = 1.5; // long side (x)
const W = 0.74; // short side (z)
const SPACING = 0.44;

function roundedRectShape(w: number, d: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/** Original wallpaper + generic home-screen grid (rounded-rect alpha so the panel corners stay round). */
function screenTexture() {
  const c = document.createElement("canvas");
  c.width = 1536;
  c.height = 760;
  const g = c.getContext("2d")!;
  const R = 70;
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, R);
  g.clip();
  const lin = g.createLinearGradient(0, 0, c.width, c.height);
  lin.addColorStop(0, "#0C1A12");
  lin.addColorStop(0.55, "#1E3A1C");
  lin.addColorStop(1, "#C6F432");
  g.fillStyle = lin;
  g.fillRect(0, 0, c.width, c.height);
  const rad = g.createRadialGradient(c.width * 0.75, c.height * 0.3, 0, c.width * 0.75, c.height * 0.3, c.width * 0.6);
  rad.addColorStop(0, "rgba(255,255,255,0.35)");
  rad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rad;
  g.fillRect(0, 0, c.width, c.height);
  // icons (landscape texture: the phone's long axis is x)
  const r = rng(11);
  for (let col = 0; col < 6; col++)
    for (let row = 0; row < 4; row++) {
      const x = 330 + col * 170;
      const y = 120 + row * 150;
      g.fillStyle = `hsla(${Math.floor(r() * 360)}, 55%, ${55 + r() * 15}%, 0.92)`;
      g.beginPath();
      g.roundRect(x, y, 108, 108, 28);
      g.fill();
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** two soft diagonal highlight bands (studio strip-light reflection) — additive layer over the cover glass */
function sheenTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  const band = (x0: number, w: number, a: number) => {
    const lin = g.createLinearGradient(x0, 0, x0 + w, 0);
    lin.addColorStop(0, "rgba(255,255,255,0)");
    lin.addColorStop(0.5, `rgba(255,255,255,${a})`);
    lin.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = lin;
    g.save();
    g.translate(0, 0);
    g.transform(1, 0, -0.6, 1, 0, 0);
    g.fillRect(x0, 0, w, 256);
    g.restore();
  };
  band(140, 150, 0.9);
  band(330, 40, 0.7);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function labelTexture(text: string, bg: string, fg: string, w = 1024, h = 256) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.font = "700 64px 'JetBrains Mono', monospace";
  g.fillText(text, 60, 110);
  g.font = "400 34px 'JetBrains Mono', monospace";
  g.fillText("3.87 V  ·  RECHARGEABLE  ·  DO NOT PUNCTURE", 60, 175);
  g.fillStyle = "rgba(255,255,255,0.12)";
  for (let i = 0; i < 9; i++) g.fillRect(w - 260 + i * 26, 40, 12, h - 80);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const Phone: React.FC<{ k: number; t: number }> = ({ k, t }) => {
  const geo = useMemo(() => {
    const glass = new RoundedBoxGeometry(L, 0.022, W, 6, 0.011);
    const panel = new RoundedBoxGeometry(L - 0.03, 0.03, W - 0.03, 4, 0.012);
    const screenPlane = new THREE.PlaneGeometry(L - 0.07, W - 0.07).rotateX(-Math.PI / 2);
    const frameShape = roundedRectShape(L, W, 0.12);
    frameShape.holes.push(roundedRectShape(L - 0.06, W - 0.06, 0.09) as unknown as THREE.Path);
    const frame = new THREE.ExtrudeGeometry(frameShape, { depth: 0.075, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 4, curveSegments: 24 }).rotateX(Math.PI / 2).translate(0, 0.037, 0);
    const shelf = new RoundedBoxGeometry(L - 0.07, 0.012, W - 0.07, 2, 0.005);
    const board = new RoundedBoxGeometry(0.62, 0.018, 0.6, 2, 0.006);
    const chip = new RoundedBoxGeometry(0.16, 0.022, 0.16, 2, 0.006);
    const ram = new RoundedBoxGeometry(0.1, 0.016, 0.07, 2, 0.004);
    const shield = new RoundedBoxGeometry(0.2, 0.02, 0.24, 2, 0.004);
    const cam = new THREE.CylinderGeometry(0.06, 0.06, 0.06, 40);
    const lens = new THREE.CylinderGeometry(0.038, 0.038, 0.01, 40);
    const battery = new RoundedBoxGeometry(0.8, 0.05, 0.6, 4, 0.02);
    const sticker = new THREE.PlaneGeometry(0.72, 0.18).rotateX(-Math.PI / 2);
    const back = new RoundedBoxGeometry(L, 0.024, W, 6, 0.011);
    const bump = new RoundedBoxGeometry(0.36, 0.03, 0.36, 5, 0.08);
    const ring = new THREE.TorusGeometry(0.068, 0.012, 16, 48).rotateX(Math.PI / 2);
    const lensBig = new THREE.CylinderGeometry(0.06, 0.06, 0.012, 48);
    const bezelShape = roundedRectShape(L - 0.004, W - 0.004, 0.1);
    bezelShape.holes.push(roundedRectShape(L - 0.08, W - 0.08, 0.07) as unknown as THREE.Path);
    const bezel = new THREE.ShapeGeometry(bezelShape, 24).rotateX(-Math.PI / 2);
    const rimShape = roundedRectShape(L + 0.002, W + 0.002, 0.112);
    rimShape.holes.push(roundedRectShape(L - 0.014, W - 0.014, 0.104) as unknown as THREE.Path);
    const glassRim = new THREE.ExtrudeGeometry(rimShape, { depth: 0.02, bevelEnabled: false, curveSegments: 24 }).rotateX(Math.PI / 2).translate(0, 0.01, 0);
    const sheenPlane = new THREE.PlaneGeometry(L - 0.03, W - 0.03).rotateX(-Math.PI / 2);
    const coilPad = new THREE.CylinderGeometry(0.25, 0.25, 0.008, 64);
    const coilRings = Array.from({ length: 9 }, (_, i) => new THREE.TorusGeometry(0.09 + i * 0.017, 0.0045, 8, 96).rotateX(Math.PI / 2));
    return { sheenPlane, glassRim, bezel, coilPad, coilRings, glass, panel, screenPlane, frame, shelf, board, chip, ram, shield, cam, lens, battery, sticker, back, bump, ring, lensBig };
  }, []);
  const mat = useMemo(() => {
    const scr = screenTexture();
    return {
      // thick-ish slab so refraction visibly bends the panel underneath; faint blue-grey attenuation = real cover glass
      glass: new THREE.MeshPhysicalMaterial({ color: "#eaf2ff", metalness: 0, roughness: 0.02, transmission: 1, thickness: 0.12, ior: 1.52, attenuationColor: new THREE.Color("#9fb6c8"), attenuationDistance: 0.6, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, envMapIntensity: 2.4 }),
      sheen: new THREE.MeshBasicMaterial({ map: sheenTexture(), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
      glassEdge: new THREE.MeshPhysicalMaterial({ color: "#cfe0ea", metalness: 0, roughness: 0.15, transmission: 0.4, thickness: 0.05, clearcoat: 1, envMapIntensity: 2 }),
      bezel: new THREE.MeshBasicMaterial({ color: "#050506" }),
      coil: material("copper"),
      coilPad: material("mattePlastic", { color: "#1B1C21" }),
      panel: material("rubber", { color: "#0A0A0C" }),
      screen: new THREE.MeshBasicMaterial({ map: scr, alphaTest: 0.5, toneMapped: true, color: new THREE.Color(1.05, 1.05, 1.05) }),
      frame: material("aluminium", { color: "#B9BEC8" }),
      shelf: material("brushedMetal", { color: "#7D8088" }),
      board: material("pcb", { seed: 5 }),
      chip: material("mattePlastic", { color: "#141417" }),
      lid: material("brushedMetal", { color: "#C9CCD3" }),
      gold: material("gold"),
      cam: material("mattePlastic", { color: "#1A1A1E" }),
      lens: new THREE.MeshPhysicalMaterial({ color: "#05060a", metalness: 0.2, roughness: 0.02, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6, iridescenceThicknessMinimum: 200, iridescenceThicknessMaximum: 600 } as THREE.MeshPhysicalMaterialParameters),
      battery: new THREE.MeshPhysicalMaterial({ color: "#9A9DA4", metalness: 0.55, roughness: 0.58, roughnessMap: noiseTexture(21, 256, 0.25, 0.6) }),
      sticker: new THREE.MeshStandardMaterial({ map: labelTexture("LI-ION POLYMER CELL", "#16171B", "#E9E9E6"), roughness: 0.6 }),
      back: new THREE.MeshPhysicalMaterial({ color: "#1E2638", metalness: 0.1, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }),
      bump: new THREE.MeshPhysicalMaterial({ color: "#3A4560", metalness: 0.1, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.04 }),
      ring: material("chrome"),
    };
  }, []);
  // layer order: index 0 = top (cover glass)
  const off = (i: number) => explodeOffset(5 - i, 6, k, SPACING, 0.1);
  // a slight drift-apart tilt makes the separation read in depth (layers aren't perfectly coplanar)
  const tilt = (i: number) => (i - 2.5) * 0.018 * k;
  return (
    <group rotation={[0, 0, 0]}>
      {/* 0 cover glass */}
      <group position={[0, 0.115 + off(0), 0]} rotation={[0, 0, tilt(0)]}>
        <mesh geometry={geo.bezel} material={mat.bezel} position={[0, -0.0112, 0]} />
        <mesh geometry={geo.glass} material={mat.glass} renderOrder={3} />
        {/* polished glass edge: a thin rim that catches the strip lights, so the slab reads as glass, not an outline */}
        <mesh geometry={geo.glassRim} material={mat.glassEdge} />
        <mesh geometry={geo.sheenPlane} material={mat.sheen} position={[0, 0.0125, 0]} renderOrder={4} />
      </group>
      {/* 1 display */}
      <group position={[0, 0.085 + off(1), 0]} rotation={[0, 0, tilt(1)]}>
        <mesh geometry={geo.panel} material={mat.panel} castShadow />
        <mesh geometry={geo.screenPlane} material={mat.screen} position={[0, 0.0155, 0]} />
      </group>
      {/* 2 aluminium frame + mid shelf */}
      <group position={[0, 0.0 + off(2), 0]} rotation={[0, 0, tilt(2)]}>
        <mesh geometry={geo.frame} material={mat.frame} castShadow receiveShadow />
        <mesh geometry={geo.shelf} material={mat.shelf} position={[0, -0.01, 0]} receiveShadow />
        {[-0.25, 0.05].map((x, i) => (
          <mesh key={i} position={[x, 0, -W / 2 - 0.006]} material={mat.frame}>
            <boxGeometry args={[i ? 0.12 : 0.18, 0.022, 0.016]} />
          </mesh>
        ))}
      </group>
      {/* 3 logic board + cameras */}
      <group position={[0.38, -0.06 + off(3), 0]} rotation={[0, 0, tilt(3)]}>
        <mesh geometry={geo.board} material={mat.board} castShadow receiveShadow />
        <mesh geometry={geo.chip} material={mat.chip} position={[-0.05, 0.02, 0.05]} castShadow />
        <mesh geometry={geo.shield} material={mat.lid} position={[0.15, 0.019, -0.12]} castShadow />
        {[[-0.2, 0.17], [-0.2, -0.08], [0.06, -0.2]].map(([x, z], i) => (
          <mesh key={i} geometry={geo.ram} material={i === 2 ? mat.gold : mat.chip} position={[x, 0.017, z]} castShadow />
        ))}
        {[[0.2, 0.17], [0.2, 0.02]].map(([x, z], i) => (
          <group key={i} position={[x, 0.035, z]}>
            <mesh geometry={geo.cam} material={mat.cam} castShadow />
            <mesh geometry={geo.lens} material={mat.lens} position={[0, 0.032, 0]} />
          </group>
        ))}
      </group>
      {/* 4 battery */}
      <group position={[-0.28, -0.075 + off(4), 0]} rotation={[0, 0, tilt(4)]}>
        <mesh geometry={geo.battery} material={mat.battery} castShadow receiveShadow />
        <mesh geometry={geo.sticker} material={mat.sticker} position={[0, 0.0255, 0.12]} />
      </group>
      {/* 5 back glass + camera bump */}
      <group position={[0, -0.125 + off(5), 0]} rotation={[0, 0, tilt(5)]}>
        <mesh geometry={geo.back} material={mat.back} castShadow receiveShadow />
        {/* wireless charging coil on the inside of the back glass */}
        <group position={[-0.12, 0.016, 0]}>
          <mesh geometry={geo.coilPad} material={mat.coilPad} receiveShadow />
          {geo.coilRings.map((g, i) => (
            <mesh key={i} geometry={g} material={mat.coil} position={[0, 0.006, 0]} castShadow />
          ))}
        </group>
        <mesh geometry={geo.bump} material={mat.bump} position={[0.52, -0.024, 0.13]} castShadow />
        {[[0.6, 0.21], [0.6, 0.05], [0.44, 0.13]].map(([x, z], i) => (
          <group key={i} position={[x, -0.04, z]}>
            <mesh geometry={geo.ring} material={mat.ring} />
            <mesh geometry={geo.lensBig} material={mat.lens} position={[0, -0.002, 0]} />
          </group>
        ))}
      </group>
    </group>
  );
};

/** world-space anchors (right/left edge of each layer) for the callouts, matching the layer offsets above */
function anchors(k: number): Array<{ p: V3; label: string; side: "left" | "right" }> {
  const off = (i: number) => explodeOffset(5 - i, 6, k, SPACING, 0.1);
  return [
    { p: [-0.62, 0.126 + off(0), -W / 2 + 0.04], label: "COVER GLASS", side: "left" },
    { p: [0.7, 0.1 + off(1), 0.3], label: "OLED PANEL", side: "right" },
    { p: [-0.74, 0.0 + off(2), 0.2], label: "ALUMINIUM FRAME", side: "left" },
    { p: [0.36, -0.04 + off(3), 0.3], label: "LOGIC BOARD", side: "right" },
    { p: [-0.56, -0.05 + off(4), -0.12], label: "BATTERY CELL", side: "left" },
    { p: [0.08, -0.1 + off(5), -0.06], label: "CHARGING COIL", side: "right" },
    { p: [-0.68, -0.113 + off(5), 0.3], label: "BACK GLASS", side: "left" },
  ];
}

export const ExplodePhone: SceneComponent = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  // finished first frame: layers already 35 % apart, then the stack opens fully
  const k = 0.35 + 0.65 * seg(t, 0.2, 2.0, EASE3D.smoother);
  const yC = 0; // stack centre
  const fitA = fitDistance(1.0, 30, width / height, 0.95);
  const fitB = fitDistance(1.25, 30, width / height, 0.92);
  // distance follows the explode (no zoom overshoot), the orbit runs the whole shot
  const d = fitA + (fitB - fitA) * ((k - 0.35) / 0.65);
  const pose: CamPose = orbitMove(
    { target: [0, yC, 0], dist: [d, d], yaw: [-70, -36], pitch: [38, 28], fov: 30, start: 0, dur: 6, ease: EASE3D.inOutSine, lookOffset: [0, -0.04, 0], drift: 0.004, seed: 3 },
    t,
  );
  const items = anchors(k).map((a, i) => ({ anchor: a.p, label: a.label, side: a.side, k: seg(t, 0.3 + i * 0.12, 0.6, EASE3D.linear) }));
  return (
    <AbsoluteFill style={{ background: "#E6E6E4" }}>
      <Scene3D camera={pose} background={{ top: "#F4F4F2", bottom: "#D7D8D6", glow: { color: "rgba(255,255,255,0.7)", x: 0.5, y: 0.42, r: 0.6 } }} env="room" envIntensity={0.7} exposure={1.0} post={{ bloom: { strength: 0.2, radius: 0.4, threshold: 3 }, clamp: 2.5, vignette: 0.12, grain: 0.015 }}>
        <Lights rig="product" intensity={1} sweep={0.2 + 0.6 * seg(t, 0, 6, EASE3D.inOutSine)} shadowRadius={8} />
        <Phone k={k} t={t} />
        <ContactShadows y={-0.16 - SPACING * 2.5 * k - 0.02} size={4} far={1.4} opacity={0.45} blur={3} />
      </Scene3D>
      <Callouts3D pose={pose} width={width} height={height} items={items} accent={ACCENT} fontSize={32} layout="track" ink={INK_DARK} panel="rgba(255,255,255,0.94)" />
      <Kicker n="01" text="HARDWARE · EXPLODED VIEW" title="What's inside a phone" look="sans" color={ACCENT} ink={INK_DARK} />
    </AbsoluteFill>
  );
};
