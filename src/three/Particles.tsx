/**
 * Deterministic particle field: positions are a pure function of (index, per-particle random, time), recomputed each
 * frame on the CPU into one BufferGeometry (5–50k points is fine). No simulation state → seek-safe, frame-accurate.
 * Soft round sprites computed in the shader (no texture), per-point size / alpha / colour, HDR intensity for bloom.
 * Seeded sprite + additive blend recipe from cumalibilgic/cinematic-3d-video particles.js (MIT), reimplemented.
 */
import React, { useLayoutEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { hash01 } from "./timing";

export type ParticleOut = { x: number; y: number; z: number; size: number; alpha: number; r: number; g: number; b: number };
/** r = four stable randoms in [0,1) for this particle */
export type ParticleFn = (i: number, r: [number, number, number, number], o: ParticleOut) => void;

const VS = `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
uniform float uScale; uniform float uOrtho; uniform float uMaxPx;
varying float vAlpha; varying vec3 vColor;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  // capped so points near the camera don't balloon into an additive white-out
  gl_PointSize = min(uMaxPx, uOrtho > 0.5 ? aSize * uScale : aSize * uScale / max(0.001, -mv.z));
  vAlpha = aAlpha; vColor = aColor;
}`;
const FS = `
uniform float uIntensity; uniform float uCore;
varying float vAlpha; varying vec3 vColor;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  float soft = pow(1.0 - d, 1.6);
  float core = smoothstep(0.35, 0.0, d) * uCore;
  gl_FragColor = vec4(vColor * uIntensity * (soft + core), vAlpha * soft);
}`;

export const Particles: React.FC<{
  count: number;
  fn: ParticleFn;
  /** world-unit size (perspective) or pixel size (ortho) multiplier */
  size?: number;
  color?: string;
  /** > 1 makes the particles bloom */
  intensity?: number;
  core?: number;
  additive?: boolean;
  seed?: number;
  renderOrder?: number;
  /** maximum on-screen point size in pixels */
  maxPx?: number;
}> = ({ count, fn, size = 0.05, color = "#ffffff", intensity = 1.5, core = 0.6, additive = true, seed = 1, renderOrder = 2, maxPx = 28 }) => {
  const { camera, size: view } = useThree();
  const ref = useRef<THREE.Points>(null);
  const { geo, mat, rand } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(count), 1));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(new Float32Array(count), 1));
    g.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const m = new THREE.ShaderMaterial({
      vertexShader: VS,
      fragmentShader: FS,
      uniforms: { uScale: { value: 1 }, uOrtho: { value: 0 }, uMaxPx: { value: maxPx }, uIntensity: { value: intensity }, uCore: { value: core } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const r = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) r[i * 4 + k] = hash01(i + seed * 7919, k + 1);
    return { geo: g, mat: m, rand: r };
  }, [count, additive, seed, intensity, core]);
  useLayoutEffect(() => () => {
    geo.dispose();
    mat.dispose();
  }, [geo, mat]);

  const base = useMemo(() => new THREE.Color(color), [color]);
  // recompute every render (each Remotion frame re-renders the parent with a new t baked into fn)
  useLayoutEffect(() => {
    const pos = geo.attributes.position.array as Float32Array;
    const sz = geo.attributes.aSize.array as Float32Array;
    const al = geo.attributes.aAlpha.array as Float32Array;
    const co = geo.attributes.aColor.array as Float32Array;
    const o: ParticleOut = { x: 0, y: 0, z: 0, size: 1, alpha: 1, r: base.r, g: base.g, b: base.b };
    const r4: [number, number, number, number] = [0, 0, 0, 0];
    for (let i = 0; i < count; i++) {
      o.x = o.y = o.z = 0;
      o.size = 1;
      o.alpha = 1;
      o.r = base.r;
      o.g = base.g;
      o.b = base.b;
      r4[0] = rand[i * 4];
      r4[1] = rand[i * 4 + 1];
      r4[2] = rand[i * 4 + 2];
      r4[3] = rand[i * 4 + 3];
      fn(i, r4, o);
      pos[i * 3] = o.x;
      pos[i * 3 + 1] = o.y;
      pos[i * 3 + 2] = o.z;
      sz[i] = o.size * size;
      al[i] = o.alpha;
      co[i * 3] = o.r;
      co[i * 3 + 1] = o.g;
      co[i * 3 + 2] = o.b;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
    geo.computeBoundingSphere();
    const ortho = (camera as THREE.OrthographicCamera).isOrthographicCamera;
    mat.uniforms.uOrtho.value = ortho ? 1 : 0;
    mat.uniforms.uMaxPx.value = maxPx;
    // perspective: pixels per world unit at distance 1 = (viewport height / 2) / tan(fov / 2)
    const fov = (camera as THREE.PerspectiveCamera).fov ?? 40;
    mat.uniforms.uScale.value = ortho ? 1 : view.height / 2 / Math.tan(THREE.MathUtils.degToRad(fov) / 2);
  });

  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} renderOrder={renderOrder} />;
};
