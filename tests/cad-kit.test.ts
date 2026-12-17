import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { airVolume, buildTurbofan, flowRibbon, jetPlume, mistCone, tunedStrings } from "../src/three/cad";

/** Every number that a frame of this object depends on: transforms, instance matrices, point buffers, uniforms. */
function snapshot(root: THREE.Object3D): number[] {
  const out: number[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    out.push(...o.matrixWorld.elements);
    if (o instanceof THREE.InstancedMesh) out.push(...(o.instanceMatrix.array as Float32Array));
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (o instanceof THREE.Points || o instanceof THREE.Line) out.push(...(g?.getAttribute("position").array as Float32Array));
    const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
    if (m && !Array.isArray(m) && m.uniforms) for (const u of Object.values(m.uniforms)) if (typeof u.value === "number") out.push(u.value);
  });
  return out;
}

type Timed = { group: THREE.Object3D; setTime(t: number, o?: object): void };

/** Same t → same frame, whether reached directly, by stepping forward 30 fps, or by seeking back from later. */
function expectSeekSafe(make: () => Timed, t = 2.3, opts: object = {}) {
  const direct = make();
  direct.setTime(t, opts);
  const a = snapshot(direct.group);

  const stepped = make();
  for (let f = 0; f <= Math.round(t * 30); f++) stepped.setTime(f / 30, opts);
  const b = snapshot(stepped.group);

  const back = make();
  back.setTime(9.7, opts);
  back.setTime(t, opts);
  const c = snapshot(back.group);

  expect(a.length).toBeGreaterThan(0);
  expect(b).toEqual(a);
  expect(c).toEqual(a);
  // and time actually changes the frame
  const later = make();
  later.setTime(t + 0.5, opts);
  expect(snapshot(later.group)).not.toEqual(a);
}

describe("cad kit (ported from Visualize): animated parts are seek-safe", () => {
  it("airVolume", () => expectSeekSafe(() => airVolume({ x0: -2, length: 4, rInner: 0.3, rOuter: 0.8, color: "cobalt", puffCount: 40 }), 2.3, { speedScale: 1.2 }));
  it("jetPlume", () => expectSeekSafe(() => jetPlume({ x0: 0, length: 2.5, rStart: 0.5, rEnd: 0.3, sparkCount: 20 }), 2.3, { speedScale: 1.4, intensity: 1.1 }));
  it("mistCone", () => expectSeekSafe(() => mistCone({ origin: [0, 0, 0], length: 1.5, count: 60 }), 1.7));
  it("flowRibbon", () =>
    expectSeekSafe(() => flowRibbon({ curves: [[[0, 0, 0], [1, 0.4, 0], [2, 0, 0.3], [3, 0.2, 0]]], color: "teal", particleCount: 30 }), 3.1, { speedScale: 0.8 }));
  it("tunedStrings", () =>
    expectSeekSafe(() => tunedStrings({ strings: [{ from: [0, 0, 0], to: [2, 0, 0], radius: 0.01 }, { from: [0, 0.1, 0], to: [2, 0.1, 0], radius: 0.01 }] }), 0.9, { activeIndices: [0, 1], amplitude: 0.05 }));
  it("turbofan model", () => expectSeekSafe(() => buildTurbofan(), 2.3, { throttlePct: 85, fanSpeed: 0.9 }));
});

describe("cad kit: turbofan model", () => {
  it("has every named part and the bypass ratio changes the nacelle radius", () => {
    const m = buildTurbofan();
    expect(Object.keys(m.parts).sort()).toEqual(["bypass_flow", "combustor", "compressor", "core_casing", "core_flow", "fan", "nacelle", "shaft", "turbine"]);
    const radiusZ = () => new THREE.Box3().setFromObject(m.parts.nacelle).getSize(new THREE.Vector3()).z;
    m.setTime(1, { bypassRatio: 10 });
    const wide = radiusZ();
    m.setTime(1, { bypassRatio: 1 });
    expect(radiusZ()).toBeLessThan(wide * 0.8);
  });
});
