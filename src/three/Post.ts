/**
 * Post-processing chain (three r187 examples/jsm, MIT): RenderPass → HDR clamp → [Bokeh DOF] → [UnrealBloom] →
 * finish (vignette + seeded film grain + subtle chromatic aberration) → OutputPass (ACES + sRGB applied once).
 * The composer renders into a HalfFloat target with 4× MSAA, so emissive values > 1 survive until bloom. Default
 * threshold 2.5: a white diffuse surface under a strong key light reaches ~2 in linear HDR, so a lower threshold makes
 * lit geometry glow (measured on the battery benchmark). Emissives meant to glow use `hdr(color, 4–8)`.
 * Clamp + threshold recipe from cumalibilgic/cinematic-3d-video stage.js (MIT). Grain is seeded by the frame number.
 */
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

export type PostOptions = {
  bloom?: { strength?: number; radius?: number; threshold?: number } | false;
  /** depth of field: focus distance from the camera (world units), aperture (~0.0005–0.005), max blur (~0.005–0.02) */
  dof?: { focus: number; aperture?: number; maxblur?: number } | false;
  /** 0..1 */
  vignette?: number;
  /** 0..0.1 */
  grain?: number;
  /** pixels of red/blue split at the frame edge (0 = off) */
  aberration?: number;
  /** HDR ceiling before bloom (default 6). Tiny specular hot spots above it are what make "glare balls"; lower it
   *  (2–4) for scenes with many glossy edges, raise it for deliberate glints. */
  clamp?: number;
};

const ClampShader = {
  uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uMax: { value: 16 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uMax; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv); gl_FragColor = vec4(min(c.rgb, vec3(uMax)), c.a); }`,
};

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.35 },
    uGrain: { value: 0.035 },
    uSeed: { value: 0 },
    uAberr: { value: 0 },
    uRes: { value: new THREE.Vector2(1080, 1920) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uVignette; uniform float uGrain; uniform float uSeed; uniform float uAberr; uniform vec2 uRes; varying vec2 vUv;
    float h(vec2 p){ p = fract(p * vec2(443.897, 441.423) + uSeed * 0.0137); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
    void main(){
      vec2 d = vUv - 0.5;
      vec2 off = d * (uAberr / uRes.x) * 2.0;
      vec4 c = texture2D(tDiffuse, vUv);
      if (uAberr > 0.0) { c.r = texture2D(tDiffuse, vUv + off).r; c.b = texture2D(tDiffuse, vUv - off).b; }
      float v = smoothstep(0.85, 0.2, length(d * vec2(1.0, 0.82)));
      c.rgb *= mix(1.0, v, uVignette);
      // grain in linear HDR space, scaled by luminance so blacks stay clean
      float n = h(vUv * uRes) - 0.5;
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb += n * uGrain * (0.25 + sqrt(max(l, 0.0)));
      gl_FragColor = c;
    }`,
};

export type FvComposer = { render: (frame: number) => void; dispose: () => void; names: string[]; composer: EffectComposer };

export function createComposer(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, w: number, h: number, o: PostOptions): FvComposer {
  const target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(gl, target);
  composer.setPixelRatio(1);
  composer.setSize(w, h);
  const names: string[] = ["render"];
  composer.addPass(new RenderPass(scene, camera));
  const clampPass = new ShaderPass(ClampShader);
  clampPass.uniforms.uMax.value = o.clamp ?? 6;
  composer.addPass(clampPass);
  names.push("hdr-clamp");
  let bokeh: BokehPass | null = null;
  if (o.dof) {
    bokeh = new BokehPass(scene, camera, { focus: o.dof.focus, aperture: o.dof.aperture ?? 0.0018, maxblur: o.dof.maxblur ?? 0.01 });
    composer.addPass(bokeh);
    names.push("dof");
  }
  if (o.bloom !== false) {
    const b = o.bloom ?? {};
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), b.strength ?? 0.55, b.radius ?? 0.45, b.threshold ?? 2.5));
    names.push("bloom");
  }
  const finish = new ShaderPass(FinishShader);
  finish.uniforms.uVignette.value = o.vignette ?? 0.35;
  finish.uniforms.uGrain.value = o.grain ?? 0.03;
  finish.uniforms.uAberr.value = o.aberration ?? 0;
  finish.uniforms.uRes.value.set(w, h);
  composer.addPass(finish);
  names.push("finish");
  composer.addPass(new OutputPass());
  names.push("output");
  return {
    composer,
    names,
    render(frame: number) {
      finish.uniforms.uSeed.value = frame;
      composer.render();
    },
    /** update DOF focus at runtime (rack focus) */
    dispose() {
      composer.dispose();
      target.dispose();
    },
  };
}

/** Rack focus helper for scenes that animate the focus distance. */
export function setFocus(c: FvComposer | null, focus: number) {
  const p = c?.composer.passes.find((x) => x instanceof BokehPass) as BokehPass | undefined;
  if (p) (p.uniforms as unknown as { focus: { value: number } }).focus.value = focus;
}
