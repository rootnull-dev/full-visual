// High-bypass cutaway turbofan, ported from Visualize (github.com/Aaryan1524/Visualize @ b4811cf,
// examples/turbofan-studio/scene.mjs), MIT licence, Copyright (c) Aaryan1524 — see ../LICENSE-visualize.txt.
// FV changes: TypeScript; no stage/orbit controls (mount in Scene3D); animation is a pure function of time
// (setTime) instead of accumulated dt, so frames render identically in any order.
//
// Axis along X: intake at -X, exhaust at +X. The cutaway opening faces (+Y, +Z); keep the camera in that hemisphere.
import * as THREE from "three";
import { addArchitecturalEdges, createClayMaterial } from "../materials";
import { bladeRing, cutawayCylinder } from "../rotors";
import { baseMount, shaft } from "../mechanics";
import { combustorRing } from "../combustor";
import { airVolume } from "../air";
import { jetPlume } from "../plume";

export type TurbofanPartId = "nacelle" | "fan" | "core_casing" | "compressor" | "combustor" | "turbine" | "shaft" | "bypass_flow" | "core_flow";

/** Callout anchor per part (model space), from the original lesson. */
export const TURBOFAN_ANCHORS: Record<TurbofanPartId, [number, number, number]> = {
  nacelle: [-0.4, 1.62, 0.72],
  fan: [-2.14, 1.06, 0.42],
  core_casing: [2.42, 0.48, 0.42],
  compressor: [-0.45, 0.72, 0.45],
  combustor: [0.06, 0.44, 0.28],
  turbine: [1.66, 0.64, 0.46],
  shaft: [0.15, -0.14, 0.26],
  bypass_flow: [-0.28, 1.42, 0.62],
  core_flow: [2.95, 0.26, 0.32],
};

export type TurbofanSim = {
  /** 0–100 */ throttlePct?: number;
  /** 1–10 (nacelle/fan radius follows it) */ bypassRatio?: number;
  /** 0–1 */ fanSpeed?: number;
  /** 0–1 */ burnerGlow?: number;
  fanPushPct?: number;
  corePushPct?: number;
};

export type TurbofanModel = {
  group: THREE.Group;
  parts: Record<TurbofanPartId, THREE.Object3D>;
  /** Pose every moving part for absolute time `t` (seconds). Pure: same t + sim → same frame. */
  setTime(t: number, sim?: TurbofanSim): void;
};

const OPEN = 148;

function makeStruts(count: number, x: number, rInner: number, rOuter: number, chord: number, thick: number, startDeg: number, endDeg: number) {
  const group = new THREE.Group();
  group.name = "bypass_struts";
  const mat = createClayMaterial("clayMid", { roughness: 0.64, metalness: 0.16 });
  const geo = new THREE.BoxGeometry(chord, Math.max(0.05, rOuter - rInner), thick);
  for (let i = 0; i < count; i++) {
    const frac = count === 1 ? 0.5 : i / (count - 1);
    const rad = ((startDeg + frac * (endDeg - startDeg)) * Math.PI) / 180;
    const rMid = (rInner + rOuter) * 0.5;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, Math.sin(rad) * rMid, Math.cos(rad) * rMid);
    m.rotation.x = Math.PI / 2 - rad;
    m.castShadow = m.receiveShadow = true;
    addArchitecturalEdges(m, 24);
    group.add(m);
  }
  return group;
}

function makeTailconePlug(xStart: number, length: number, rBase: number) {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    pts.push(new THREE.Vector2(Math.max(0.004, rBase * Math.pow(1 - t, 0.72)), t * length));
  }
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.rotateZ(-Math.PI / 2);
  geo.translate(xStart, 0, 0);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, createClayMaterial("graphite", { roughness: 0.44, metalness: 0.34 }));
  mesh.name = "core_tailcone_plug";
  mesh.castShadow = mesh.receiveShadow = true;
  addArchitecturalEdges(mesh, 26);
  return mesh;
}

const casing = (x0: number, length: number, rOuter: number, rInner: number, rOuterEnd: number, rInnerEnd: number, tone: "clayLight" | "clayMid" | "clayDark" | "graphite", roughness: number, metalness: number, openDeg = OPEN, segments = 84) =>
  cutawayCylinder({ x0, length, rOuter, rInner, rOuterEnd, rInnerEnd, openDeg, tone, roughness, metalness, segments, edgeThresholdDeg: 26 });

