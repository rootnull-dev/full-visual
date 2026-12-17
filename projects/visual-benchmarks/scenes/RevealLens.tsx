// Benchmark 3 — cinematic product reveal (Three.js).
// A generic, original prime lens (lathe geometry, knurled rubber ring, engraved scales, multi-coated front element).
// Round 2 (critic: REJECT): no floor plane (it made a seam), lens fills ~70 % of the frame from frame 0, front element
// toward camera. The glass is transmissive and shows what is inside: three coated inner elements (each reflects the
// ring light at its own depth, with its own coating tint) and a 7-blade aperture. Choreography: low-key 3/4 frame →
// light sweep crosses the coatings while the camera orbits toward the front → glint → three callouts name the parts
// the narration would mention (front element, focus scale, aperture ring) — no title card.
// Round 3: crisp ring reflections (hero env without pre-blur) at three depths + bright satin retainer rings so the inner
// elements read as separate glass; scales repeat around the barrel so the focus callout points at visible numbers;
// leaders routed so none cross (vertical / side routes); fill + rim light separate the barrel from the background.
import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import type { SceneComponent } from "../../../src/storyboard/SceneContext";
import { Callouts3D, EASE3D, Scene3D, fitDistance, hdr, lerp, material, noiseTexture, orbitMove, seg, type CamPose, type V3 } from "../../../src/three";
import { AMBER, Kicker } from "./shared";

const R = 0.56; // barrel radius

function lathe(points: Array<[number, number]>, segs = 128) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs);
}

