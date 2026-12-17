/**
 * Full Visual Studio Three.js kit — the default engine for physical objects, hardware, mechanisms, spaces and
 * scientific phenomena. See skills/fv-3d/SKILL.md ("Three.js first") and src/three/README.md.
 */
export * from "./timing";
export * from "./camera";
export * from "./materials";
export { Scene3D, type Scene3DProps, type RendererRecord } from "./Scene3D";
export { Environment, Lights, type EnvPreset, type LightRig } from "./env";
export { ContactShadows } from "./ContactShadows";
export { type PostOptions } from "./Post";
export { Particles, type ParticleFn, type ParticleOut } from "./Particles";
export { Explode, explodeOffset, CutMesh, useGltf } from "./parts";
export { Callouts3D, SAFE_BOTTOM, SAFE_TOP, type Callout3D } from "./Callouts3D";
