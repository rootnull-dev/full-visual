import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { Stage } from "../components/backgrounds/Stage";
import { World3D, Block3D, cam3Preset, type Cam3Key } from "../animation/Camera3D";
import { ExplodedStack } from "../components/objects/ExplodedStack";
import { FlowAlongPath, ParticleForm } from "../components/particles/ParticleForm";
import { MagnifierLens } from "../components/diagrams/MagnifierLens";
import { CutawayReveal } from "../components/diagrams/CutawayReveal";
import { FieldLines } from "../components/diagrams/FieldLines";
import { ScanSweep } from "../components/diagrams/ScanSweep";
import { IsoBars, LiveReadout, MicroNote, StampSlam, TileGrid, shareState } from "../components/charts/DataViz";
import { CaptionTrack } from "../components/captions/CaptionTrack";
import { REFERENCE_PRESET } from "../components/captions/presets";
import { overlayRect } from "../components/captions/overlay-rects";
import { EASE, progress } from "../animation/motion";
import { FONT_MONO, FONT_SANS } from "../themes/fonts";
import type { Word } from "../schemas/words";
import "../themes/fonts";
import { Callouts3D, EASE3D, Lights, Scene3D, orbitMove, seg, type V3 } from "../three";
import { buildTurbofan, useCad } from "../three/cad";

/**
 * Original demos of the techniques learned from the reference library (references/library/DESIGN-RULES.md).
 * Each demo is DEMO_FRAMES long. Used by `fv technique-sheet` (contact sheet) and the workspace technique browser
 * (live Player preview). Visuals are our own; nothing is traced from the references.
 */
export const DEMO_FRAMES = 96;

const Title: React.FC<{ text: string; sub: string }> = ({ text, sub }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: 120, textAlign: "center", color: "white", fontFamily: FONT_SANS }}>
    <div style={{ fontSize: 54, fontWeight: 800, letterSpacing: "-0.01em" }}>{text}</div>
    <div style={{ fontFamily: FONT_MONO, fontSize: 24, opacity: 0.55, marginTop: 10 }}>{sub}</div>
  </div>
);

/** A circuit-board plane with chips that stand up when the camera tilts (camera rig + Block3D). */
const CameraDemo: React.FC = () => {
  const keys: Cam3Key[] = [
    ...cam3Preset("tilt-to-oblique", 10, 22, { amount: 55 }),
    ...cam3Preset("orbit", 32, 22, { start: { tilt: 55 }, amount: 18 }),
    ...cam3Preset("dive", 58, 14, { start: { tilt: 55, orbit: 18 }, focus: { x: 640, y: 900 }, amount: 2.4 }),
  ];
  const chips = [
    { x: 300, y: 700, w: 220, d: 220, h: 70, c: "#7B5CD6", n: "CPU" },
    { x: 600, y: 820, w: 160, d: 160, h: 110, c: "#D9A441", n: "MEM" },
    { x: 340, y: 1060, w: 180, d: 120, h: 50, c: "#3FAF7A", n: "GPU" },
  ];
  return (
    <AbsoluteFill>
      <Stage tint="indigo" dust={10} />
      <World3D keys={keys}>
        <div style={{ position: "absolute", left: 180, top: 560, width: 720, height: 800, background: "#0F2A4A", border: "2px solid #2B5D8F", backgroundImage: "linear-gradient(#1E4A78 1px, transparent 1px), linear-gradient(90deg, #1E4A78 1px, transparent 1px)", backgroundSize: "40px 40px" }} />
        {chips.map((c) => (
          <Block3D key={c.n} x={c.x} y={c.y} w={c.w} d={c.d} h={c.h} color={c.c} glow={`${c.c}88`} top={<div style={{ color: "white", fontFamily: FONT_MONO, fontSize: 30, fontWeight: 700, display: "flex", height: "100%", alignItems: "center", justifyContent: "center" }}>{c.n}</div>} />
        ))}
      </World3D>
      <Title text="3D camera rig" sub="tilt-to-oblique → orbit → dive" />
    </AbsoluteFill>
  );
};

