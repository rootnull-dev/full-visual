// Benchmark 4 — animated network and data flow (Three.js, orthographic isometric camera).
// How a web request is served from a nearby CDN edge (standard behaviour, no invented numbers):
//   phone → Wi-Fi router → ISP → DNS answers "nearest edge" → request goes to the CDN edge → cache hit → response
//   streams back; the origin server is never contacted. System-diagram rules (motion-design-skills, MIT): one stage,
//   connectors draw before packets travel, ≤ 8 nodes.
// Round 2 (critic): light "blueprint paper" look (the set is no longer six dark scenes); the path runs bottom → top on
// screen (phone → edge) with DNS and the origin as side branches; the step list became on-path step labels that appear
// where each step happens; the request is a blue cube, the response a stream of amber spheres; a thicker phone.
import React, { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { SceneComponent } from "../../../src/storyboard/SceneContext";
import { ContactShadows, EASE3D, Scene3D, clamp01, lerp, makeCamera, material, orbitPos, projectPoint, seg, type CamPose, type V3 } from "../../../src/three";
import { FONT_MONO, FONT_SANS } from "../../../src/themes/fonts";
import { Kicker } from "./shared";

const PAPER_INK = "#15171C";
const PAPER_MUTED = "#5C606B";
const REQ = "#2F6BFF"; // request
const RESP = "#F08A1C"; // response

type NodeId = "phone" | "router" | "isp" | "dns" | "edge" | "origin";
// iso camera at yaw 45°: world (+1,+1) points at the viewer (screen down), (+1,-1) is screen right.
const up = (d: number): [number, number] => [-d / Math.SQRT2, -d / Math.SQRT2];
const right = (d: number): [number, number] => [d / Math.SQRT2, -d / Math.SQRT2];
const at = (u: number, r: number): V3 => {
  const a = up(u);
  const b = right(r);
  return [a[0] + b[0], 0, a[1] + b[1]];
};
const NODES: Record<NodeId, { p: V3; label: string; sub: string; below?: boolean }> = {
  phone: { p: at(-3.2, -0.1), label: "PHONE", sub: "you" },
  router: { p: at(-1.45, -0.2), label: "WI-FI ROUTER", sub: "home" },
  isp: { p: at(0.3, 0), label: "ISP", sub: "your provider" },
  dns: { p: at(0.55, 1.1), label: "DNS", sub: "name → address", below: true },
  edge: { p: at(2.1, -0.15), label: "CDN EDGE", sub: "copy nearby" },
  origin: { p: at(3.3, 0.95), label: "ORIGIN", sub: "far away", below: true },
};
const LINKS: Array<[NodeId, NodeId]> = [
  ["phone", "router"],
  ["router", "isp"],
  ["isp", "dns"],
  ["isp", "edge"],
  ["edge", "origin"],
];
// request legs: [from, to, start s, dur s]
const LEGS: Array<[NodeId, NodeId, number, number]> = [
  ["phone", "router", 0.9, 0.45],
  ["router", "isp", 1.35, 0.45],
  ["isp", "dns", 1.9, 0.4],
  ["dns", "isp", 2.4, 0.4],
  ["isp", "edge", 2.9, 0.45],
];
const T_HIT = 3.4;
const T_RESP = 3.55;

function arc(a: V3, b: V3, lift = 0.45) {
  const m = new THREE.Vector3((a[0] + b[0]) / 2, 0.5 + lift, (a[2] + b[2]) / 2);
  return new THREE.QuadraticBezierCurve3(new THREE.Vector3(a[0], 0.5, a[2]), m, new THREE.Vector3(b[0], 0.5, b[2]));
}

function useMats() {
  return useMemo(() => {
    const ringMat = new THREE.MeshBasicMaterial({ color: REQ, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
    return {
      base: material("mattePlastic", { color: "#F4F5F7" }),
      baseDim: material("mattePlastic", { color: "#D3D6DC" }),
      ring: ringMat,
      dark: material("mattePlastic", { color: "#22242B" }),
      white: material("glossyPlastic", { color: "#FAFAFB" }),
      rack: material("mattePlastic", { color: "#2A2D35" }),
      rackDim: material("mattePlastic", { color: "#B9BDC5" }),
      screen: new THREE.MeshBasicMaterial({ color: new THREE.Color("#10131A") }),
      led: new THREE.MeshBasicMaterial({ color: new THREE.Color(REQ).multiplyScalar(1.4) }),
      slot: new THREE.MeshBasicMaterial({ color: new THREE.Color("#7FA6FF") }),
      slotDim: new THREE.MeshBasicMaterial({ color: "#A9ADB5" }),
      geo: { phone: new RoundedBoxGeometry(0.4, 0.78, 0.1, 5, 0.06), router: new RoundedBoxGeometry(0.62, 0.15, 0.26, 4, 0.04) },
    };
  }, []);
}

const NodeModel: React.FC<{ id: NodeId; mats: ReturnType<typeof useMats>; active: number; dim: number }> = ({ id, mats, active, dim }) => {
  const ringMat = useMemo(() => mats.ring.clone(), [mats]);
  ringMat.opacity = 0.15 + 0.85 * active;
  let body: React.ReactNode = null;
  if (id === "phone")
    body = (
      // thick handset standing on its base, screen toward the camera
      <group position={[0, 0.53, 0]} rotation={[0, Math.PI / 4, 0]}>
        <mesh geometry={mats.geo.phone} material={mats.dark} castShadow />
        <mesh position={[0, 0, 0.051]} material={mats.screen}>
          <planeGeometry args={[0.34, 0.7]} />
        </mesh>
      </group>
    );
  if (id === "router")
    body = (
      <group position={[0, 0.2, 0]} rotation={[0, Math.PI / 4, 0]}>
        <mesh geometry={mats.geo.router} material={mats.white} castShadow />
        {[-0.2, 0, 0.2].map((x, i) => (
          <mesh key={i} position={[x, 0.2, -0.08]} rotation={[0, 0, (i - 1) * 0.25]} material={mats.dark} castShadow>
            <cylinderGeometry args={[0.02, 0.024, 0.34, 12]} />
          </mesh>
        ))}
        <mesh position={[0.22, 0.035, 0.131]} material={mats.led}>
          <boxGeometry args={[0.05, 0.02, 0.005]} />
        </mesh>
      </group>
    );
  const rack = (h: number, m: THREE.Material) => (
    <group position={[0, 0.12 + h / 2, 0]} rotation={[0, Math.PI / 4, 0]}>
      <mesh material={m} castShadow>
        <boxGeometry args={[0.48, h, 0.48]} />
      </mesh>
      {Array.from({ length: Math.floor(h / 0.12) }, (_, i) => (
        <mesh key={i} position={[0, -h / 2 + 0.08 + i * 0.12, 0.242]} material={dim ? mats.slotDim : mats.slot}>
          <boxGeometry args={[0.38, 0.024, 0.004]} />
        </mesh>
      ))}
    </group>
  );
  if (id === "isp") body = rack(0.62, mats.rack);
  if (id === "dns") body = rack(0.42, mats.rack);
  if (id === "edge") body = rack(0.8, mats.rack);
  if (id === "origin") body = rack(1.1, mats.rackDim);
  return (
    <group position={NODES[id].p}>
      <mesh position={[0, 0.06, 0]} receiveShadow castShadow material={dim ? mats.baseDim : mats.base}>
        <cylinderGeometry args={[0.44, 0.48, 0.12, 6]} />
      </mesh>
      <mesh position={[0, 0.125, 0]} rotation={[-Math.PI / 2, 0, 0]} material={ringMat} scale={1 + 0.3 * active}>
        <ringGeometry args={[0.4, 0.46, 6]} />
      </mesh>
      {body}
    </group>
  );
};

/** tube that draws itself on from 0..1 (index draw range) */
const Link: React.FC<{ a: NodeId; b: NodeId; k: number; dim?: boolean }> = ({ a, b, k, dim }) => {
  const geo = useMemo(() => new THREE.TubeGeometry(arc(NODES[a].p, NODES[b].p), 96, 0.018, 8, false), [a, b]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: dim ? "#C3C7CE" : "#7E8491", roughness: 0.6 }), [dim]);
  const count = geo.index ? geo.index.count : 0;
  geo.setDrawRange(0, Math.floor((count / 6) * clamp01(k)) * 6);
  return <mesh geometry={geo} material={mat} />;
};

/** request: one blue cube with a short ghost trail */
const RequestPacket: React.FC<{ a: NodeId; b: NodeId; u: number }> = ({ a, b, u }) => {
  const curve = useMemo(() => arc(NODES[a].p, NODES[b].p), [a, b]);
  const mats = useMemo(() => Array.from({ length: 4 }, (_, i) => new THREE.MeshStandardMaterial({ color: REQ, emissive: REQ, emissiveIntensity: 0.35, roughness: 0.35, transparent: i > 0, opacity: 1 - i * 0.28 })), []);
  if (u <= 0 || u >= 1) return null;
  return (
    <group>
      {mats.map((m, i) => {
        const v = u - i * 0.05;
        if (v < 0) return null;
        const p = curve.getPointAt(Math.min(1, v));
        return (
          <mesh key={i} position={p} material={m} rotation={[0.6, u * 6, 0.3]} scale={1 - i * 0.2}>
            <boxGeometry args={[0.17, 0.17, 0.17]} />
          </mesh>
        );
      })}
    </group>
  );
};

/** response: small amber spheres (the data) */
const RespPacket: React.FC<{ a: NodeId; b: NodeId; u: number; mat: THREE.Material }> = ({ a, b, u, mat }) => {
  const curve = useMemo(() => arc(NODES[a].p, NODES[b].p), [a, b]);
  if (u <= 0 || u >= 1) return null;
  return (
    <mesh position={curve.getPointAt(u)} material={mat}>
      <sphereGeometry args={[0.075, 16, 12]} />
    </mesh>
  );
};

type Step = { n: number; text: string; t: number; anchor: V3 };

export const NetworkFlow: SceneComponent = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const mats = useMats();
  const respMat = useMemo(() => new THREE.MeshStandardMaterial({ color: RESP, emissive: RESP, emissiveIntensity: 0.5, roughness: 0.3 }), []);
  const yaw = lerp(43, 47, EASE3D.inOutSine(t / 6));
  // main path sits right of centre: the left column holds the step labels
  const c0 = at(0.25, -0.42);
  const target: V3 = [c0[0], 0.35, c0[2]];
  const pose: CamPose = { kind: "ortho", pos: orbitPos(target, 20, yaw, 35.264), target, viewHeight: lerp(8.6, 8.2, EASE3D.inOutSine(t / 6)) };

  const linkK = (i: number) => seg(t, 0.1 + i * 0.12, 0.5, EASE3D.smoother);
  const activeOf = (id: NodeId) => {
    let a = 0;
    for (const [from, to, s, d] of LEGS) {
      if (to === id) a = Math.max(a, Math.exp(-Math.pow((t - (s + d)) / 0.18, 2)));
      if (from === id) a = Math.max(a, Math.exp(-Math.pow((t - s) / 0.18, 2)));
    }
    if (id === "edge") a = Math.max(a, seg(t, T_HIT, 0.25, EASE3D.enter) * (1 - seg(t, 5.2, 0.6, EASE3D.linear) * 0.5));
    if (id === "phone") a = Math.max(a, seg(t, 5.0, 0.3, EASE3D.enter));
    return a;
  };
  // response: a stream of amber packets edge → isp → router → phone
  const respLegs: Array<[NodeId, NodeId]> = [
    ["edge", "isp"],
    ["isp", "router"],
    ["router", "phone"],
  ];
  const resp: React.ReactNode[] = [];
  for (let n = 0; n < 7; n++) {
    const s0 = T_RESP + n * 0.12;
    respLegs.forEach(([a, b], li) => {
      const u = (t - (s0 + li * 0.42)) / 0.42;
      resp.push(<RespPacket key={`r${n}${li}`} a={a} b={b} u={EASE3D.inOutSine(clamp01(u)) * (u > 0 && u < 1 ? 1 : 0)} mat={respMat} />);
    });
  }
  const phoneLit = seg(t, 5.0, 0.3, EASE3D.enter);
  mats.screen.color = new THREE.Color("#10131A").lerp(new THREE.Color(RESP).multiplyScalar(1.1), phoneLit);

  const cam = makeCamera(pose, width, height);
  const proj = (p: V3) => projectPoint(pose, p, width, height, cam);
  const mid = (a: NodeId, b: NodeId): V3 => {
    const c = arc(NODES[a].p, NODES[b].p).getPointAt(0.5);
    return [c.x, c.y, c.z];
  };
  // steps live ON the path, where they happen (no separate list)
  const steps: Step[] = [
    { n: 1, text: "Request leaves phone", t: 0.9, anchor: mid("phone", "router") },
    { n: 2, text: "DNS finds nearest copy", t: 1.9, anchor: [NODES.isp.p[0], 0.75, NODES.isp.p[2]] },
    { n: 3, text: "Edge: cache hit", t: T_HIT, anchor: [NODES.edge.p[0], 0.95, NODES.edge.p[2]] },
    { n: 4, text: "Response streams back", t: T_RESP + 0.4, anchor: mid("router", "isp") },
  ];
  const cur = steps.filter((s) => t >= s.t).length - 1;
  return (
    <AbsoluteFill style={{ background: "#E6E7EA" }}>
      <Scene3D camera={pose} background={{ top: "#F3F4F6", bottom: "#D8DADF", glow: { color: "rgba(255,255,255,0.55)", x: 0.5, y: 0.45, r: 0.7 } }} env="room" envIntensity={0.55} exposure={1} post={{ bloom: { strength: 0.2, radius: 0.4, threshold: 3 }, vignette: 0.18, grain: 0.015 }}>
        <ambientLight intensity={0.35} />
        <directionalLight position={[4, 9, 5]} intensity={2.0} castShadow shadow-mapSize-width={2048} shadow-mapSize-height={2048} shadow-bias={-0.0004} shadow-radius={8} shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={7} shadow-camera-bottom={-7} />
        <directionalLight position={[-5, 3, -2]} intensity={0.5} color="#dfe6ff" />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow>
          <planeGeometry args={[40, 40]} />
          <meshStandardMaterial color="#E2E4E8" roughness={0.92} />
        </mesh>
        <gridHelper args={[18, 36, "#C9CCD3", "#D6D8DD"]} position={[0, 0.001, 0]} />
        <ContactShadows y={0.002} size={12} far={1.5} opacity={0.35} blur={2.5} />
        {LINKS.map(([a, b], i) => (
          <Link key={i} a={a} b={b} k={linkK(i)} dim={b === "origin"} />
        ))}
        {(Object.keys(NODES) as NodeId[]).map((id) => (
          <NodeModel key={id} id={id} mats={mats} active={id === "origin" ? 0 : activeOf(id)} dim={id === "origin" ? 1 : 0} />
        ))}
        {LEGS.map(([a, b, s, d], i) => (
          <RequestPacket key={i} a={a} b={b} u={EASE3D.inOutSine(clamp01((t - s) / d)) * (t > s && t < s + d ? 1 : 0)} />
        ))}
        {resp}
      </Scene3D>
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        {/* node names: right of each node */}
        {(Object.keys(NODES) as NodeId[]).map((id, i) => {
          const n = NODES[id];
          const p = proj([n.p[0], 0, n.p[2]]);
          const o = seg(t, 0.15 + i * 0.08, 0.5, EASE3D.enter);
          const dim = id === "origin";
          const act = dim ? 0 : activeOf(id);
          return (
            <g key={id} opacity={o * (dim ? 0.7 : 1)} transform={n.below ? `translate(${p.x} ${p.y + 92})` : `translate(${p.x + (id === "phone" ? 120 : 66)} ${p.y + 8})`}>
              <text textAnchor={n.below ? "middle" : "start"} fontFamily={FONT_MONO} fontWeight={700} fontSize={30} fill={act > 0.5 ? REQ : PAPER_INK} letterSpacing="0.05em">
                {n.label}
              </text>
              <text textAnchor={n.below ? "middle" : "start"} y={34} fontFamily={FONT_MONO} fontSize={23} fill={PAPER_MUTED}>
                {dim && t > T_HIT ? "not contacted" : n.sub}
              </text>
            </g>
          );
        })}
        {/* on-path steps: numbered pill to the LEFT of where the step happens, joined by a short tick */}
        {steps.map((s, i) => {
          const p = proj(s.anchor);
          const k = seg(t, s.t, 0.45, EASE3D.enter);
          if (k <= 0) return null;
          const active = i === cur;
          const w = s.text.length * 15.5 + 76;
          const x = 48; // left column; the dashed tick runs to where the step happens
          const col = i === 3 ? RESP : REQ;
          return (
            <g key={s.n} opacity={k * (active ? 1 : 0.5)} transform={`translate(${(1 - k) * -16} 0)`}>
              <line x1={x + w} y1={p.y} x2={p.x - 14} y2={p.y} stroke={col} strokeWidth={2.5} strokeDasharray="6 6" />
              <circle cx={p.x} cy={p.y} r={8} fill={col} stroke="#fff" strokeWidth={3} />
              <rect x={x} y={p.y - 30} width={w} height={60} rx={30} fill={active ? col : "#FFFFFF"} stroke={col} strokeWidth={2.5} />
              <circle cx={x + 30} cy={p.y} r={18} fill={active ? "#FFFFFF" : col} />
              <text x={x + 30} y={p.y + 8} textAnchor="middle" fontFamily={FONT_MONO} fontWeight={700} fontSize={22} fill={active ? col : "#FFFFFF"}>
                {s.n}
              </text>
              <text x={x + 60} y={p.y + 9} fontFamily={FONT_SANS} fontWeight={600} fontSize={26} fill={active ? "#FFFFFF" : PAPER_INK}>
                {s.text}
              </text>
            </g>
          );
        })}
        {/* legend: what the two packet shapes mean */}
        <g transform={`translate(64 ${1520})`} opacity={seg(t, 0.6, 0.5, EASE3D.enter)}>
          <rect x={0} y={-16} width={22} height={22} rx={4} fill={REQ} />
          <text x={34} y={3} fontFamily={FONT_MONO} fontSize={24} fill={PAPER_MUTED}>request</text>
          <circle cx={190} cy={-5} r={11} fill={RESP} />
          <text x={210} y={3} fontFamily={FONT_MONO} fontSize={24} fill={PAPER_MUTED}>response data</text>
        </g>
      </svg>
      <Kicker n="04" text="NETWORK · WHERE A PAGE COMES FROM" color={REQ} ink={PAPER_INK} />
    </AbsoluteFill>
  );
};
