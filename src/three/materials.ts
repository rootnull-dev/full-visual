/**
 * Physically based material presets + deterministic procedural textures (no network, no image files).
 * Values follow cinematic-3d-video's looks (MIT) and real-world PBR ranges. Create once per scene (useMemo).
 */
import * as THREE from "three";
import { rng } from "./timing";

export type MaterialPreset =
  | "aluminium"
  | "brushedMetal"
  | "chrome"
  | "gold"
  | "copper"
  | "glossyPlastic"
  | "mattePlastic"
  | "rubber"
  | "silicone"
  | "glass"
  | "tintedGlass"
  | "ceramic"
  | "pcb"
  | "siliconDie"
  | "screen"
  | "floor";

const textureCache = new Map<string, THREE.Texture>();

/** Seeded fine noise (roughness / bump), tileable-ish, built on a canvas. */
export function noiseTexture(seed = 1, size = 256, contrast = 0.25, base = 0.5, streak = 0): THREE.Texture {
  const k = `noise:${seed}:${size}:${contrast}:${base}:${streak}`;
  const hit = textureCache.get(k);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const img = g.createImageData(size, size);
  const r = rng(seed);
  // optional horizontal streaks (brushed metal)
  const rows = new Float32Array(size).map(() => (r() - 0.5) * streak);
  for (let i = 0; i < size * size; i++) {
    const y = Math.floor(i / size);
    const v = Math.max(0, Math.min(1, base + (r() - 0.5) * contrast + rows[y]));
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v * 255;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  textureCache.set(k, t);
  return t;
}

/** Procedural PCB: solder mask, copper traces, vias, silkscreen frame. Returns colour + roughness maps. */
export function pcbTextures(seed = 7, size = 1024, mask = "#0E3B2E") {
  const k = `pcb:${seed}:${size}:${mask}`;
  const hit = textureCache.get(k);
  if (hit) return { map: hit, rough: textureCache.get(k + ":r")! };
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const r = rng(seed);
  g.fillStyle = mask;
  g.fillRect(0, 0, size, size);
  const rc = document.createElement("canvas");
  rc.width = rc.height = size;
  const rg = rc.getContext("2d")!;
  rg.fillStyle = "#9a9a9a"; // solder mask: semi-glossy
  rg.fillRect(0, 0, size, size);
  // traces: orthogonal runs with 45° joints
  g.lineCap = rg.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    let x = r() * size;
    let y = r() * size;
    const w = 2 + Math.floor(r() * 3) * 2;
    g.strokeStyle = `rgba(196,150,74,${0.55 + r() * 0.3})`;
    g.lineWidth = rg.lineWidth = w;
    rg.strokeStyle = "#3a3a3a"; // copper: glossier
    g.beginPath();
    rg.beginPath();
    g.moveTo(x, y);
    rg.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      const len = 30 + r() * 160;
      const dir = Math.floor(r() * 4);
      const diag = r() < 0.3;
      const dx = (dir === 0 ? 1 : dir === 1 ? -1 : 0) * len + (diag ? len * 0.5 : 0);
      const dy = (dir === 2 ? 1 : dir === 3 ? -1 : 0) * len + (diag ? len * 0.5 : 0);
      x = Math.max(8, Math.min(size - 8, x + dx));
      y = Math.max(8, Math.min(size - 8, y + dy));
      g.lineTo(x, y);
      rg.lineTo(x, y);
    }
    g.stroke();
    rg.stroke();
    // via at the end
    g.fillStyle = "#C9A45A";
    g.beginPath();
    g.arc(x, y, w + 2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1a1a1a";
    g.beginPath();
    g.arc(x, y, Math.max(1, w / 2), 0, Math.PI * 2);
    g.fill();
  }
  // silkscreen marks
  g.strokeStyle = "rgba(235,235,225,0.7)";
  g.lineWidth = 3;
  for (let i = 0; i < 10; i++) {
    const w = 40 + r() * 120;
    const h = 30 + r() * 90;
    g.strokeRect(r() * (size - w), r() * (size - h), w, h);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const rough = new THREE.CanvasTexture(rc);
  rough.colorSpace = THREE.NoColorSpace;
  textureCache.set(k, map);
  textureCache.set(k + ":r", rough);
  return { map, rough };
}

/** Radial-gradient sprite for particles (no file). */
export function spriteTexture(size = 64): THREE.Texture {
  const k = `sprite:${size}`;
  const hit = textureCache.get(k);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,255,255,0.75)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  textureCache.set(k, t);
  return t;
}

