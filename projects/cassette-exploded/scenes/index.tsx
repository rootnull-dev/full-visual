// Project-specific scene components. Export them by name; reference the name in storyboard.json
// scenes[].component. Build them from src/components/* and drive motion with useEvents().
import type { SceneComponent } from "../../../src/storyboard/SceneContext";

export const scenes: Record<string, SceneComponent> = {};
