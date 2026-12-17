import React, { useEffect, useMemo } from "react";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Procedural over-ear headphones (original geometry, no external model files).
 * All motion comes from props, which callers derive from useCurrentFrame() — never useFrame().
 */
export type Headphones3DProps = {
  width: number;
  height: number;
  /** Y rotation in degrees */
  yaw?: number;
  /** X rotation in degrees */
  pitch?: number;
  roll?: number;
  /** 0 = assembled, 1 = earcup layers fully separated (exploded view) */
  explode?: number;
  /** 0..1 intensity of the outer microphone LEDs */
  micGlow?: number;
  /** body colour */
  color?: string;
  accent?: string;
  /** camera distance (smaller = closer) */
  distance?: number;
  /** world-space offset of the whole object */
  offset?: [number, number, number];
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

function cupProfile(): THREE.Vector2[] {
  // half-profile of the earcup shell, revolved around the X axis (lathe uses Y; we rotate later)
  const pts: THREE.Vector2[] = [];
  const R = 0.66;
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const a = (t * Math.PI) / 2;
    pts.push(new THREE.Vector2(R * Math.sin(a) * (0.82 + 0.18 * Math.sin(a)), 0.22 - 0.2 * Math.cos(a) * 1.0));
  }
  pts.push(new THREE.Vector2(R, 0.3));
  pts.push(new THREE.Vector2(R * 0.98, 0.38));
  return pts;
}

const Earcup: React.FC<{ side: 1 | -1; explode: number; micGlow: number; color: string; accent: string }> = ({ side, explode, micGlow, color, accent }) => {
  const shellGeo = useMemo(() => new THREE.LatheGeometry(cupProfile(), 64), []);
  const e = explode;
  // local +Y of the lathe points outward from the head; rotate so it points along ±X
  return (
    <group position={[side * (1.18 + e * 0.35), -0.15, 0]} rotation={[0, 0, side * -Math.PI / 2]}>
      {/* outer shell */}
      <mesh geometry={shellGeo} position={[0, 0.02 + e * 0.9, 0]}>
        <meshStandardMaterial color={color} roughness={0.42} metalness={0.25} envMapIntensity={0.9} side={THREE.DoubleSide} />
      </mesh>
      {/* metallic cap ring */}
      <mesh position={[0, 0.1 + e * 0.9, 0]} rotation={[0, 0, 0]}>
        <torusGeometry args={[0.47, 0.022, 16, 96]} />
        <meshStandardMaterial color={accent} roughness={0.22} metalness={0.95} />
      </mesh>
      {/* feed-forward microphones: small grilles + LED ring */}
      {[0.32, -0.32].map((z, i) => (
        <group key={i} position={[0.28, 0.06 + e * 0.9, z]} rotation={[Math.PI, 0, 0]}>
          <mesh>
            <cylinderGeometry args={[0.045, 0.045, 0.02, 24]} />
            <meshStandardMaterial color="#0C0D10" roughness={0.8} />
          </mesh>
          <mesh>
            <torusGeometry args={[0.058, 0.009, 8, 32]} />
            <meshStandardMaterial color="#56C98B" emissive="#56C98B" emissiveIntensity={0.2 + micGlow * 3.5} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* internals revealed by the exploded view */}
      {/* PCB / DSP board */}
      <group position={[0, 0.3 + e * 0.45, 0]} visible={e > 0.02}>
        <mesh>
          <cylinderGeometry args={[0.42, 0.42, 0.03, 48]} />
          <meshStandardMaterial color="#1F5B40" roughness={0.55} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.035, 0]}>
          <boxGeometry args={[0.2, 0.05, 0.2]} />
          <meshStandardMaterial color="#111214" roughness={0.35} metalness={0.4} />
        </mesh>
      </group>
      {/* driver */}
      <group position={[0, 0.34 + e * 0.05, 0]} visible={e > 0.02}>
        <mesh>
          <coneGeometry args={[0.48, 0.16, 48, 1, true]} />
          <meshStandardMaterial color="#2B2C31" roughness={0.6} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, -0.04, 0]}>
          <torusGeometry args={[0.48, 0.03, 12, 64]} />
          <meshStandardMaterial color="#3A3C42" roughness={0.5} metalness={0.5} />
        </mesh>
      </group>
      {/* cushion */}
      <mesh position={[0, 0.42 - e * 0.35, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.5, 0.13, 24, 96]} />
        <meshStandardMaterial color="#17181C" roughness={0.92} metalness={0} />
      </mesh>
    </group>
  );
};

const Headband: React.FC<{ color: string; accent: string; explode: number }> = ({ color, accent, explode }) => {
  const geo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI * (i / 40);
      pts.push(new THREE.Vector3(Math.cos(a) * 1.22, Math.sin(a) * 1.35 + 0.25, 0));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.075, 20, false);
  }, []);
  const pad = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 6; i <= 34; i++) {
      const a = Math.PI * (i / 40);
      pts.push(new THREE.Vector3(Math.cos(a) * 1.1, Math.sin(a) * 1.22 + 0.25, 0));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.09, 16, false);
  }, []);
  return (
    <group position={[0, explode * 0.25, 0]}>
      <mesh geometry={geo}>
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.45} />
      </mesh>
      <mesh geometry={pad} scale={[1, 1, 1.6]}>
        <meshStandardMaterial color="#15161A" roughness={0.9} />
      </mesh>
      {/* sliders */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.22, 0.05, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.5, 16]} />
          <meshStandardMaterial color={accent} roughness={0.2} metalness={0.95} />
        </mesh>
      ))}
    </group>
  );
};

export const Headphones3D: React.FC<Headphones3DProps> = ({ width, height, yaw = 0, pitch = 0, roll = 0, explode = 0, micGlow = 0, color = "#2B2F37", accent = "#B9C2CC", distance = 6.2, offset = [0, 0, 0] }) => {
  const d2r = Math.PI / 180;
  return (
    <ThreeCanvas width={width} height={height} camera={{ position: [0, 0.2, distance], fov: 30 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, outputColorSpace: THREE.SRGBColorSpace }} style={{ position: "absolute", inset: 0 }}>
      <Env />
      <ambientLight intensity={0.25} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} color="#FFF3E6" />
      <directionalLight position={[-5, 1, -3]} intensity={3.2} color="#7C83FF" />
      <directionalLight position={[4, -2, -4]} intensity={1.6} color="#56C98B" />
      <group position={offset} rotation={[pitch * d2r, yaw * d2r, roll * d2r]}>
        <Headband color={color} accent={accent} explode={explode} />
        <Earcup side={-1} explode={explode} micGlow={micGlow} color={color} accent={accent} />
        <Earcup side={1} explode={explode} micGlow={micGlow} color={color} accent={accent} />
      </group>
    </ThreeCanvas>
  );
};