/** longitudinal knurl ribs: displace a cylinder's side vertices by cos(n·θ) */
function knurled(r: number, h: number, ribs = 96, depth = 0.012) {
  const g = new THREE.CylinderGeometry(r, r, h, ribs * 4, 1, true);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const a = Math.atan2(z, x);
    const k = r + depth * (0.5 + 0.5 * Math.sign(Math.cos(a * ribs)) * Math.min(1, Math.abs(Math.cos(a * ribs)) * 3));
    p.setXYZ(i, Math.cos(a) * k, p.getY(i), Math.sin(a) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** engraved scale around a ring (u = angle). White marks on transparent → used as an emissive-free decal. */
function scaleTexture(marks: string[], color = "#EDEDEA", accent?: string) {
  const c = document.createElement("canvas");
  c.width = 4096;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, c.width, c.height);
  g.font = "600 96px 'JetBrains Mono', monospace";
  g.textAlign = "center";
  const span = c.width * 0.26; // one scale per third of the ring → numbers visible from any turntable angle
  for (const k of [0, 1 / 3, 2 / 3])
    marks.forEach((m, i) => {
      const x = c.width * (0.03 + k) + (i / Math.max(1, marks.length - 1)) * span;
      g.fillStyle = accent && i === marks.length - 1 ? accent : color;
      g.fillText(m, x, 150);
      g.fillRect(x - 3, 175, 6, 50);
    });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const Lens: React.FC<{ glint: number }> = ({ glint }) => {
  const g = useMemo(() => {
    const mount = lathe([[0.0, 0], [0.4, 0], [0.42, 0.02], [0.42, 0.07], [0.46, 0.08], [0.46, 0.1]]);
    const back = lathe([[0.46, 0.1], [0.5, 0.12], [0.51, 0.36], [0.5, 0.37]]);
    const apRing = knurled(0.515, 0.16, 72, 0.008);
    const body = lathe([[0.5, 0.55], [0.535, 0.56], [0.535, 0.74], [0.52, 0.75]]);
    const accent = lathe([[0.537, 0.705], [0.537, 0.722]]);
    const grip = knurled(R, 0.46, 110, 0.014);
    const front = lathe([[0.54, 1.22], [0.552, 1.24], [0.552, 1.5], [0.53, 1.53], [0.47, 1.535], [0.455, 1.5], [0.45, 1.47]]);
    const glass = new THREE.SphereGeometry(0.9, 96, 48, 0, Math.PI * 2, 0, 0.52).translate(0, 1.47 - 0.9 * Math.cos(0.52) + 0.0, 0);
    // inner elements: convex caps at decreasing depth (each reflects the ring light at its own size)
    const elems = [
      { r: 0.42, R: 0.75, y: 1.3 },
      { r: 0.37, R: 0.6, y: 1.12 },
      { r: 0.3, R: 0.5, y: 0.95 },
    ].map((e) => {
      const a = Math.asin(e.r / e.R);
      return new THREE.SphereGeometry(e.R, 96, 24, 0, Math.PI * 2, 0, a).translate(0, e.y - e.R * Math.cos(a), 0);
    });
    const retainers = [1.3, 1.12, 0.95].map((y, i) => new THREE.TorusGeometry([0.43, 0.38, 0.31][i], 0.012, 8, 96).rotateX(Math.PI / 2).translate(0, y, 0));
    // baffle tube (matte black, ribbed) so the inside reads as a deep barrel, not a void
    const baffle = new THREE.CylinderGeometry(0.45, 0.33, 0.85, 96, 8, true).translate(0, 1.05, 0);
    // 7-blade aperture: annulus with a heptagonal opening
    const apShape = new THREE.Shape();
    apShape.absarc(0, 0, 0.36, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    for (let i = 0; i <= 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.2;
      const x = Math.cos(a) * 0.15;
      const z = Math.sin(a) * 0.15;
      if (i === 0) hole.moveTo(x, z);
      else hole.lineTo(x, z);
    }
    apShape.holes.push(hole);
    const aperture = new THREE.ShapeGeometry(apShape, 48).rotateX(-Math.PI / 2).translate(0, 0.82, 0);
    const blades = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2 + 0.2;
      return new THREE.PlaneGeometry(0.004, 0.2).rotateX(-Math.PI / 2).rotateY(-a + Math.PI / 2 - 0.5).translate(Math.cos(a) * 0.24, 0.821, Math.sin(a) * 0.24);
    });
    const inner = [...retainers];
    const scaleBand = new THREE.CylinderGeometry(0.537, 0.537, 0.1, 256, 1, true);
    const scaleBand2 = new THREE.CylinderGeometry(0.555, 0.555, 0.08, 256, 1, true);
    return { mount, back, apRing, body, accent, grip, front, glass, inner, scaleBand, scaleBand2, elems, baffle, aperture, blades };
  }, []);
  const m = useMemo(() => {
    const scaleMap = scaleTexture(["0.45", "0.7", "1", "2", "∞"], "#EDEDEA");
    const nameMap = scaleTexture(["1.8", "2.8", "4", "8", "16"], "#EDEDEA", AMBER);
    return {
      chrome: material("chrome"),
      // satin bayonet mount: a mirror chrome mount reflected the overhead strips as two blown hot spots
      satin: material("brushedMetal", { color: "#8E9198" }),
      black: new THREE.MeshPhysicalMaterial({ color: "#111114", roughness: 0.5, metalness: 0.2, clearcoat: 0.3, clearcoatRoughness: 0.45, roughnessMap: noiseTexture(41, 256, 0.25, 0.6) }),
      rubber: new THREE.MeshPhysicalMaterial({ color: "#0D0D10", roughness: 0.8, metalness: 0, sheen: 0.3, sheenRoughness: 0.5 }),
      accent: new THREE.MeshPhysicalMaterial({ color: AMBER, roughness: 0.35, metalness: 0.1 }),
      // front element: clear, transmissive, thin multi-coating (iridescence) → you see into the lens
      glass: new THREE.MeshPhysicalMaterial({ color: "#f2f6ff", roughness: 0, metalness: 0, transmission: 1, thickness: 0.18, ior: 1.6, clearcoat: 1, clearcoatRoughness: 0, iridescence: 1, iridescenceIOR: 1.35, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420, specularIntensity: 1, envMapIntensity: 2.4 } as THREE.MeshPhysicalMaterialParameters),
      // inner elements: deep glass with different coating tints (green / magenta / amber reflections)
      elems: ["#0b1a12", "#170b1a", "#1a140a"].map(
        (c, i) =>
          new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.02, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0, iridescence: 1, iridescenceIOR: 1.5 + i * 0.25, iridescenceThicknessMinimum: 250 + i * 120, iridescenceThicknessMaximum: 520 + i * 140, envMapIntensity: 2.2 } as THREE.MeshPhysicalMaterialParameters),
      ),
      // satin aluminium retainer rings: bright concentric circles at three depths = "there are several elements in here"
      inner: new THREE.MeshStandardMaterial({ color: "#A7ABB3", roughness: 0.32, metalness: 1 }),
      baffle: new THREE.MeshStandardMaterial({ color: "#050506", roughness: 0.95, metalness: 0, side: THREE.BackSide }),
      aperture: new THREE.MeshPhysicalMaterial({ color: "#16171b", roughness: 0.38, metalness: 0.7, side: THREE.DoubleSide }),
      scale: new THREE.MeshStandardMaterial({ map: scaleMap, transparent: true, roughness: 0.5, depthWrite: false }),
      ap: new THREE.MeshStandardMaterial({ map: nameMap, transparent: true, roughness: 0.5, depthWrite: false }),
      spark: new THREE.MeshBasicMaterial({ color: hdr("#ffffff", 6), transparent: true, opacity: 0, toneMapped: true }),
    };
  }, []);
  m.spark.opacity = glint;
  return (
    <group>
      <mesh geometry={g.mount} material={m.satin} castShadow />
      <mesh geometry={g.back} material={m.black} castShadow />
      <mesh geometry={g.apRing} material={m.rubber} position={[0, 0.45, 0]} castShadow />
      <mesh geometry={g.scaleBand} material={m.ap} position={[0, 0.63, 0]} rotation={[0, 0.9, 0]} />
      <mesh geometry={g.body} material={m.black} castShadow />
      <mesh geometry={g.accent} material={m.accent} />
      <mesh geometry={g.grip} material={m.rubber} position={[0, 0.98, 0]} castShadow />
      <mesh geometry={g.front} material={m.black} castShadow />
      <mesh geometry={g.scaleBand2} material={m.scale} position={[0, 1.3, 0]} rotation={[0, 0.9, 0]} />
      {g.inner.map((x, i) => (
        <mesh key={i} geometry={x} material={m.inner} />
      ))}
      <mesh geometry={g.baffle} material={m.baffle} />
      <mesh geometry={g.aperture} material={m.aperture} />
      {g.blades.map((x, i) => (
        <mesh key={`b${i}`} geometry={x} material={m.inner} />
      ))}
      {g.elems.map((x, i) => (
        <mesh key={`e${i}`} geometry={x} material={m.elems[i]} />
      ))}
      <mesh geometry={g.glass} material={m.glass} />
      {/* specular star on the coating (sharp HDR point that blooms) */}
      <mesh position={[0.16, 1.52, 0.18]}>
        <sphereGeometry args={[0.012, 16, 8]} />
        <primitive object={m.spark} attach="material" />
      </mesh>
    </group>
  );
};