const StackDemo: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Stage tint="neutral" dust={8} />
      <ExplodedStack
        explode={progress(f, 8, 34, EASE.inOut)}
        labels={progress(f, 30, 40, EASE.linear)}
        focus={f > 74 ? 1 : null}
        layers={[
          { label: "Battery", sub: "4,000 mAh", color: "#3B4252", pattern: "dots" },
          { label: "Logic board", sub: "chips + traces", color: "#1F5C46", pattern: "traces" },
          { label: "Display", sub: "OLED pixels", color: "#2A2F6E", pattern: "grid" },
          { label: "Touch layer", sub: "sensor grid", color: "#9BB8FF", pattern: "grid", glass: true, thickness: 14 },
        ]}
      />
      <Title text="Exploded stack" sub="layers separate, labels draw in, one layer in focus" />
      <MicroNote text="illustration · parts simplified" />
    </AbsoluteFill>
  );
};

const ParticleDemo: React.FC = () => {
  const f = useCurrentFrame();
  const assemble = progress(f, 6, 40, EASE.linear);
  const dissolve = progress(f, 62, 30, EASE.linear);
  return (
    <AbsoluteFill>
      <Stage tint="black" dust={0} />
      <FlowAlongPath points={[{ x: 90, y: 1500 }, { x: 400, y: 1500 }, { x: 540, y: 1360 }, { x: 990, y: 1360 }]} color="#FFC864" />
      {dissolve <= 0 ? (
        <ParticleForm count={900} from={{ kind: "scatter" }} to={{ kind: "grid", x: 340, y: 660, w: 400, h: 400, cols: 30 }} t={assemble} color={(i) => (i % 7 === 0 ? "#B9A6FF" : "#7FD4FF")} size={4} />
      ) : (
        <ParticleForm count={900} from={{ kind: "grid", x: 340, y: 660, w: 400, h: 400, cols: 30 }} to={{ kind: "scatter", x: 300, y: 300, w: 900, h: 900 }} t={dissolve} fadeOut stagger={0.6} swirl={60} color={(i) => (i % 7 === 0 ? "#B9A6FF" : "#7FD4FF")} size={4} />
      )}
      <Title text="Particles" sub="scatter-to-form · dissolve · flow along a path" />
    </AbsoluteFill>
  );
};

const Chip: React.FC<{ inner?: boolean }> = ({ inner }) => (
  <AbsoluteFill>
    <div style={{ position: "absolute", left: 340, top: 760, width: 400, height: 400, borderRadius: 24, background: inner ? "#101826" : "linear-gradient(135deg,#2C2F38,#15171C)", border: "3px solid #4A505E" }}>
      {inner
        ? Array.from({ length: 64 }, (_, i) => (
            <div key={i} style={{ position: "absolute", left: 20 + (i % 8) * 46, top: 20 + Math.floor(i / 8) * 46, width: 38, height: 38, borderRadius: 4, background: i % 9 === 0 ? "#D9A441" : "#2E7D5B", opacity: 0.9 }} />
          ))
        : <div style={{ color: "#8C93A3", fontFamily: FONT_MONO, fontSize: 34, textAlign: "center", marginTop: 170 }}>SoC</div>}
    </div>
  </AbsoluteFill>
);

const LensDemo: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Stage tint="neutral" dust={6} />
      <MagnifierLens x={540} y={1400} r={220} focus={{ x: 540, y: 960 }} zoom={1.6} t={progress(f, 12, 18)} inside={<Chip inner />} label="MAGNIFIED · INSIDE THE PACKAGE">
        <Chip />
      </MagnifierLens>
      <Title text="Magnifier lens" sub="lens shows the hidden layer, tethered to its source" />
    </AbsoluteFill>
  );
};