/** HDR emissive colour: intensity 4–8 blooms (default bloom threshold 2.5, lit white surfaces reach ~2); ≤ 1 never does. */
export const hdr = (hex: string, intensity: number) => new THREE.Color(hex).multiplyScalar(intensity);

export function material(preset: MaterialPreset, opts: { color?: string; seed?: number } = {}): THREE.MeshStandardMaterial {
  const col = (d: string) => new THREE.Color(opts.color ?? d);
  switch (preset) {
    case "aluminium":
      return new THREE.MeshPhysicalMaterial({ color: col("#B8BCC4"), metalness: 1, roughness: 0.32, roughnessMap: noiseTexture(opts.seed ?? 3, 256, 0.3, 0.6), clearcoat: 0.2 });
    case "brushedMetal": {
      const m = new THREE.MeshPhysicalMaterial({ color: col("#A9ADB5"), metalness: 1, roughness: 0.38, anisotropy: 0.8, roughnessMap: noiseTexture(opts.seed ?? 5, 512, 0.15, 0.55, 0.35) });
      return m;
    }
    case "chrome":
      return new THREE.MeshPhysicalMaterial({ color: col("#E8E8EC"), metalness: 1, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05 });
    case "gold":
      return new THREE.MeshPhysicalMaterial({ color: col("#E3B562"), metalness: 1, roughness: 0.22 });
    case "copper":
      return new THREE.MeshPhysicalMaterial({ color: col("#D08A5A"), metalness: 1, roughness: 0.28 });
    case "glossyPlastic":
      return new THREE.MeshPhysicalMaterial({ color: col("#F2F2EE"), metalness: 0, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.15 });
    case "mattePlastic":
      return new THREE.MeshPhysicalMaterial({ color: col("#2A2B30"), metalness: 0, roughness: 0.62, roughnessMap: noiseTexture(opts.seed ?? 9, 256, 0.2, 0.6) });
    case "rubber":
      return new THREE.MeshPhysicalMaterial({ color: col("#1C1D21"), metalness: 0, roughness: 0.85 });
    case "silicone":
      return new THREE.MeshPhysicalMaterial({ color: col("#C9CCD2"), metalness: 0, roughness: 0.55, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color("#ffffff") });
    case "glass":
      return new THREE.MeshPhysicalMaterial({ color: col("#FFFFFF"), metalness: 0, roughness: 0.04, transmission: 1, thickness: 0.4, ior: 1.5, clearcoat: 1, transparent: true });
    case "tintedGlass":
      return new THREE.MeshPhysicalMaterial({ color: col("#1A1C22"), metalness: 0.1, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, reflectivity: 0.6 });
    case "ceramic":
      return new THREE.MeshPhysicalMaterial({ color: col("#ECEAE4"), metalness: 0, roughness: 0.35, clearcoat: 0.6 });
    case "pcb": {
      const { map, rough } = pcbTextures(opts.seed ?? 7);
      return new THREE.MeshPhysicalMaterial({ map, roughnessMap: rough, roughness: 1, metalness: 0.15, clearcoat: 0.3 });
    }
    case "siliconDie":
      return new THREE.MeshPhysicalMaterial({ color: col("#3B3F57"), metalness: 0.6, roughness: 0.18, iridescence: 0.7, iridescenceIOR: 1.4 });
    case "screen":
      return new THREE.MeshPhysicalMaterial({ color: col("#050507"), metalness: 0.2, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02 });
    case "floor":
      return new THREE.MeshStandardMaterial({ color: col("#0B0B0E"), metalness: 0.0, roughness: 0.9 });
  }
}
