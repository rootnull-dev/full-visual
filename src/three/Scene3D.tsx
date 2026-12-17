/**
 * Scene3D — the one Three.js stage every 3D scene uses (Remotion `ThreeCanvas` + R3F, three r187).
 *
 * - Deterministic: animation comes from the Remotion frame (pass values derived from `useCurrentFrame()`); no clocks.
 *   ThreeCanvas renders with frameloop "never" and calls advance() after each frame's layout effects, so the camera rig
 *   (layout effect) and object props are applied before the frame is drawn.
 * - Physically based: ACES filmic tone mapping, sRGB output, PCF shadows (r187: soft via light.shadow.radius), PMREM image lighting (env.tsx).
 * - Post-processing (Post.tsx) through an EffectComposer on a HalfFloat MSAA target: bloom only on HDR emissives,
 *   optional depth of field, vignette + seeded grain, OutputPass (tone map once).
 * - Proof of render: after every rendered frame the hook records what WebGL actually drew (triangles, draw calls,
 *   meshes) and logs `FV_RENDERER {json}` while rendering. `fv keyframes` collects these into review/renderers.json and
 *   fails a scene that declares engine "three" but drew no 3D geometry — there is no silent fallback.
 */
import React, { useLayoutEffect, useMemo, useRef } from "react";
import { ThreeCanvas } from "@remotion/three";
import { useFrame, useThree } from "@react-three/fiber";
import { getRemotionEnvironment, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { applyPose, type CamPose } from "./camera";
import { Environment, type EnvPreset } from "./env";
import { useOptionalSceneCtx } from "../storyboard/SceneContext";
import { createComposer, setFocus, type PostOptions } from "./Post";

export type Scene3DProps = {
  /** telemetry id; defaults to the storyboard scene id. Several layers in one scene: "<sceneId>:<layer>" */
  id?: string;
  camera: CamPose;
  width?: number;
  height?: number;
  /** vertical gradient behind the scene, or "transparent" to composite over 2D layers */
  background?: { top: string; bottom: string; glow?: { color: string; x?: number; y?: number; r?: number } } | "transparent";
  env?: EnvPreset;
  envIntensity?: number;
  envRotation?: number;
  exposure?: number;
  shadows?: boolean;
  post?: PostOptions | false;
  style?: React.CSSProperties;
  children: React.ReactNode;
};

export type RendererRecord = {
  id: string;
  engine: "three";
  frame: number;
  camera: "persp" | "ortho";
  drawnTriangles: number;
  drawCalls: number;
  meshes: number;
  sceneTriangles: number;
  points: number;
  post: string[];
  gpu?: string;
};

declare global {
  interface Window {
    __FV_RENDERERS__?: Record<string, RendererRecord>;
  }
}

function gradientTexture(bg: Exclude<Scene3DProps["background"], "transparent" | undefined>, w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(64, Math.round(w / 4));
  c.height = Math.max(64, Math.round(h / 4));
  const g = c.getContext("2d")!;
  const lin = g.createLinearGradient(0, 0, 0, c.height);
  lin.addColorStop(0, bg.top);
  lin.addColorStop(1, bg.bottom);
  g.fillStyle = lin;
  g.fillRect(0, 0, c.width, c.height);
  if (bg.glow) {
    const gx = (bg.glow.x ?? 0.5) * c.width;
    const gy = (bg.glow.y ?? 0.45) * c.height;
    const gr = (bg.glow.r ?? 0.6) * c.width;
    const rad = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
    rad.addColorStop(0, bg.glow.color);
    rad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = rad;
    g.fillRect(0, 0, c.width, c.height);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const Rig: React.FC<{ pose: CamPose; w: number; h: number }> = ({ pose, w, h }) => {
  const { camera } = useThree();
  useLayoutEffect(() => {
    applyPose(camera, pose, w, h);
  });
  return null;
};

const Stage: React.FC<Omit<Scene3DProps, "width" | "height" | "style" | "children" | "id"> & { id: string; w: number; h: number; children: React.ReactNode }> = (p) => {
  const { gl, scene, camera } = useThree();
  const frame = useCurrentFrame();
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const exposure = useRef(p.exposure ?? 1);
  exposure.current = p.exposure ?? 1;

  // background
  const bgKey = JSON.stringify(p.background ?? null);
  useLayoutEffect(() => {
    if (!p.background || p.background === "transparent") {
      scene.background = null;
      return;
    }
    const t = gradientTexture(p.background, p.w, p.h);
    scene.background = t;
    return () => {
      scene.background = null;
      t.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bgKey, p.w, p.h, scene]);

  // focus is animated per frame (rack focus) without rebuilding the composer
  const postKey = JSON.stringify(p.post ? { ...p.post, dof: p.post.dof ? { ...p.post.dof, focus: 0 } : p.post.dof } : null);
  const focus = useRef(0);
  focus.current = p.post && p.post.dof ? p.post.dof.focus : 0;
  const composer = useMemo(() => (p.post ? createComposer(gl, scene, camera, p.w, p.h, p.post) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gl, scene, camera, p.w, p.h, postKey]);
  useLayoutEffect(() => () => composer?.dispose(), [composer]);

  const gpu = useMemo(() => {
    try {
      const ctx = gl.getContext();
      const ext = ctx.getExtension("WEBGL_debug_renderer_info");
      return String(ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER));
    } catch {
      return undefined;
    }
  }, [gl]);

  // the render hook (priority 1 disables R3F's automatic render; we render exactly once per advance)
  useFrame(() => {
    gl.toneMappingExposure = exposure.current;
    gl.info.autoReset = false;
    gl.info.reset();
    if (composer) {
      setFocus(composer, focus.current);
      composer.render(frameRef.current);
    }
    else gl.render(scene, camera);
    let meshes = 0;
    let sceneTriangles = 0;
    let points = 0;
    scene.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if ((m as unknown as { isMesh?: boolean }).isMesh && m.geometry) {
        meshes++;
        const g = m.geometry;
        sceneTriangles += (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3;
      } else if ((o as THREE.Points).isPoints) {
        points += (o as THREE.Points).geometry.attributes.position?.count ?? 0;
      }
    });
    const rec: RendererRecord = {
      id: p.id,
      engine: "three",
      frame: frameRef.current,
      camera: p.camera.kind === "ortho" ? "ortho" : "persp",
      drawnTriangles: gl.info.render.triangles,
      drawCalls: gl.info.render.calls,
      meshes,
      sceneTriangles: Math.round(sceneTriangles),
      points,
      post: composer ? composer.names : [],
      gpu,
    };
    window.__FV_RENDERERS__ = { ...(window.__FV_RENDERERS__ ?? {}), [p.id]: rec };
    if (getRemotionEnvironment().isRendering) {
      // eslint-disable-next-line no-console
      console.log("FV_RENDERER " + JSON.stringify(rec));
      if (rec.sceneTriangles === 0 && rec.points === 0) console.error("FV_RENDERER_EMPTY " + p.id);
    }
  }, 1);

  return (
    <>
      <Rig pose={p.camera} w={p.w} h={p.h} />
      {p.env !== "none" ? <Environment preset={p.env ?? "studio"} intensity={p.envIntensity ?? 0.8} rotationY={p.envRotation ?? 0} /> : null}
      {p.children}
    </>
  );
};

export const Scene3D: React.FC<Scene3DProps> = ({ width, height, style, children, id, ...rest }) => {
  const cfg = useVideoConfig();
  const sc = useOptionalSceneCtx();
  const layerId = id ?? sc?.scene.id ?? "three";
  const w = width ?? cfg.width;
  const h = height ?? cfg.height;
  const ortho = rest.camera.kind === "ortho";
  return (
    <ThreeCanvas
      width={w}
      height={h}
      style={{ position: "absolute", inset: 0, ...style }}
      dpr={1}
      orthographic={ortho}
      shadows={rest.shadows === false ? false : "percentage"}
      gl={{ antialias: !rest.post, preserveDrawingBuffer: true, alpha: true, powerPreference: "high-performance", localClippingEnabled: true } as unknown as THREE.WebGLRendererParameters}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.localClippingEnabled = true;
      }}
    >
      <Stage {...rest} id={layerId} w={w} h={h}>
        {children}
      </Stage>
    </ThreeCanvas>
  );
};
