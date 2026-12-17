/**
 * CAD kit — procedural engineering parts (cutaway casings, blade rings, shafts, gears, springs, pistons, vessels,
 * lofted shells, wheels, fasteners) plus flow volumes (air, jet plume, mist, gas, flow ribbons).
 *
 * Ported from Visualize's Engine A (github.com/Aaryan1524/Visualize @ b4811cf, MIT — ./LICENSE-visualize.txt).
 * Every builder returns plain Three.js objects; mount them in a Scene3D with `useCad` + `<primitive>`.
 * Animated parts expose `setTime(seconds, opts)` (seek-safe: call it with the scene time every frame; never use the
 * original `update(dt)`, which accumulates and drifts when Remotion seeks).
 *
 * Look: matte clay tokens + thin architectural edge lines. Reads well on light or dark FV backgrounds; for a tinted
 * part pass `tone` or swap the material after building.
 */
export * from "./materials";
export * from "./surfaces";
export * from "./shells";
export * from "./hardware";
export * from "./instruments";
export * from "./rotors";
export * from "./mechanics";
export * from "./combustor";
export * from "./ribbons";
export * from "./vessels";
export * from "./piston";
export * from "./mist";
export * from "./air";
export * from "./plume";
export * from "./gas";
export { useCad, disposeObject } from "./useCad";
export { buildTurbofan, TURBOFAN_ANCHORS, type TurbofanModel, type TurbofanSim, type TurbofanPartId } from "./models/turbofan";
