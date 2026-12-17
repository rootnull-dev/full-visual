// Scenes for the 12–15 s motion benchmark "How noise-canceling headphones work".
// Every motion is a pure function of the scene-local frame and is pinned to storyboard events
// (which are pinned to narration words). See ../storyboard.json for the event table.
import React from "react";
import { AbsoluteFill } from "remotion";
import { useEvents, type SceneComponent } from "../../../src/storyboard/SceneContext";
import { Stage } from "../../../src/components/backgrounds/Stage";
import { Headphones3D } from "../../../src/components/three-dimensional/Headphones3D";
import { EarcupCutaway, EARCUP_ANCHORS } from "../../../src/components/objects/EarcupCutaway";
import { JetEngine, SoundRings } from "../../../src/components/objects/JetEngine";
import { Callout } from "../../../src/components/diagrams/Callout";
import { SignalPath } from "../../../src/components/diagrams/SignalPath";
import { Waveform } from "../../../src/components/diagrams/Waveform";
import { AppWindow } from "../../../src/components/interfaces/AppWindow";
import { Oscilloscope } from "../../../src/components/interfaces/Oscilloscope";
import { LevelMeter } from "../../../src/components/charts/LevelMeter";
import { EASE, drift, mix } from "../../../src/animation/motion";
import { FONT_MONO, FONT_SANS } from "../../../src/themes/fonts";

const MINT = "#56C98B";
const NOISE = "#F2B24C";
const PINK = "#E8779F";

/** Small status chip (mono label + dot). */
const Chip: React.FC<{ x: number; y: number; text: string; color: string; t: number }> = ({ x, y, text, color, t }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      transform: `translateY(${(1 - t) * 14}px) scale(${mix(0.9, 1, t)})`,
      opacity: t,
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "12px 20px",
      borderRadius: 999,
      background: "rgba(12,13,18,0.82)",
      border: `1.5px solid ${color}88`,
      boxShadow: `0 10px 30px rgba(0,0,0,0.45), 0 0 24px ${color}33`,
      fontFamily: `"${FONT_MONO}"`,
      fontSize: 24,
      fontWeight: 700,
      color,
      letterSpacing: "0.04em",
      whiteSpace: "nowrap",
    }}
  >
    <div style={{ width: 12, height: 12, borderRadius: 6, background: color, boxShadow: `0 0 12px ${color}` }} />
    {text}
  </div>
);

