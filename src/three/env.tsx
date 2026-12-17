/**
 * Image-based lighting without HDR files: PMREM of a procedural scene.
 * - "room": three's RoomEnvironment (MIT, three.js examples), as used by cinematic-3d-video for soft fill.
 * - "studio": dark cyclorama with a large overhead softbox + two vertical strip boxes; gives metals and glossy plastic
 *   the long clean highlight streaks of product photography (reflections are what make PBR read as "real").
 * - "lab": cool, even, brighter variant for scientific/microscopic scenes.
 * - "hero": near-black room, a ring light behind the camera (+Z) and three thin overhead strips. Glass and coated optics
 *   reflect the ring as concentric circles at each surface depth, the classic lens / watch-face product look.
 */
import React, { useLayoutEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type EnvPreset = "studio" | "room" | "lab" | "warm" | "hero" | "none";

function heroScene(): THREE.Scene {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: "#060608", side: THREE.BackSide })));
  const lum = (hex: string, k: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.32, 16, 128), lum("#fff6ea", 6));
  ring.position.set(0, 0.6, 9.4);
  s.add(ring);
  for (const [x, k] of [[-3, 3.2], [0, 4.5], [3, 3.2]] as const) {
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 9), lum("#e9f0ff", k));
    strip.position.set(x, 5.9, -1);
    strip.rotation.set(Math.PI / 2, 0, 0);
    s.add(strip);
  }
  const rim = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 7), lum("#ffd9a8", 4));
  rim.position.set(-9.5, 1, -4);
  rim.rotation.set(0, Math.PI / 2, 0);
  s.add(rim);
  return s;
}

function softboxScene(kind: Exclude<EnvPreset, "room" | "none" | "hero">): THREE.Scene {
  const s = new THREE.Scene();
  const wall = kind === "lab" ? "#2a3038" : kind === "warm" ? "#1c1714" : "#0c0c0e";
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: wall, side: THREE.BackSide }));
  s.add(room);
  const box = (w: number, h: number, pos: [number, number, number], rot: [number, number, number], intensity: number, color = "#ffffff") => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.rotation.set(...rot);
    s.add(m);
  };
  const warm = kind === "warm" ? "#ffd8b0" : "#ffffff";
  const cool = kind === "lab" ? "#cfe4ff" : "#e8f0ff";
  // overhead key softbox
  box(8, 5, [0, 5.9, 0], [Math.PI / 2, 0, 0], kind === "lab" ? 3.2 : 4.2, warm);
  // vertical strips left / right (rim highlights)
  box(1.2, 8, [-9.5, 1, -2], [0, Math.PI / 2, 0], 5, cool);
  box(1.2, 8, [9.5, 1, 1.5], [0, -Math.PI / 2, 0], 3.4, warm);
  // low front bounce card
  box(10, 1.4, [0, -2.5, 9.5], [0, Math.PI, 0], kind === "lab" ? 1.6 : 0.6, "#ffffff");
  return s;
}

export const Environment: React.FC<{ preset?: EnvPreset; intensity?: number; rotationY?: number }> = ({ preset = "studio", intensity = 1, rotationY = 0 }) => {
  const { gl, scene } = useThree();
  useLayoutEffect(() => {
    if (preset === "none") {
      scene.environment = null;
      return;
    }
    const pmrem = new THREE.PMREMGenerator(gl);
    const src = preset === "room" ? new RoomEnvironment() : preset === "hero" ? heroScene() : softboxScene(preset);
    // hero: almost no pre-blur so the ring light stays a crisp ring in polished glass (blur reads as a bokeh smear)
    const env = pmrem.fromScene(src, preset === "hero" ? 0.004 : 0.035).texture;
    scene.environment = env;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, preset]);
  useLayoutEffect(() => {
    scene.environmentIntensity = intensity;
    scene.environmentRotation.set(0, rotationY, 0);
  });
  return null;
};

export type LightRig = "product" | "dark" | "lab" | "neon" | "warm";

/**
 * Key / fill / rim lighting presets (cinematic-3d-video looks.md, MIT). The key casts soft shadows (2048 map).
 * `sweep` (0..1) moves a hard rim light across the subject — the product-reveal "light sweep".
 */
export const Lights: React.FC<{ rig?: LightRig; intensity?: number; sweep?: number; shadowRadius?: number; target?: [number, number, number] }> = ({
  rig = "product",
  intensity = 1,
  sweep,
  shadowRadius = 6,
  target = [0, 0, 0],
}) => {
  const cfg = {
    product: { key: ["#fff4e8", 2.6], fill: ["#dbe6ff", 0.5], rim: ["#ffffff", 2.0], amb: 0.06 },
    dark: { key: ["#ffffff", 1.8], fill: ["#8fa6ff", 0.25], rim: ["#9fc2ff", 4.5], amb: 0.02 },
    lab: { key: ["#f4f8ff", 2.2], fill: ["#cfe0ff", 0.8], rim: ["#a8d8ff", 2.4], amb: 0.12 },
    neon: { key: ["#ffffff", 1.2], fill: ["#ff3df0", 0.9], rim: ["#29e6ff", 5], amb: 0.03 },
    warm: { key: ["#ffd7a8", 2.8], fill: ["#a8c4ff", 0.35], rim: ["#ffb070", 3.4], amb: 0.04 },
  }[rig] as { key: [string, number]; fill: [string, number]; rim: [string, number]; amb: number };
  const sx = sweep === undefined ? -5 : -7 + 14 * sweep;
  return (
    <group>
      <ambientLight intensity={cfg.amb * intensity} />
      <directionalLight
        color={cfg.key[0]}
        intensity={cfg.key[1] * intensity}
        position={[target[0] + 4, target[1] + 7, target[2] + 5]}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-radius={shadowRadius}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-camera-near={0.5}
        shadow-camera-far={30}
      />
      <directionalLight color={cfg.fill[0]} intensity={cfg.fill[1] * intensity} position={[target[0] - 6, target[1] + 2, target[2] + 3]} />
      <directionalLight color={cfg.rim[0]} intensity={cfg.rim[1] * intensity} position={[target[0] + sx, target[1] + 3, target[2] - 6]} />
    </group>
  );
};