/** lens-local point (built along +Y, offset -0.75, laid along +Z, turntable `spin`) → world */
function lensToWorld(p: V3, spin: number): V3 {
  const [x, y, z] = p;
  const wy = -z;
  const wz = y - 0.75;
  return [x * Math.cos(spin) + wz * Math.sin(spin), wy, -x * Math.sin(spin) + wz * Math.cos(spin)];
}

/** point on a barrel ring of radius r at lens height y, on the side facing direction `deg` (0 = +x world, 90 = up) */
const ringPoint = (r: number, y: number, deg: number): V3 => [r * Math.cos((deg * Math.PI) / 180), y, -r * Math.sin((deg * Math.PI) / 180)];

export const RevealLens: SceneComponent = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const rise = seg(t, 0.2, 1.8, EASE3D.smoother); // key light comes up from a low-key (not black) first frame
  const sweep = seg(t, 0.4, 3.2, EASE3D.inOutSine); // highlight travels across the coatings
  const glint = Math.exp(-Math.pow((t - 3.4) / 0.2, 2));
  const fit = fitDistance(0.84, 28, width / height, 0.8);
  const pose: CamPose = orbitMove({ target: [0, 0, 0.05], dist: [fit * 1.06, fit * 0.94], yaw: [52, 24], pitch: [16, 9], fov: 28, start: 0, dur: 6, ease: EASE3D.inOutSine, lookOffset: [0, -0.12, 0], drift: 0.002, seed: 5 }, t);
  const spin = lerp(-0.12, 0.1, EASE3D.inOutSine(Math.min(1, t / 6)));
  const items = [
    { anchor: lensToWorld([-0.24, 1.49, 0.12], spin), label: "Front element", sub: "multi-coated glass", side: "left" as const, k: seg(t, 2.4, 0.7, EASE3D.linear), y: 1380, route: "vertical" as const },
    { anchor: lensToWorld(ringPoint(0.557, 1.3, 70), spin), label: "Focus scale", sub: "0.45 m → ∞", side: "right" as const, k: seg(t, 2.9, 0.7, EASE3D.linear), y: 470, route: "vertical" as const },
    { anchor: lensToWorld(ringPoint(0.523, 0.45, -15), spin), label: "Aperture ring", sub: "f/1.8 → f/16", side: "right" as const, k: seg(t, 3.4, 0.7, EASE3D.linear), y: 1380, route: "side" as const },
  ];
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Scene3D
        camera={pose}
        background={{ top: "#0E0C0A", bottom: "#020202", glow: { color: `rgba(255,196,140,${0.16 + 0.12 * rise})`, x: 0.5, y: 0.47, r: 0.58 } }}
        env="hero"
        envIntensity={0.55 + 0.5 * rise}
        envRotation={lerp(-0.5, 0.35, sweep)}
        exposure={0.9 + 0.2 * rise}
        post={{ bloom: { strength: 0.5, radius: 0.4, threshold: 2.6 }, clamp: 3, vignette: 0.5, grain: 0.025, aberration: 0.3 }}
      >
        {/* rim light behind the lens draws the barrel outline; key from upper left front */}
        <spotLight position={[lerp(-4, 4, sweep), 2.4, -4]} angle={0.55} penumbra={0.9} intensity={9} color="#ffe2bd" distance={20} decay={1.6} />
        <directionalLight position={[-3, 4, 5]} intensity={1 + 2.2 * rise} color="#fff2e2" />
        <directionalLight position={[4, -1, 2]} intensity={0.6} color="#bcd0ff" />
        {/* low back rim: outlines the underside of the barrel against the background */}
        <directionalLight position={[2, -3, -4]} intensity={1.6} color="#ffd6a8" />
        <group rotation={[0, spin, 0]}>
          <group rotation={[Math.PI / 2, 0, 0]}>
            <group position={[0, -0.75, 0]}>
              <Lens glint={glint} />
            </group>
          </group>
        </group>
      </Scene3D>
      <Callouts3D pose={pose} width={width} height={height} items={items} accent={AMBER} fontSize={40} variant="plain" layout="column" band={[height * 0.66, height * 0.8]} />
      <Kicker n="03" text="PRODUCT REVEAL" title="50 mm f/1.8 prime" look="sans" color={AMBER} />
    </AbsoluteFill>
  );
};