const emitters = [220, 330, 440, 550, 660, 770, 880];
const FieldDemo: React.FC = () => {
  const f = useCurrentFrame();
  const reveal = progress(f, 4, 26, EASE.linear);
  const cut = progress(f, 4, 30, EASE.inOut);
  const finger = progress(f, 40, 22, EASE.out);
  const fy = 760 + (1 - finger) * -500;
  return (
    <AbsoluteFill>
      <Stage tint="black" dust={0} />
      <CutawayReveal
        t={cut}
        mode="wipe"
        angle={90}
        outer={<div style={{ position: "absolute", left: 120, top: 900, width: 840, height: 260, borderRadius: 26, background: "linear-gradient(180deg,#2A3140,#11151D)", border: "2px solid #48526A" }} />}
        inner={
          <AbsoluteFill>
            <div style={{ position: "absolute", left: 120, top: 900, width: 840, height: 260, borderRadius: 26, background: "#0B0F17", border: "2px solid #48526A" }} />
            <FieldLines emitters={emitters} y={1080} attractor={finger > 0 ? { x: 550, y: fy + 120, strength: finger } : null} t={reveal} />
          </AbsoluteFill>
        }
      />
      <div style={{ position: "absolute", left: 470, top: fy - 220, width: 160, height: 340, borderRadius: "80px 80px 60px 60px", background: "linear-gradient(180deg,#E7B897,#C98F6E)", opacity: finger > 0 ? 1 : 0 }} />
      {emitters.map((x, i) => (
        <LiveReadout key={x} x={x} y={1190} size={30} alertBelow={90} keys={[{ frame: 40, value: 100 }, { frame: 62, value: 100 - Math.round(38 * Math.exp(-((x - 550) ** 2) / (2 * 110 * 110))) }]} />
      ))}
      <Title text="Cutaway + field lines" sub="x-ray wipe · arcs bend to the finger · readouts drop" />
      <MicroNote text="magnified illustration · values illustrative" corner="bottom-right" />
    </AbsoluteFill>
  );
};

const ScanDemo: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Stage tint="indigo" dust={0} />
      <ParticleForm count={700} from={{ kind: "scatter", x: 160, y: 620, w: 760, h: 700 }} to={{ kind: "scatter", x: 160, y: 620, w: 760, h: 700 }} t={0} color={(i) => ["#7FD4FF", "#B9A6FF", "#FFC864"][i % 3]} size={3.5} drift={2} />
      <ScanSweep x={140} y={600} w={800} h={740} t={progress(f, 10, 70, EASE.linear)} total={5000} />
      <Title text="Scan sweep" sub="one pass over the data, with a live counter" />
    </AbsoluteFill>
  );
};

const GridDemo: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Stage tint="black" dust={0} />
      <TileGrid x={150} y={560} w={780} cols={20} rows={10} t={progress(f, 6, 50, EASE.linear)} state={shareState(0.46)} counterLabel="stuck" />
      <StampSlam text="Unreliable" y={1460} t={progress(f, 66, 12, EASE.linear)} />
      <Title text="Small multiples + stamp" sub="one run becomes a statistic, verdict lands on the word" />
    </AbsoluteFill>
  );
};

const BarsDemo: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Stage tint="warm" dust={6} />
      <IsoBars
        baseY={1560}
        t={progress(f, 6, 34, EASE.linear)}
        maxBefore={30}
        maxAfter={1000}
        rescale={progress(f, 52, 22, EASE.linear)}
        bars={[
          { label: "today", value: 20, color: "#8FA3BF", unit: " GW" },
          { label: "planned", value: 1000, color: "#E07A3F", unit: " GW" },
        ]}
      />
      <Title text="Overshoot, then rescale" sub="the big bar leaves the frame before the axis catches up" />
    </AbsoluteFill>
  );
};