/* ------------------------------------------------------------------ 1. Hook */
const Hook3D: SceneComponent = () => {
  const { frame, p, at } = useEvents();
  const enter = EASE.out(Math.min(1, frame / 18));
  const listen = p("listening", 10);
  const erase = p("erase", 12, EASE.inOut);
  const noiseIn = p("noise-in", 12);
  const yaw = -38 + frame * 0.55 + erase * 14;
  const ringsOpacity = noiseIn * (1 - erase);
  // wipe line that "erases" the noise, sweeping left→right
  const wipeX = mix(-80, 1160, erase);
  return (
    <AbsoluteFill>
      <Stage tint="indigo" grid horizon={1180} spot={{ x: 540, y: 900, r: 820 }} dust={22} gridShift={frame * 1.2} />
      {/* noise arriving from the left */}
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <SoundRings cx={-140} cy={930} phase={frame / 22} count={5} maxR={620} color={NOISE} opacity={ringsOpacity} arc={64} direction={0} />
        <SoundRings cx={1220} cy={960} phase={frame / 26 + 0.4} count={4} maxR={520} color={NOISE} opacity={ringsOpacity * 0.55} arc={50} direction={180} />
        {erase > 0 && erase < 1 ? <rect x={wipeX - 3} y={520} width={6} height={900} fill={MINT} opacity={0.85} /> : null}
      </svg>
      <div style={{ position: "absolute", left: 0, top: 470, width: 1080, height: 940, opacity: enter, transform: `translateY(${(1 - enter) * 60}px)` }}>
        <Headphones3D width={1080} height={940} yaw={yaw} pitch={10 + drift(frame, 3, 2, 0.6)} roll={-4} micGlow={listen * (0.6 + 0.4 * Math.sin(frame / 3) ** 2)} distance={7.9} accent="#C6CEDA" />
      </div>
      <Chip x={96} y={1290} text="MICS · LISTENING" color={MINT} t={listen} />
      <Chip x={96} y={1370} text="NOISE ERASED" color={MINT} t={p("erase", 10, EASE.out, 6)} />
      {/* subtle flash on erase */}
      <AbsoluteFill style={{ background: MINT, opacity: frame >= at("erase") ? Math.max(0, 0.12 - (frame - at("erase")) * 0.012) : 0, mixBlendMode: "screen" }} />
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ 2. Microphone cutaway */
const CUP = { x: 330, y: 520, s: 1 }; // EarcupCutaway placement (700x760 design box)
const MicCutaway: SceneComponent = () => {
  const { frame, p } = useEvents();
  const reveal = EASE.inOut(Math.min(1, Math.max(0, frame - 3) / 14));
  const mic = p("mic", 12);
  const hears = p("hears", 16, EASE.inOut);
  const hum = p("hum", 10);
  const mx = CUP.x + EARCUP_ANCHORS.mic.x;
  const my = CUP.y + EARCUP_ANCHORS.mic.y;
  const cx = CUP.x + EARCUP_ANCHORS.chip.x;
  const cy = CUP.y + EARCUP_ANCHORS.chip.y;
  const engine = { x: 40, y: 990, size: 240 };
  return (
    <AbsoluteFill>
      <Stage tint="neutral" spot={{ x: 600, y: 900, r: 760 }} dust={16} />
      <div style={{ position: "absolute", left: CUP.x, top: CUP.y, width: 700, height: 760 }}>
        <EarcupCutaway reveal={reveal} micGlow={mic * (0.7 + 0.3 * Math.sin(frame / 2.5) ** 2)} chipGlow={hears * 0.8} accent={MINT} />
      </div>
      <div style={{ position: "absolute", left: engine.x, top: engine.y, transform: `scale(${1 + hum * 0.04 * Math.sin(frame * 1.3)})` }}>
        <JetEngine size={engine.size} spin={frame * 23} glow={hum} />
      </div>
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <SoundRings cx={engine.x + engine.size / 2} cy={engine.y + engine.size / 2} phase={frame / 14} count={4} maxR={340} color={NOISE} opacity={0.55 + hum * 0.45} arc={56} direction={-50} />
        <SignalPath d={`M ${mx + 22} ${my + 6} C ${mx + 80} ${my + 40} ${cx - 90} ${cy - 90} ${cx - 50} ${cy - 30}`} draw={hears} travel={frame / 18} packets={3} color="rgba(86,201,139,0.85)" width={4.5} />
        <Callout ax={mx} ay={my} lx={96} ly={640} title="Outside mic" subtitle="hears the noise first" t={mic} color={MINT} titleSize={32} />
        <Callout ax={engine.x + engine.size / 2} ay={engine.y + engine.size + 8} lx={96} ly={1320} title="Engine hum" subtitle="low and steady" t={hum} color={NOISE} titleSize={30} />
      </svg>
      {/* hum waveform strip under the engine */}
      <div style={{ position: "absolute", left: 330, top: 1300, opacity: hum }}>
        <Waveform width={240} height={90} signal="hum" cycles={3} amplitude={0.8} phase={frame * 0.35} color={NOISE} strokeWidth={4} draw={hum} id="hum-strip" />
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ 3. Inversion in the DSP */
const InvertScope: SceneComponent = () => {
  const { frame, p, at } = useEvents();
  const win = EASE.out(Math.min(1, frame / 14));
  const chip = p("chip", 10);
  const flip = p("flips", 12, EASE.inOut);
  const badge = p("upside", 10, EASE.backOut);
  const phase = frame * 0.22;
  const polarity = Math.cos(Math.PI * flip); // 1 → -1 through 0 (visibly flattens then inverts)
  return (
    <AbsoluteFill>
      <Stage tint="indigo" spot={{ x: 540, y: 900, r: 820 }} dust={14} />
      <AppWindow
        x={70}
        y={540}
        width={940}
        height={760}
        title="ANC · signal processor"
        status={chip > 0.5 ? "PROCESSING" : "IDLE"}
        statusColor={chip > 0.5 ? MINT : "#8C8E97"}
        style={{ opacity: win, transform: `translateY(${(1 - win) * 80}px) scale(${mix(0.94, 1, win)})` }}
      >
        <div style={{ position: "absolute", left: 20, top: 20 }}>
          <Oscilloscope
            width={900}
            height={560}
            channels={[
              { label: "IN", sublabel: "outside mic", color: NOISE, wave: { signal: "hum", cycles: 2.5, amplitude: 0.85, phase, strokeWidth: 5 }, readout: "noise" },
              {
                label: "OUT",
                sublabel: "anti-noise",
                color: MINT,
                wave: { signal: "hum", cycles: 2.5, amplitude: 0.85, phase, polarity, strokeWidth: 5, draw: chip },
                opacity: 0.25 + chip * 0.75,
                readout: flip > 0.5 ? "inverted" : chip > 0.2 ? "copy" : "—",
              },
            ]}
          />
        </div>
        <div style={{ position: "absolute", left: 30, bottom: 26, display: "flex", gap: 16, fontFamily: `"${FONT_MONO}"`, fontSize: 27, color: "#8C8E97" }}>
          <span>polarity</span>
          <span style={{ color: flip > 0.5 ? PINK : "#C9CBD2", fontWeight: 700 }}>{flip > 0.5 ? "−1" : "+1"}</span>
        </div>
      </AppWindow>
      {/* 180° badge */}
      <div
        style={{
          position: "absolute",
          left: 700,
          top: 1218,
          transform: `scale(${badge}) rotate(${(1 - badge) * -20}deg)`,
          transformOrigin: "50% 50%",
          padding: "14px 24px",
          borderRadius: 18,
          background: PINK,
          color: "#16070D",
          fontFamily: `"${FONT_SANS}"`,
          fontSize: 40,
          fontWeight: 800,
          boxShadow: "0 16px 40px rgba(232,119,159,0.35)",
          opacity: frame >= at("upside") ? 1 : 0,
        }}
      >
        180° flip
      </div>
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ 4. Cancellation */
const CancelWaves: SceneComponent = () => {
  const { frame, p } = useEvents();
  const enter = EASE.out(Math.min(1, frame / 12));
  const two = p("two-waves", 16, EASE.inOut);
  const meet = p("meet", 12, EASE.inOut);
  const cancel = p("cancel", 16, EASE.inOut);
  const quiet = p("quiet", 12, EASE.out);
  const phase = frame * 0.22;
  const W = 760;
  const H = 230;
  const noiseY = mix(560, 800, two);
  const antiY = mix(1060, 800, two);
  const sumAmp = 0.85 * (1 - cancel);
  const loud = 0.86 + drift(frame, 11, 0.05, 2);
  const level = mix(loud, 0.08, cancel);
  return (
    <AbsoluteFill>
      <Stage tint="green" spot={{ x: 460, y: 900, r: 820 }} dust={14} />
      <div style={{ position: "absolute", left: 50, top: noiseY, opacity: enter * (1 - meet * 0.7) }}>
        <Waveform width={W} height={H} signal="hum" cycles={2.5} amplitude={0.85} phase={phase} color={NOISE} strokeWidth={6} draw={enter} id="noise" />
      </div>
      <div style={{ position: "absolute", left: 50, top: antiY, opacity: enter * (1 - meet * 0.7) }}>
        <Waveform width={W} height={H} signal="hum" cycles={2.5} amplitude={0.85} phase={phase} polarity={-1} color={MINT} strokeWidth={6} draw={enter} id="anti" />
      </div>
      {/* labels follow the waves until they merge */}
      <div style={{ position: "absolute", left: 70, top: noiseY - 34, opacity: enter * (1 - two), fontFamily: `"${FONT_MONO}"`, fontSize: 24, fontWeight: 700, color: NOISE }}>NOISE</div>
      <div style={{ position: "absolute", left: 70, top: antiY + H + 6, opacity: enter * (1 - two), fontFamily: `"${FONT_MONO}"`, fontSize: 24, fontWeight: 700, color: MINT }}>ANTI-NOISE</div>
      {/* the sum: flattens as the waves cancel */}
      <div style={{ position: "absolute", left: 50, top: 800, opacity: meet }}>
        <Waveform width={W} height={H} signal="hum" cycles={2.5} amplitude={sumAmp} phase={phase} color="#F4F5F7" strokeWidth={7} glow={0.8} draw={meet} id="sum" axis />
      </div>
      <div style={{ position: "absolute", left: 70, top: 1060, opacity: meet, fontFamily: `"${FONT_MONO}"`, fontSize: 24, fontWeight: 700, color: "#F4F5F7" }}>
        WHAT YOU HEAR {cancel > 0.6 ? "≈ 0" : ""}
      </div>
      <div style={{ position: "absolute", left: 880, top: 560, opacity: enter }}>
        <LevelMeter level={level} label="AT EAR" valueLabel={cancel > 0.5 ? "quiet" : "loud"} height={520} width={64} />
      </div>
      <Chip x={70} y={1150} text="NOISE CANCELED" color={MINT} t={quiet} />
    </AbsoluteFill>
  );
};

export const scenes: Record<string, SceneComponent> = { Hook3D, MicCutaway, InvertScope, CancelWaves };
