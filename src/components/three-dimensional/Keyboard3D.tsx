import React, { useEffect, useMemo } from "react";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * Procedural compact keyboard (original geometry; legends drawn to canvas textures at mount).
 * `xray` fades the caps and reveals the row/column matrix on the circuit board underneath.
 * All animation comes from props derived from useCurrentFrame() — never useFrame().
 */
export const KEY_ROWS: Array<{ keys: string[]; offset: number }> = [
  { keys: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "="], offset: 0 },
  { keys: ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[", "]"], offset: 0.25 },
  { keys: ["A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "'"], offset: 0.375 },
  { keys: ["Z", "X", "C", "V", "B", "N", "M", ",", ".", "/"], offset: 0.625 },
];
const PITCH = 0.5;
const CAP = 0.43;
const ROWS = KEY_ROWS.length + 1; // + space row
const BODY = { w: 6.55, d: 2.95, h: 0.3 };
const X0 = -2.75;
const Z0 = -1.0;

/** world position of a key's centre (x, z) */
export function keyPos(label: string): [number, number] | null {
  for (let r = 0; r < KEY_ROWS.length; r++) {
    const c = KEY_ROWS[r].keys.indexOf(label);
    if (c >= 0) return [X0 + KEY_ROWS[r].offset * PITCH + c * PITCH, Z0 + r * PITCH];
  }
  if (label === "SPACE") return [0, Z0 + 4 * PITCH];
  return null;
}

export type Keyboard3DProps = {
  width: number;
  height: number;
  /** degrees */
  yaw?: number;
  /** degrees; tilt toward the camera (top view = 90) */
  tilt?: number;
  roll?: number;
  distance?: number;
  /** label -> 0..1 depression */
  pressed?: Record<string, number>;
  /** label -> 0..1 glow of the cap */
  glow?: Record<string, number>;
  glowColor?: string;
  /** 0 = solid keyboard, 1 = caps nearly invisible, matrix visible */
  xray?: number;
  /** highlight the row / column lines through this key (0..1) */
  trace?: { label: string; t: number } | null;
  offset?: [number, number, number];
  rowColor?: string;
  colColor?: string;
};

const Env: React.FC = () => {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => {
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
};

function legendTexture(label: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = "#E9EBF0";
  g.font = `600 ${label.length > 1 ? 34 : 54}px "Google Sans", "Helvetica Neue", Arial, sans-serif`;
  g.textAlign = "left";
  g.textBaseline = "top";
  g.fillText(label === "SPACE" ? "" : label, 22, 18);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const Key: React.FC<{ label: string; x: number; z: number; w: number; press: number; glow: number; glowColor: string; xray: number; capGeo: THREE.BufferGeometry; legend: THREE.Texture }> = ({
  label,
  x,
  z,
  w,
  press,
  glow,
  glowColor,
  xray,
  capGeo,
  legend,
}) => {
  const y = BODY.h / 2 + 0.16 - press * 0.1;
  const capOpacity = 1 - 0.86 * xray;
  return (
    <group position={[x, y, z]}>
      <mesh geometry={capGeo} scale={[w / CAP, 1, 1]}>
        <meshStandardMaterial
          color="#24272E"
          roughness={0.55}
          metalness={0.1}
          emissive={glowColor}
          emissiveIntensity={glow * 1.6}
          transparent={xray > 0}
          opacity={capOpacity}
          depthWrite={xray < 0.5}
        />
      </mesh>
      {label !== "SPACE" ? (
        <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[CAP * 0.9, CAP * 0.9]} />
          <meshBasicMaterial map={legend} transparent opacity={(1 - xray) * (1 - glow * 0.3)} toneMapped={false} depthWrite={false} />
        </mesh>
      ) : null}
      {/* switch contact under the cap (visible in x-ray) */}
      <mesh position={[0, -0.12 + press * 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.07, 20]} />
        <meshBasicMaterial color={press > 0.6 ? glowColor : "#7A8090"} transparent opacity={xray * (0.6 + 0.4 * (press > 0.6 ? 1 : 0))} toneMapped={false} />
      </mesh>
    </group>
  );
};

export const Keyboard3D: React.FC<Keyboard3DProps> = ({
  width,
  height,
  yaw = 0,
  tilt = 42,
  roll = 0,
  distance = 9,
  pressed = {},
  glow = {},
  glowColor = "#56C98B",
  xray = 0,
  trace = null,
  offset = [0, 0, 0],
  rowColor = "#5AB8FF",
  colColor = "#F2B24C",
}) => {
  const d2r = Math.PI / 180;
  const capGeo = useMemo(() => new RoundedBoxGeometry(CAP, 0.2, CAP, 3, 0.05), []);
  const bodyGeo = useMemo(() => new RoundedBoxGeometry(BODY.w, BODY.h, BODY.d, 4, 0.12), []);
  const labels = useMemo(() => [...KEY_ROWS.flatMap((r) => r.keys), "SPACE"], []);
  const legends = useMemo(() => Object.fromEntries(labels.map((l) => [l, legendTexture(l)])), [labels]);
  useEffect(() => () => Object.values(legends).forEach((t) => t.dispose()), [legends]);

  const pcbY = BODY.h / 2 + 0.012;
  const traced = trace ? keyPos(trace.label) : null;
  const rowZ = Array.from({ length: ROWS }, (_, r) => Z0 + r * PITCH);
  const colX = Array.from({ length: 12 }, (_, c) => X0 + c * PITCH + 0.18);
  const lineOpacity = Math.max(0, (xray - 0.15) / 0.85);

  return (
    <ThreeCanvas
      width={width}
      height={height}
      camera={{ position: [0, 0, distance], fov: 30 }}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, outputColorSpace: THREE.SRGBColorSpace }}
      style={{ position: "absolute", inset: 0 }}
    >
      <Env />
      <ambientLight intensity={0.3} />
      <directionalLight position={[3, 6, 4]} intensity={2.0} color="#FFF3E6" />
      <directionalLight position={[-5, 2, -3]} intensity={2.6} color="#7C83FF" />
      <directionalLight position={[4, -1, -5]} intensity={1.4} color="#56C98B" />
      <group position={offset} rotation={[tilt * d2r, yaw * d2r, roll * d2r]}>
        {/* case */}
        <mesh geometry={bodyGeo} position={[0, -0.02, 0.2]}>
          <meshStandardMaterial color="#3A3E48" roughness={0.4} metalness={0.55} transparent={xray > 0} opacity={1 - 0.55 * xray} />
        </mesh>
        {/* circuit board revealed in x-ray */}
        <mesh position={[0, pcbY, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[BODY.w - 0.2, BODY.d - 0.2]} />
          <meshStandardMaterial color="#0E3B2A" roughness={0.7} transparent opacity={xray * 0.95} depthWrite={false} />
        </mesh>
        {rowZ.map((z, r) => {
          const hi = traced && Math.abs(traced[1] - z) < 0.01 ? trace!.t : 0;
          return (
            <mesh key={`r${r}`} position={[0, pcbY + 0.01, z]}>
              <boxGeometry args={[BODY.w - 0.45, 0.012, 0.035 + hi * 0.03]} />
              <meshBasicMaterial color={rowColor} transparent opacity={lineOpacity * (0.55 + 0.45 * hi)} toneMapped={false} depthWrite={false} />
            </mesh>
          );
        })}
        {colX.map((x, c) => {
          const hi = traced && Math.abs(traced[0] - x) < PITCH / 2 ? trace!.t : 0;
          return (
            <mesh key={`c${c}`} position={[x, pcbY + 0.012, 0.2]}>
              <boxGeometry args={[0.035 + hi * 0.03, 0.012, BODY.d - 0.4]} />
              <meshBasicMaterial color={colColor} transparent opacity={lineOpacity * (0.45 + 0.55 * hi)} toneMapped={false} depthWrite={false} />
            </mesh>
          );
        })}
        {KEY_ROWS.flatMap((row, r) =>
          row.keys.map((label, c) => (
            <Key
              key={label}
              label={label}
              x={X0 + row.offset * PITCH + c * PITCH}
              z={Z0 + r * PITCH}
              w={CAP}
              press={pressed[label] ?? 0}
              glow={glow[label] ?? 0}
              glowColor={glowColor}
              xray={xray}
              capGeo={capGeo}
              legend={legends[label]}
            />
          )),
        )}
        <Key label="SPACE" x={0} z={Z0 + 4 * PITCH} w={CAP + PITCH * 5} press={pressed.SPACE ?? 0} glow={glow.SPACE ?? 0} glowColor={glowColor} xray={xray} capGeo={capGeo} legend={legends.SPACE} />
      </group>
    </ThreeCanvas>
  );
};