const demoWords: Word[] = ["the", "CPU", "waits", "while", "memory", "is", "far", "away"].map((t, i) => ({
  id: i,
  text: t,
  word: t.toLowerCase(),
  punct: "",
  sentence: 0,
  paragraph: 0,
  start: 0.2 + i * 0.32,
  end: 0.2 + i * 0.32 + 0.26,
  confidence: 1,
  source: "fixture",
}));
const CaptionDemo: React.FC = () => (
  <AbsoluteFill>
    <Stage tint="neutral" dust={6} />
    <CaptionTrack words={demoWords} keywordIds={[1, 4, 7]} keywordColors={{ "1": "#8E6BE8", "4": "#E0A93B", "7": "#E5534B" }} preset={{ ...REFERENCE_PRESET, baselineY: 900, segment: { ...REFERENCE_PRESET.segment, maxWords: 8, maxChars: 60 } }} />
    <Title text="Semantic keyword colours" sub="each concept keeps one colour on its keyword box" />
  </AbsoluteFill>
);

/** Captions dodge an on-screen overlay that sits in their band (timed protect rect from the overlay footprint). */
const CaptionDodgeDemo: React.FC = () => {
  const f = useCurrentFrame();
  const chip = overlayRect({ type: "chip", text: "LATENCY 120 ns", x: 540, y: 360, size: 44, align: "center", startFrame: 0, endFrame: 200 });
  const on = f >= 30;
  return (
    <AbsoluteFill>
      <Stage tint="neutral" dust={6} />
      {on ? (
        <div style={{ position: "absolute", left: chip.x, top: chip.y, width: chip.w, height: chip.h, borderRadius: 999, background: "#E0A93B", color: "#16120A", fontFamily: FONT_MONO, fontSize: 44, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>LATENCY 120 ns</div>
      ) : null}
      <CaptionTrack
        words={demoWords}
        keywordIds={[4]}
        breaksBefore={[4]}
        preset={{ ...REFERENCE_PRESET, segment: { ...REFERENCE_PRESET.segment, maxWords: 4, maxChars: 40 } }}
        zones={[{ startFrame: 0, endFrame: 400, timedProtect: [{ ...chip, startFrame: 30, endFrame: 400 }] }]}
      />
      <div style={{ position: "absolute", left: 0, right: 0, top: 1500, textAlign: "center", color: "white", fontFamily: FONT_SANS }}>
        <div style={{ fontSize: 50, fontWeight: 800 }}>Caption collision avoidance</div>
        <div style={{ fontFamily: FONT_MONO, fontSize: 24, opacity: 0.55, marginTop: 10 }}>{on ? "overlay on screen → phrase moves clear of it" : "no overlay → preset position"}</div>
      </div>
    </AbsoluteFill>
  );
};


/** CAD kit (ported from Visualize, MIT): cutaway turbofan stood upright for 9:16, live fan/flame/plume from setTime. */
const CadDemo: React.FC = () => {
  const f = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = f / fps;
  const fan = useCad(() => buildTurbofan(), []);
  fan.setTime(t, { throttlePct: 85, fanSpeed: 0.9, burnerGlow: 0.9 });
  // model axis is X (intake -X); rotate -90° about Z so the intake is on top: (x, y, z) -> (y, -x, z)
  const up = (p: V3): V3 => [p[1], -p[0], p[2]];
  const pose = orbitMove({ target: [0, -0.35, 0], dist: [22.5, 21], yaw: [58, 34], pitch: [16, 10], fov: 30, start: 0, dur: DEMO_FRAMES / fps, ease: EASE3D.inOutSine, lookOffset: [0, -0.15, 0], drift: 0.004, seed: 4 }, t);
  // anchors on the visible cut faces for this camera (TURBOFAN_ANCHORS suit the lesson's own ortho hero view)
  const labels: Array<[V3, string, "left" | "right"]> = [[[-2.14, 1.15, 0.5], "Fan", "left"], [[-0.6, 0.55, 0.35], "Compressor", "right"], [[0.85, 0.5, 0.25], "Combustor", "left"], [[1.62, 0.5, 0.3], "Turbine", "right"]];
  const items = labels.map(([p, label, side], i) => ({ anchor: up(p), label, side, k: seg(t, 0.4 + i * 0.25, 0.5, EASE3D.linear) }));
  return (
    <AbsoluteFill style={{ background: "#0B0D10" }}>
      <Scene3D camera={pose} background={{ top: "#14171C", bottom: "#07080A", glow: { color: "rgba(198,244,50,0.10)", x: 0.5, y: 0.5, r: 0.55 } }} env="studio" envIntensity={0.8} exposure={1.0} post={{ bloom: { strength: 0.35, radius: 0.5, threshold: 1.2 }, clamp: 3, vignette: 0.2, grain: 0.015 }}>
        <Lights rig="product" intensity={1.1} shadowRadius={6} />
        <group rotation={[0, 0, -Math.PI / 2]}>
          <primitive object={fan.group} />
        </group>
      </Scene3D>
      <Callouts3D pose={pose} width={width} height={height} items={items} accent="#C6F432" fontSize={32} layout="column" />
      <Title text="CAD cutaway" sub="Visualize kit · seek-safe setTime" />
    </AbsoluteFill>
  );
};

export const TECHNIQUE_DEMOS: Array<{ id: string; title: string; techniques: string[]; component: React.FC }> = [
  { id: "camera-rig", title: "3D camera rig", techniques: ["tilt-to-oblique", "perspective-tilt-flip", "dolly-in-macro", "street-level-dive", "grid-dive-to-one", "orbit-object", "board-to-city-metaphor"], component: CameraDemo },
  { id: "exploded-stack", title: "Exploded stack", techniques: ["exploded-view-stack", "isometric-stack", "leader-line-labels", "honesty-footnote"], component: StackDemo },
  { id: "particles", title: "Particles", techniques: ["scatter-to-form", "particle-dissolve", "courier-traffic-flow", "particle-flow"], component: ParticleDemo },
  { id: "magnifier", title: "Magnifier lens", techniques: ["magnifier-lens", "x-ray-cutaway"], component: LensDemo },
  { id: "cutaway-field", title: "Cutaway + field lines", techniques: ["x-ray-cutaway", "transparent-surface-reveal", "field-line-arcs", "live-readout-numbers", "display-stack-cross-section", "honesty-footnote"], component: FieldDemo },
  { id: "scan-sweep", title: "Scan sweep", techniques: ["scan-plane-sweep"], component: ScanDemo },
  { id: "tile-grid", title: "Small multiples + stamp", techniques: ["small-multiples-grid", "grid-fill-construct", "stamp-slam"], component: GridDemo },
  { id: "iso-bars", title: "Overshoot then rescale", techniques: ["axis-rescale-overshoot", "iso-skyscraper-bars", "count-up-number"], component: BarsDemo },
  { id: "caption-dodge", title: "Caption collision avoidance", techniques: ["caption-top-band"], component: CaptionDodgeDemo },
  { id: "cad-cutaway", title: "CAD cutaway (Visualize kit)", techniques: ["x-ray-cutaway", "leader-line-labels", "orbit-object"], component: CadDemo },
  { id: "caption-colors", title: "Semantic keyword colours", techniques: ["semantic-color-coding", "method-color-coding", "keyword-box-handles"], component: CaptionDemo },
];

/** inputProps.demo = one demo id, or "all" to play every demo back to back. */
export const TechniqueGallery: React.FC<{ demo?: string }> = ({ demo = "all" }) => {
  if (demo !== "all") {
    const d = TECHNIQUE_DEMOS.find((x) => x.id === demo) ?? TECHNIQUE_DEMOS[0];
    const C = d.component;
    return <C />;
  }
  return (
    <AbsoluteFill>
      {TECHNIQUE_DEMOS.map((d, i) => (
        <Sequence key={d.id} from={i * DEMO_FRAMES} durationInFrames={DEMO_FRAMES} name={d.title}>
          <d.component />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
