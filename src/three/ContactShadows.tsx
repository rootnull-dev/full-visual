/**
 * Soft contact shadows: render the scene's depth from below into a small target, blur it twice, show it on the floor.
 * Approach ported from pmndrs/drei `ContactShadows` (MIT, © 2020 Paul Henschel) and three.js
 * `webgl_shadow_contact` example (MIT) — reimplemented here (drei is not a dependency).
 * Runs at useFrame priority 0, before the Scene3D render hook (priority 1). Deterministic (no time input).
 */
import React, { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { HorizontalBlurShader } from "three/examples/jsm/shaders/HorizontalBlurShader.js";
import { VerticalBlurShader } from "three/examples/jsm/shaders/VerticalBlurShader.js";

export const ContactShadows: React.FC<{
  y?: number;
  /** floor patch size in world units */
  size?: number;
  /** how far above the floor objects still cast (world units) */
  far?: number;
  opacity?: number;
  blur?: number;
  resolution?: number;
  color?: string;
}> = ({ y = 0, size = 8, far = 3, opacity = 0.7, blur = 2.6, resolution = 512, color = "#000000" }) => {
  const { gl, scene } = useThree();
  const plane = useRef<THREE.Mesh>(null);
  const shadowCam = useRef<THREE.OrthographicCamera>(null);

  const r = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(resolution, resolution);
    rt.texture.generateMipmaps = false;
    const rtBlur = new THREE.WebGLRenderTarget(resolution, resolution);
    rtBlur.texture.generateMipmaps = false;
    const geo = new THREE.PlaneGeometry(size, size).rotateX(Math.PI / 2);
    const blurPlane = new THREE.Mesh(geo);
    const depth = new THREE.MeshDepthMaterial();
    depth.depthTest = depth.depthWrite = false;
    depth.onBeforeCompile = (shader) => {
      shader.uniforms.ucolor = { value: new THREE.Color(color) };
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "uniform vec3 ucolor;\nvoid main() {")
        .replace("vec4( vec3( 1.0 - fragCoordZ ), opacity );", "vec4( ucolor * fragCoordZ * 2.0, ( 1.0 - fragCoordZ ) * 1.0 );");
    };
    const hBlur = new THREE.ShaderMaterial({ ...HorizontalBlurShader, uniforms: THREE.UniformsUtils.clone(HorizontalBlurShader.uniforms), depthTest: false });
    const vBlur = new THREE.ShaderMaterial({ ...VerticalBlurShader, uniforms: THREE.UniformsUtils.clone(VerticalBlurShader.uniforms), depthTest: false });
    return { rt, rtBlur, geo, blurPlane, depth, hBlur, vBlur };
  }, [resolution, size, color]);

  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (!plane.current || !shadowCam.current) return;
    const blurPass = (amount: number) => {
      shadowCam.current!.getWorldPosition(tmp);
      r.blurPlane.position.set(tmp.x, tmp.y + 0.05, tmp.z);
      r.blurPlane.visible = true;
      r.blurPlane.material = r.hBlur;
      r.hBlur.uniforms.tDiffuse.value = r.rt.texture;
      r.hBlur.uniforms.h.value = amount / 256;
      gl.setRenderTarget(r.rtBlur);
      gl.render(r.blurPlane, shadowCam.current!);
      r.blurPlane.material = r.vBlur;
      r.vBlur.uniforms.tDiffuse.value = r.rtBlur.texture;
      r.vBlur.uniforms.v.value = amount / 256;
      gl.setRenderTarget(r.rt);
      gl.render(r.blurPlane, shadowCam.current!);
      r.blurPlane.visible = false;
    };
    const bg = scene.background;
    const ov = scene.overrideMaterial;
    const prevTarget = gl.getRenderTarget();
    scene.background = null;
    plane.current.visible = false;
    scene.overrideMaterial = r.depth;
    gl.setRenderTarget(r.rt);
    gl.clear();
    gl.render(scene, shadowCam.current);
    blurPass(blur);
    blurPass(blur * 0.4);
    gl.setRenderTarget(prevTarget);
    scene.overrideMaterial = ov;
    scene.background = bg;
    plane.current.visible = true;
  }, 0);

  return (
    <group position={[0, y, 0]} rotation-x={Math.PI / 2}>
      <mesh ref={plane} renderOrder={1} geometry={r.geo} scale={[1, -1, 1]} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial map={r.rt.texture} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
      </mesh>
      <orthographicCamera ref={shadowCam} args={[-size / 2, size / 2, size / 2, -size / 2, 0, far]} />
    </group>
  );
};
