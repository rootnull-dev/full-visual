import { useEffect, useMemo } from "react";
import * as THREE from "three";

/** Free the GPU resources of a built object tree (geometries, materials, their textures). */
export function disposeObject(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose?.();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat as unknown as Record<string, unknown>)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
  });
}

/**
 * Build a CAD object once (per deps) and dispose it on unmount. Render it with `<primitive object={x.group ?? x} />`.
 * Drive animation from the frame: `x.setTime(t, sim)` in the component body (Scene3D draws after layout).
 */
export function useCad<T>(build: () => T, deps: React.DependencyList = []): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const built = useMemo(build, deps);
  useEffect(
    () => () => {
      const root = (built as { group?: THREE.Object3D }).group ?? (built as unknown as THREE.Object3D);
      if (root instanceof THREE.Object3D) disposeObject(root);
    },
    [built],
  );
  return built;
}
