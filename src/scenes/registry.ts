import type { SceneComponent } from "../storyboard/SceneContext";
import { PROJECT_SCENES } from "../generated/scenes";
import { GENERIC_SCENES } from "./generic";

/**
 * Scene lookup: project-specific scenes (projects/<id>/scenes/index.tsx) take precedence over
 * the generic library in src/scenes/generic.tsx.
 */
export function resolveScene(projectId: string, name: string): SceneComponent {
  const local = PROJECT_SCENES[projectId]?.[name];
  if (local) return local;
  const generic = GENERIC_SCENES[name];
  if (generic) return generic;
  const known = [...Object.keys(PROJECT_SCENES[projectId] ?? {}), ...Object.keys(GENERIC_SCENES)].join(", ");
  throw new Error(`Unknown scene component "${name}" in project "${projectId}". Known: ${known}`);
}
