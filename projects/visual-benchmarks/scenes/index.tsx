// Visual benchmark library — six short, reusable reference scenes for the Three.js-first engine.
// Each is a pure function of the scene-local frame (seek-safe). See ../brief.md.
import type { SceneComponent } from "../../../src/storyboard/SceneContext";
import { ExplodePhone } from "./ExplodePhone";
import { MicroTransistor } from "./MicroTransistor";
import { RevealLens } from "./RevealLens";
import { NetworkFlow } from "./NetworkFlow";
import { WaveInterference } from "./WaveInterference";
import { BatteryCombo } from "./BatteryCombo";

export const scenes: Record<string, SceneComponent> = {
  ExplodePhone,
  MicroTransistor,
  RevealLens,
  NetworkFlow,
  WaveInterference,
  BatteryCombo,
};
