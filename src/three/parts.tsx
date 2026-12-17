/**
 * Mechanism helpers: exploded stacks, clipping-plane cutaways with solid-looking caps, and GLTF loading.
 */
import React, { useLayoutEffect, useMemo, useState } from "react";
import { continueRender, delayRender, staticFile } from "remotion";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { EASE3D, clamp01, type Ease } from "./timing";

/**
 * Offset of part `i` of `n` in an exploded stack. k = 0 assembled, 1 fully exploded. Parts leave from the centre out,
 * staggered (outer parts first: they are the ones in the way), with anticipate→move→settle via the move ease.
 */
export function explodeOffset(i: number, n: number, k: number, spacing: number, stagger = 0.12, ease: Ease = EASE3D.move) {
  const c = (n - 1) / 2;
  const rank = Math.abs(i - c) / Math.max(1, c); // 0 centre … 1 outermost
  const delay = (1 - rank) * stagger * (n > 1 ? 1 : 0);
  const local = ease(clamp01((k - delay) / Math.max(0.0001, 1 - stagger)));
  return (i - c) * spacing * local;
}

/** Stack children along an axis and explode them apart by `k`. */
export const Explode: React.FC<{ k: number; spacing: number; axis?: "x" | "y" | "z"; stagger?: number; children: React.ReactNode }> = ({ k, spacing, axis = "y", stagger = 0.12, children }) => {
  const list = React.Children.toArray(children);
  return (
    <group>
      {list.map((ch, i) => {
        const d = explodeOffset(list.length - 1 - i, list.length, k, spacing, stagger);
        const pos: [number, number, number] = axis === "x" ? [d, 0, 0] : axis === "y" ? [0, d, 0] : [0, 0, d];
        return (
          <group key={i} position={pos}>
            {ch}
          </group>
        );
      })}
    </group>
  );
};

/**
 * A mesh cut by a clipping plane. The back faces of the clipped shell are drawn in `capColor` (unlit), so the cut
 * reads as a solid cross-section instead of an empty shell. Keep the plane in world space; the renderer has
 * localClippingEnabled (Scene3D).
 */
export const CutMesh: React.FC<{
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  plane: THREE.Plane;
  capColor?: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
}> = ({ geometry, material, plane, capColor = "#FFB547", castShadow = true, receiveShadow = true, ...t }) => {
  const front = useMemo(() => {
    const m = material.clone();
    m.clippingPlanes = [plane];
    m.clipShadows = true;
    m.side = THREE.FrontSide;
    return m;
  }, [material, plane]);
  const back = useMemo(() => new THREE.MeshBasicMaterial({ color: capColor, side: THREE.BackSide, clippingPlanes: [plane], toneMapped: true }), [capColor, plane]);
  useLayoutEffect(() => () => {
    front.dispose();
    back.dispose();
  }, [front, back]);
  return (
    <group {...t}>
      <mesh geometry={geometry} material={front} castShadow={castShadow} receiveShadow={receiveShadow} />
      <mesh geometry={geometry} material={back} renderOrder={1} />
    </group>
  );
};

const gltfCache = new Map<string, Promise<THREE.Group>>();

/**
 * Load a GLB/GLTF from public/ (path relative to the public dir) and hold the frame until it is ready.
 * Returns a fresh clone per caller so materials can be tweaked per scene. Record the model's licence in the project's
 * assets/manifest.json like every other asset.
 */
export function useGltf(publicPath: string): THREE.Group | null {
  const [obj, setObj] = useState<THREE.Group | null>(null);
  useLayoutEffect(() => {
    const handle = delayRender(`gltf ${publicPath}`);
    let p = gltfCache.get(publicPath);
    if (!p) {
      p = new GLTFLoader().loadAsync(staticFile(publicPath)).then((g) => g.scene);
      gltfCache.set(publicPath, p);
    }
    let alive = true;
    p.then((g) => {
      if (!alive) return;
      const c = g.clone(true);
      c.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
        }
      });
      setObj(c);
      continueRender(handle);
    }).catch((e) => {
      // fail loudly: a declared 3D model must not silently disappear
      throw new Error(`useGltf: could not load ${publicPath}: ${String(e)}`);
    });
    return () => {
      alive = false;
      continueRender(handle);
    };
  }, [publicPath]);
  return obj;
}
