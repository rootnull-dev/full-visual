/**
 * Camera poses as pure data (a function of time → pose). The same pose drives the WebGL camera (Scene3D's rig) and the
 * 2D overlay projection (callouts, HUD), so labels sit exactly on 3D anchors with no cross-tree state.
 *
 * Moves follow cinematic-3d-video (MIT): push-in + partial orbit with inOutSine, look-at offset to put the hero on a
 * third, vertical framing (portrait needs more distance), FOV 30–40 for products. Pitch 35–55° for "read the mechanism"
 * shots (motion-video-kit quality bar).
 */
import * as THREE from "three";
import { EASE3D, lerp, noise1, type Ease } from "./timing";

export type V3 = [number, number, number];

export type CamPose =
  | { kind?: "persp"; pos: V3; target: V3; fov: number; roll?: number; near?: number; far?: number }
  | { kind: "ortho"; pos: V3; target: V3; /** world units visible vertically */ viewHeight: number; roll?: number; near?: number; far?: number };

const UP = new THREE.Vector3(0, 1, 0);

/** Apply a pose to an existing camera (used by the in-canvas rig and by `makeCamera`). */
export function applyPose(cam: THREE.Camera, pose: CamPose, w: number, h: number) {
  cam.position.set(...pose.pos);
  cam.up.copy(UP);
  cam.lookAt(new THREE.Vector3(...pose.target));
  if (pose.roll) cam.rotateZ(THREE.MathUtils.degToRad(pose.roll));
  if (pose.kind === "ortho") {
    const o = cam as THREE.OrthographicCamera;
    const hh = pose.viewHeight / 2;
    const hw = hh * (w / h);
    o.left = -hw;
    o.right = hw;
    o.top = hh;
    o.bottom = -hh;
    o.zoom = 1;
    o.near = pose.near ?? 0.01;
    o.far = pose.far ?? 500;
    o.updateProjectionMatrix();
  } else {
    const p = cam as THREE.PerspectiveCamera;
    p.fov = pose.fov;
    p.aspect = w / h;
    p.near = pose.near ?? 0.05;
    p.far = pose.far ?? 500;
    p.updateProjectionMatrix();
  }
  cam.updateMatrixWorld(true);
}

export function makeCamera(pose: CamPose, w: number, h: number): THREE.Camera {
  const cam = pose.kind === "ortho" ? new THREE.OrthographicCamera() : new THREE.PerspectiveCamera();
  applyPose(cam, pose, w, h);
  return cam;
}

/** World point → pixel coordinates (and whether it is in front of the camera). */
export function projectPoint(pose: CamPose, p: V3 | THREE.Vector3, w: number, h: number, cam?: THREE.Camera) {
  const c = cam ?? makeCamera(pose, w, h);
  const v = (p instanceof THREE.Vector3 ? p.clone() : new THREE.Vector3(...p)).project(c);
  return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z > -1 && v.z < 1 };
}

