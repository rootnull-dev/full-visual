import { describe, expect, it } from "vitest";
import { EASE3D, keys, rng, seg } from "../src/three/timing";
import { fitDistance, orbitMove, poseKeys, projectPoint, type CamPose } from "../src/three/camera";
import { explodeOffset } from "../src/three/parts";
import { judgeRenderer } from "../scripts/lib/renderer-check";
import type { ResolvedScene } from "../src/storyboard/timeline";
import type { RendererRecord } from "../src/three/Scene3D";

describe("three kit: timing", () => {
  it("seg is clamped and eased", () => {
    expect(seg(-1, 0, 1)).toBe(0);
    expect(seg(5, 0, 1)).toBe(1);
    expect(seg(0.5, 0, 1, EASE3D.linear)).toBeCloseTo(0.5);
  });
  it("smootherstep has zero slope at the ends", () => {
    expect(EASE3D.smoother(0.001)).toBeLessThan(1e-7);
    expect(1 - EASE3D.smoother(0.999)).toBeLessThan(1e-7);
  });
  it("keys interpolates vectors and holds outside the range", () => {
    const ks: Array<[number, number[]]> = [[0, [0, 0]], [1, [10, 20]]];
    expect(keys(ks, -1)).toEqual([0, 0]);
    expect(keys(ks, 2)).toEqual([10, 20]);
    expect(keys(ks, 0.5, EASE3D.linear)).toEqual([5, 10]);
  });
  it("rng is deterministic per seed", () => {
    const a = rng(7);
    const b = rng(7);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});

describe("three kit: camera", () => {
  it("portrait framing is limited by the horizontal FOV", () => {
    // the same sphere needs to be further away in 9:16 than in 16:9
    expect(fitDistance(1, 30, 9 / 16)).toBeGreaterThan(fitDistance(1, 30, 16 / 9));
  });
  it("a sphere fitted at fill 1 touches the left/right frame edges in portrait", () => {
    const w = 1080;
    const h = 1920;
    const d = fitDistance(1, 30, w / h, 1);
    const pose: CamPose = { pos: [0, 0, d], target: [0, 0, 0], fov: 30 };
    const edge = projectPoint(pose, [Math.sqrt(1 - 0) * 1, 0, 0], w, h);
    // the silhouette of a sphere is slightly wider than its equator radius at this distance; within 3 %
    expect(Math.abs(edge.x - w) / w).toBeLessThan(0.03);
  });
  it("projectPoint maps the look-at target to the frame centre", () => {
    const pose: CamPose = { pos: [3, 2, 5], target: [0.5, 0.2, -0.3], fov: 35 };
    const p = projectPoint(pose, pose.target, 1080, 1920);
    expect(p.x).toBeCloseTo(540, 3);
    expect(p.y).toBeCloseTo(960, 3);
    expect(p.visible).toBe(true);
  });
  it("orthographic poses project without perspective", () => {
    const pose: CamPose = { kind: "ortho", pos: [0, 0, 10], target: [0, 0, 0], viewHeight: 4 };
    const near = projectPoint(pose, [1, 0, 2], 1080, 1920);
    const far = projectPoint(pose, [1, 0, -2], 1080, 1920);
    expect(near.x).toBeCloseTo(far.x, 6);
    expect(near.x).toBeCloseTo(540 + (1 / 4) * 1920, 3);
  });
  it("orbitMove and poseKeys are pure functions of time", () => {
    const m = { target: [0, 0, 0] as [number, number, number], dist: [8, 6] as [number, number], yaw: [-40, 10] as [number, number], pitch: [30, 20] as [number, number], start: 0, dur: 6 };
    expect(orbitMove(m, 2.5)).toEqual(orbitMove(m, 2.5));
    const a: CamPose = { pos: [0, 0, 5], target: [0, 0, 0], fov: 30 };
    const b: CamPose = { pos: [5, 0, 0], target: [0, 0, 0], fov: 40 };
    expect(poseKeys([[0, a], [1, b]], 1)).toMatchObject({ pos: [5, 0, 0], fov: 40 });
    expect(poseKeys([[0, a], [1, b]], 0.5).pos[0]).toBeGreaterThan(0);
  });
});

describe("three kit: exploded stacks", () => {
  it("assembled at k=0, symmetric and spaced at k=1", () => {
    for (let i = 0; i < 6; i++) expect(explodeOffset(i, 6, 0, 0.4)).toBeCloseTo(0);
    expect(explodeOffset(0, 6, 1, 0.4)).toBeCloseTo(-1);
    expect(explodeOffset(5, 6, 1, 0.4)).toBeCloseTo(1);
    expect(explodeOffset(5, 6, 1, 0.4) - explodeOffset(4, 6, 1, 0.4)).toBeCloseTo(0.4);
  });
  it("outer parts leave first (centre-out stagger)", () => {
    expect(Math.abs(explodeOffset(0, 6, 0.3, 1))).toBeGreaterThan(Math.abs(explodeOffset(2, 6, 0.3, 1)) * 2.5);
  });
});

describe("renderer check (no silent fallback)", () => {
  const scene = (engine?: string) => ({ id: "s1", render: engine ? { engine } : undefined }) as unknown as ResolvedScene;
  const rec = (id: string, tris: number, points = 0) => ({ id, engine: "three", frame: 0, camera: "persp", drawnTriangles: tris, drawCalls: 1, meshes: 1, sceneTriangles: tris, points, post: [] }) as RendererRecord & { frame: number };
  it("fails a declared three scene that drew nothing", () => {
    const r = judgeRenderer(scene("three"), []);
    expect(r.ok).toBe(false);
    expect(r.actual).toBe("dom");
  });
  it("passes a declared mixed scene with real geometry", () => {
    const r = judgeRenderer(scene("mixed"), [rec("s1", 1200)]);
    expect(r.ok).toBe(true);
    expect(r.actual).toBe("three");
  });
  it("ignores a neighbouring scene's 3D layer (transitions)", () => expect(judgeRenderer(scene("three"), [rec("s2", 5000)]).ok).toBe(false));
  it("accepts namespaced layers and particle-only layers", () => expect(judgeRenderer(scene("three"), [rec("s1:particles", 0, 30000)]).ok).toBe(true));
  it("flags a 2D declaration that actually rendered 3D", () => expect(judgeRenderer(scene("remotion-2d"), [rec("s1", 900)]).issue).toMatch(/update the declaration/));
});