export function buildTurbofan(opts: { floor?: boolean } = {}): TurbofanModel {
  const group = new THREE.Group();
  group.name = "turbofan";
  if (opts.floor) group.add(baseMount({ y: -2.24, radius: 4.15 }));

  // 1. nacelle (radius morphs with bypass ratio)
  const nacelle = new THREE.Group();
  const nacelleMorph = new THREE.Group();
  nacelle.add(nacelleMorph);
  nacelleMorph.add(casing(-2.88, 0.42, 1.66, 1.54, 1.84, 1.66, "clayLight", 0.62, 0.1, OPEN, 88));
  nacelleMorph.add(casing(-2.46, 2.36, 1.84, 1.66, 1.78, 1.6, "clayLight", 0.72, 0.06, OPEN, 88));
  nacelleMorph.add(casing(-0.1, 1.78, 1.78, 1.6, 1.38, 1.24, "clayMid", 0.72, 0.08, OPEN, 88));
  nacelleMorph.add(makeStruts(5, -1.52, 0.88, 1.62, 0.22, 0.055, 145, 315));
  nacelleMorph.add(makeStruts(4, 0.65, 0.76, 1.48, 0.18, 0.05, 165, 305));

  // 2. front fan
  const fan = new THREE.Group();
  const fanMorph = new THREE.Group();
  fan.add(fanMorph);
  const frontFan = bladeRing({ x: -2.14, rHub: 0.44, rTip: 1.56, blades: 18, chord: 0.46, thick: 0.052, twistDeg: 38, pitchDeg: 24, noseLen: 0.76, hubLength: 0.56, tone: "clayLight", hubTone: "graphite" });
  fanMorph.add(frontFan);

  // 3. core casing + nozzle + plug
  const core = new THREE.Group();
  core.add(casing(-1.68, 0.58, 0.94, 0.82, 0.88, 0.76, "clayMid", 0.66, 0.14));
  core.add(casing(-1.1, 1.48, 0.88, 0.76, 0.76, 0.65, "clayMid", 0.64, 0.18));
  core.add(casing(0.38, 1.72, 0.78, 0.67, 0.72, 0.6, "clayDark", 0.58, 0.24));
  core.add(casing(2.1, 0.98, 0.72, 0.6, 0.48, 0.39, "graphite", 0.46, 0.32, 118));
  core.add(makeTailconePlug(2.05, 1.24, 0.28));

  // 4. four-stage compressor
  const compressor = new THREE.Group();
  const compStages = [
    bladeRing({ x: -1.02, rHub: 0.26, rTip: 0.74, blades: 24, chord: 0.18, thick: 0.025, twistDeg: 22, pitchDeg: 28, hubLength: 0.22, tone: "clayLight", hubTone: "clayDark" }),
    bladeRing({ x: -0.62, rHub: 0.3, rTip: 0.7, blades: 28, chord: 0.16, thick: 0.022, twistDeg: 20, pitchDeg: 30, hubLength: 0.2, tone: "clayMid", hubTone: "clayDark" }),
    bladeRing({ x: -0.24, rHub: 0.34, rTip: 0.66, blades: 32, chord: 0.145, thick: 0.02, twistDeg: 18, pitchDeg: 32, hubLength: 0.19, tone: "clayLight", hubTone: "graphite" }),
    bladeRing({ x: 0.12, rHub: 0.37, rTip: 0.63, blades: 34, chord: 0.13, thick: 0.018, twistDeg: 16, pitchDeg: 34, hubLength: 0.18, tone: "clayMid", hubTone: "graphite" }),
  ];
  for (const s of compStages) compressor.add(s);

  // 5. annular combustor
  const combustor = combustorRing({ x: 0.78, rInner: 0.33, rOuter: 0.64, length: 0.72, cans: 10, tone: "clayDark", openDeg: OPEN });
  const flames = (combustor.userData.flameMeshes ?? []) as THREE.Mesh[];

  // 6. two-stage turbine
  const turbine = new THREE.Group();
  const turbStages = [
    bladeRing({ x: 1.46, rHub: 0.27, rTip: 0.6, blades: 26, chord: 0.17, thick: 0.024, twistDeg: -24, pitchDeg: -28, hubLength: 0.22, tone: "clayMid", hubTone: "graphite" }),
    bladeRing({ x: 1.84, rHub: 0.25, rTip: 0.63, blades: 22, chord: 0.19, thick: 0.026, twistDeg: -26, pitchDeg: -26, hubLength: 0.24, tone: "clayLight", hubTone: "graphite" }),
  ];
  for (const s of turbStages) turbine.add(s);

  // 7. shaft
  const shaftObj = shaft({ x0: -2.2, length: 4.24, r: 0.145, tone: "graphite", collars: 4 });

  // 8. flows
  const bypassFlow = new THREE.Group();
  const bypassMorph = new THREE.Group();
  bypassFlow.add(bypassMorph);
  const bypassAir = airVolume({ x0: -3.55, length: 7.05, rInner: 0.96, rOuter: 1.56, rInnerEnd: 0.78, rOuterEnd: 1.24, intakeFlare: 0.24, color: "cobalt", secondaryColor: 0x60a5fa, opacity: 0.42, speed: 0.72, puffCount: 165, swirl: 0.72 });
  bypassMorph.add(bypassAir.group);
  const coreFlow = new THREE.Group();
  const coreIntakeAir = airVolume({ x0: -3.08, length: 3.72, rInner: 0.28, rOuter: 0.62, rInnerEnd: 0.36, rOuterEnd: 0.56, intakeFlare: 0.14, color: "cobalt", secondaryColor: 0x93c5fd, opacity: 0.24, speed: 0.92, puffCount: 52, swirl: 1.15 });
  coreFlow.add(coreIntakeAir.group);
  const coreJet = jetPlume({ x0: 1.32, length: 2.85, rStart: 0.52, rEnd: 0.28, speed: 1.65, intensity: 1.05, opacity: 0.94, sparkCount: 44, machDiamonds: 4.5 });
  coreFlow.add(coreJet.group);

  const parts: Record<TurbofanPartId, THREE.Object3D> = { nacelle, fan, core_casing: core, compressor, combustor, turbine, shaft: shaftObj, bypass_flow: bypassFlow, core_flow: coreFlow };
  for (const [id, o] of Object.entries(parts)) {
    o.name = `part_${id}`;
    group.add(o);
  }

  const setTime = (t: number, sim: TurbofanSim = {}) => {
    const time = Number.isFinite(t) ? Math.max(0, t) : 0;
    const throttlePct = sim.throttlePct ?? 85;
    const bypassRatio = sim.bypassRatio ?? 8;
    const fanSpeed = sim.fanSpeed ?? 0.9;
    const burnerGlow = sim.burnerGlow ?? 0.88;
    const fanPushPct = sim.fanPushPct ?? 80;
    const corePushPct = sim.corePushPct ?? 20;

    // radial morph between 1:1 fighter (0.74) and 10:1 ultra-high bypass (1.05); ease it yourself if bypassRatio animates
    const morph = 0.74 + ((Math.max(1, Math.min(10, bypassRatio)) - 1) / 9) * 0.31;
    nacelleMorph.scale.set(1, morph, morph);
    fanMorph.scale.set(1, morph, morph);
    bypassMorph.scale.set(1, morph, morph);

    // rotors: angle = ω·t (constant fanSpeed); vary speed by passing an integrated angle as t if needed
    const omegaFan = 1.35 + 2.65 * fanSpeed;
    frontFan.rotation.x = omegaFan * time;
    shaftObj.rotation.x = omegaFan * time;
    for (const s of compStages) s.rotation.x = omegaFan * 1.65 * time;
    for (const s of turbStages) s.rotation.x = omegaFan * 1.25 * time;

    flames.forEach((flame, i) => {
      const flicker = 0.92 + 0.14 * Math.sin(time * 11 + i * 1.7);
      const intensity = (0.72 + 1.55 * burnerGlow) * flicker;
      flame.scale.set(0.68 + 0.52 * burnerGlow * flicker, 0.85 + 0.28 * burnerGlow, 0.85 + 0.28 * burnerGlow);
      const mat = flame.material as THREE.ShaderMaterial & THREE.MeshStandardMaterial;
      if (mat.uniforms?.uIntensity) mat.uniforms.uIntensity.value = intensity;
      else if ("emissiveIntensity" in mat) mat.emissiveIntensity = intensity;
    });

    const bypassNorm = Math.max(0.28, Math.min(1.25, fanPushPct / 80));
    const coreNorm = Math.max(0.45, Math.min(1.85, (corePushPct / 20) * 0.42 + (throttlePct / 100) * 0.92));
    bypassAir.setTime(time, { speedScale: 0.65 + 0.9 * fanSpeed, opacityScale: 0.52 + 0.68 * bypassNorm });
    coreIntakeAir.setTime(time, { speedScale: 0.75 + 0.95 * fanSpeed, opacityScale: 0.55 + 0.5 * Math.min(1.3, coreNorm) });
    const blast = corePushPct >= 45 || throttlePct >= 92;
    coreJet.setTime(time, {
      speedScale: 0.8 + 1.15 * coreNorm,
      intensity: (0.68 + 0.85 * burnerGlow) * (blast ? 1.32 : 1.0),
      lengthScale: 0.76 + 0.34 * Math.min(1.4, coreNorm) * (blast ? 1.14 : 1.0),
      opacityScale: 0.74 + 0.45 * Math.min(1.3, coreNorm),
    });
  };
  setTime(0);
  return { group, parts, setTime };
}