/** Pixels per world unit at a world point (for sizing overlay strokes to 3D scale). */
export function pixelsPerUnit(pose: CamPose, at: V3, w: number, h: number) {
  const cam = makeCamera(pose, w, h);
  const a = projectPoint(pose, at, w, h, cam);
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const b = projectPoint(pose, new THREE.Vector3(...at).add(right), w, h, cam);
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Distance at which a bounding sphere of `radius` fills `fill` (0..1) of the limiting frame dimension.
 * Portrait frames are limited by the horizontal FOV, which is why naive framing leaves 9:16 subjects tiny.
 */
export function fitDistance(radius: number, fovDeg: number, aspect: number, fill = 0.75) {
  const vf = THREE.MathUtils.degToRad(fovDeg);
  const hf = 2 * Math.atan(Math.tan(vf / 2) * aspect);
  const lim = Math.min(vf, hf);
  return radius / fill / Math.tan(lim / 2);
}

/** Spherical helper: yaw/pitch in degrees around a target. Pitch > 0 looks down on the subject. */
export function orbitPos(target: V3, dist: number, yawDeg: number, pitchDeg: number): V3 {
  const yaw = THREE.MathUtils.degToRad(yawDeg);
  const pit = THREE.MathUtils.degToRad(pitchDeg);
  return [target[0] + dist * Math.cos(pit) * Math.sin(yaw), target[1] + dist * Math.sin(pit), target[2] + dist * Math.cos(pit) * Math.cos(yaw)];
}

export type OrbitMove = {
  target: V3;
  /** distance at start → end (push-in when end < start) */
  dist: [number, number];
  yaw: [number, number];
  pitch: [number, number];
  fov?: number | [number, number];
  roll?: [number, number];
  /** look-at offset in world units (moves the hero off-centre; e.g. [0,-0.4,0] puts it on the upper third) */
  lookOffset?: V3;
  ease?: Ease;
  /** seconds */
  start: number;
  dur: number;
  /** subtle seeded handheld drift (world units); 0 = locked-off */
  drift?: number;
  seed?: number;
};

/** Push-in + partial orbit (the default "hero product" move). */
export function orbitMove(m: OrbitMove, t: number): CamPose {
  const e = (m.ease ?? EASE3D.inOutSine)(Math.min(1, Math.max(0, (t - m.start) / Math.max(1e-6, m.dur))));
  const d = lerp(m.dist[0], m.dist[1], e);
  const yaw = lerp(m.yaw[0], m.yaw[1], e);
  const pitch = lerp(m.pitch[0], m.pitch[1], e);
  const fov = Array.isArray(m.fov) ? lerp(m.fov[0], m.fov[1], e) : m.fov ?? 35;
  const roll = m.roll ? lerp(m.roll[0], m.roll[1], e) : 0;
  const pos = orbitPos(m.target, d, yaw, pitch);
  const off = m.lookOffset ?? [0, 0, 0];
  const dr = m.drift ?? 0;
  const s = m.seed ?? 1;
  const n = (k: number) => noise1(t * 0.35 + k * 17.3, s) * dr;
  return { pos: [pos[0] + n(1), pos[1] + n(2), pos[2] + n(3)], target: [m.target[0] + off[0], m.target[1] + off[1], m.target[2] + off[2]], fov, roll };
}

/** Interpolate between two poses (both persp or both ortho). */
export function mixPose(a: CamPose, b: CamPose, k: number): CamPose {
  const m3 = (p: V3, q: V3): V3 => [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)];
  const roll = lerp(a.roll ?? 0, b.roll ?? 0, k);
  if (a.kind === "ortho" && b.kind === "ortho") return { kind: "ortho", pos: m3(a.pos, b.pos), target: m3(a.target, b.target), viewHeight: lerp(a.viewHeight, b.viewHeight, k), roll };
  if (a.kind !== "ortho" && b.kind !== "ortho") return { pos: m3(a.pos, b.pos), target: m3(a.target, b.target), fov: lerp(a.fov, b.fov, k), roll };
  return k < 0.5 ? a : b;
}

/** Keyframed camera: [[seconds, pose], …]; spans eased with `ease` (default move). */
export function poseKeys(ks: Array<[number, CamPose]>, t: number, ease: Ease = EASE3D.move): CamPose {
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 0; i < ks.length - 1; i++) {
    const [t0, a] = ks[i];
    const [t1, b] = ks[i + 1];
    if (t <= t1) return mixPose(a, b, ease((t - t0) / Math.max(1e-6, t1 - t0)));
  }
  return ks[ks.length - 1][1];
}

/** Fly-through along a smooth path; looks ahead along the curve, banks into turns. */
export function flyThrough(points: V3[], t: number, start: number, dur: number, opts: { fov?: number; lookAhead?: number; bank?: number; ease?: Ease } = {}): CamPose {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, "centripetal");
  const u = (opts.ease ?? EASE3D.inOutSine)(Math.min(1, Math.max(0, (t - start) / dur)));
  const p = curve.getPointAt(Math.min(0.999, u));
  const q = curve.getPointAt(Math.min(1, u + (opts.lookAhead ?? 0.04)));
  const t0 = curve.getTangentAt(Math.min(0.999, u));
  const t1 = curve.getTangentAt(Math.min(1, u + 0.05));
  const turn = t0.x * t1.z - t0.z * t1.x;
  return { pos: [p.x, p.y, p.z], target: [q.x, q.y, q.z], fov: opts.fov ?? 45, roll: THREE.MathUtils.radToDeg(turn) * (opts.bank ?? 6) };
}
