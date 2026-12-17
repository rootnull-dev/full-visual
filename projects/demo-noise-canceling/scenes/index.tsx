// Scenes for the Phase G demo "How noise-canceling headphones work" (~39 s).
// Every motion is a pure function of the scene-local frame and is pinned to storyboard events,
// which are pinned to narration words (see ../storyboard.json).
import React from "react";
import { AbsoluteFill } from "remotion";
import { useEvents, type SceneComponent } from "../../../src/storyboard/SceneContext";
import { Stage } from "../../../src/components/backgrounds/Stage";
import { Headphones3D } from "../../../src/components/three-dimensional/Headphones3D";
import { EarcupCutaway, EARCUP_ANCHORS } from "../../../src/components/objects/EarcupCutaway";
import { JetEngine, SoundRings } from "../../../src/components/objects/JetEngine";
import { Callout } from "../../../src/components/diagrams/Callout";
import { SignalPath } from "../../../src/components/diagrams/SignalPath";
import { Waveform, SIGNALS, sampleSignal } from "../../../src/components/diagrams/Waveform";
import { AppWindow } from "../../../src/components/interfaces/AppWindow";
import { Oscilloscope } from "../../../src/components/interfaces/Oscilloscope";
import { LevelMeter } from "../../../src/components/charts/LevelMeter";
import { SpectrumBars } from "../../../src/components/charts/SpectrumBars";
import { EASE, drift, mix } from "../../../src/animation/motion";
import { FONT_MONO, FONT_SANS } from "../../../src/themes/fonts";

const MINT = "#56C98B";
const NOISE = "#F2B24C";
const PINK = "#E8779F";
const INK = "#F4F5F7";
const MUTED = "#8C8E97";

const mono = (size: number, color: string, weight = 700): React.CSSProperties => ({ fontFamily: `"${FONT_MONO}"`, fontSize: size, fontWeight: weight, color, letterSpacing: "0.04em" });

/** Small status chip (mono label + dot). */
const Chip: React.FC<{ x: number; y: number; text: string; color: string; t: number; size?: number }> = ({ x, y, text, color, t, size = 28 }) => (
  <div
    style={{
      position: "absolute",
      left: x,
      top: y,
      transform: `translateY(${(1 - t) * 14}px) scale(${mix(0.9, 1, t)})`,
      transformOrigin: "0% 50%",
      opacity: t,
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "12px 20px",
      borderRadius: 999,
      background: "rgba(12,13,18,0.85)",
      border: `1.5px solid ${color}88`,
      boxShadow: `0 10px 30px rgba(0,0,0,0.45), 0 0 24px ${color}33`,
      ...mono(size, color),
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
  const ringsOpacity = noiseIn * (1 - erase);
  const wipeX = mix(-80, 1160, erase);
  return (
    <AbsoluteFill>
      <Stage tint="indigo" grid horizon={1180} spot={{ x: 540, y: 900, r: 820 }} dust={22} gridShift={frame * 1.2} />
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <SoundRings cx={-140} cy={930} phase={frame / 22} count={5} maxR={620} color={NOISE} opacity={ringsOpacity} arc={64} direction={0} />
        <SoundRings cx={1220} cy={960} phase={frame / 26 + 0.4} count={4} maxR={520} color={NOISE} opacity={ringsOpacity * 0.55} arc={50} direction={180} />
        {erase > 0 && erase < 1 ? <rect x={wipeX - 3} y={520} width={6} height={900} fill={MINT} opacity={0.85} /> : null}
      </svg>
      <div style={{ position: "absolute", left: 0, top: 470, width: 1080, height: 940, opacity: enter, transform: `translateY(${(1 - enter) * 60}px)` }}>
        <Headphones3D width={1080} height={940} yaw={-38 + frame * 0.55 + erase * 14} pitch={10 + drift(frame, 3, 2, 0.6)} roll={-4} micGlow={listen * (0.6 + 0.4 * Math.sin(frame / 3) ** 2)} distance={7.9} accent="#C6CEDA" />
      </div>
      <Chip x={96} y={1290} text="MICS · LISTENING" color={MINT} t={listen} />
      <Chip x={96} y={1370} text="NOISE ERASED" color={MINT} t={p("erase", 10, EASE.out, 6)} />
      <AbsoluteFill style={{ background: MINT, opacity: frame >= at("erase") ? Math.max(0, 0.12 - (frame - at("erase")) * 0.012) : 0, mixBlendMode: "screen" }} />
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ 2. Outside microphone + race */
const Race: React.FC<{ y: number; label: string; color: string; fill: number; done?: boolean; t: number }> = ({ y, label, color, fill, done, t }) => (
  <div style={{ position: "absolute", left: 70, top: y, width: 520, opacity: t }}>
    <div style={{ display: "flex", justifyContent: "space-between", ...mono(27, color) }}>
      <span>{label}</span>
      <span style={{ color: done ? color : MUTED }}>{done ? "ARRIVED" : "…"}</span>
    </div>
    <div style={{ marginTop: 10, height: 12, borderRadius: 6, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
      <div style={{ width: `${fill * 100}%`, height: "100%", borderRadius: 6, background: color, boxShadow: `0 0 14px ${color}` }} />
    </div>
  </div>
);

const CUP = { x: 330, y: 520 };
const MicCutaway: SceneComponent = () => {
  const { frame, p } = useEvents();
  const reveal = EASE.inOut(Math.min(1, Math.max(0, frame - 3) / 14));
  const mic = p("mic", 12);
  const hears = p("hears", 16, EASE.inOut);
  const hum = p("hum", 10);
  const race = p("before", 8);
  const fast = p("before", 9, EASE.out, 2);
  const slow = Math.min(0.62, p("before", 70, EASE.linear, 2) * 0.62);
  const mx = CUP.x + EARCUP_ANCHORS.mic.x;
  const my = CUP.y + EARCUP_ANCHORS.mic.y;
  const cx = CUP.x + EARCUP_ANCHORS.chip.x;
  const cy = CUP.y + EARCUP_ANCHORS.chip.y;
  const engine = { x: 40, y: 990, size: 240 };
  return (
    <AbsoluteFill>
      <Stage tint="neutral" spot={{ x: 600, y: 900, r: 760 }} dust={16} />
      <div style={{ position: "absolute", left: CUP.x, top: CUP.y, width: 700, height: 760 }}>
        <EarcupCutaway reveal={reveal} micGlow={mic * (0.7 + 0.3 * Math.sin(frame / 2.5) ** 2)} chipGlow={Math.max(hears * 0.8, fast)} accent={MINT} />
      </div>
      <div style={{ position: "absolute", left: engine.x, top: engine.y, transform: `scale(${1 + hum * 0.04 * Math.sin(frame * 1.3)})` }}>
        <JetEngine size={engine.size} spin={frame * 23} glow={hum} />
      </div>
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <SoundRings cx={engine.x + engine.size / 2} cy={engine.y + engine.size / 2} phase={frame / 14} count={4} maxR={340} color={NOISE} opacity={0.55 + hum * 0.45} arc={56} direction={-50} />
        <SignalPath d={`M ${mx + 22} ${my + 6} C ${mx + 80} ${my + 40} ${cx - 90} ${cy - 90} ${cx - 50} ${cy - 30}`} draw={hears} travel={frame / 18} packets={3} color="rgba(86,201,139,0.85)" width={4.5} />
        <Callout ax={mx} ay={my} lx={96} ly={640} title="Outside mic" subtitle="hears the noise first" t={mic} color={MINT} titleSize={32} />
        <Callout ax={engine.x + engine.size / 2} ay={engine.y + engine.size + 8} lx={96} ly={1300} title="Engine hum" subtitle="low and steady" t={hum} color={NOISE} titleSize={30} />
      </svg>
      <div style={{ position: "absolute", left: 330, top: 1268, opacity: hum * (1 - race) }}>
        <Waveform width={240} height={80} signal="hum" cycles={3} amplitude={0.8} phase={frame * 0.35} color={NOISE} strokeWidth={4} draw={hum} id="hum-strip" />
      </div>
      <Race y={1400} label="MIC → CHIP" color={MINT} fill={fast} done={fast > 0.98} t={race} />
      <Race y={1480} label="NOISE → YOUR EAR" color={NOISE} fill={slow} t={race} />
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ 3. Inversion */
const InvertScope: SceneComponent = () => {
  const { frame, p, at } = useEvents();
  const win = EASE.out(Math.min(1, frame / 14));
  const chip = p("chip", 10);
  const flip = p("flips", 12, EASE.inOut);
  const badge = p("upside", 10, EASE.backOut);
  const speaker = p("speaker", 10);
  const phase = frame * 0.22;
  const polarity = Math.cos(Math.PI * flip);
  return (
    <AbsoluteFill>
      <Stage tint="indigo" spot={{ x: 540, y: 900, r: 820 }} dust={14} />
      <AppWindow
        x={70}
        y={540}
        width={940}
        height={760}
        title="ANC · signal processor"
        status={speaker > 0.5 ? "PLAYING" : chip > 0.5 ? "PROCESSING" : "IDLE"}
        statusColor={chip > 0.5 ? MINT : MUTED}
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
                sublabel: speaker > 0.5 ? "→ speaker" : "anti-noise",
                color: MINT,
                wave: { signal: "hum", cycles: 2.5, amplitude: 0.85, phase, polarity, strokeWidth: 5, draw: chip },
                opacity: 0.25 + chip * 0.75,
                readout: flip > 0.5 ? "inverted" : chip > 0.2 ? "copy" : "—",
              },
            ]}
          />
        </div>
        <div style={{ position: "absolute", left: 30, bottom: 26, display: "flex", gap: 16, ...mono(27, MUTED, 400) }}>
          <span>polarity</span>
          <span style={{ color: flip > 0.5 ? PINK : "#C9CBD2", fontWeight: 700 }}>{flip > 0.5 ? "−1" : "+1"}</span>
        </div>
      </AppWindow>
      <div
        style={{
          position: "absolute",
          left: 700,
          top: 1218,
          transform: `scale(${badge}) rotate(${(1 - badge) * -20}deg)`,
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
      <Chip x={70} y={1340} text="ANTI-NOISE → SPEAKER" color={MINT} t={speaker} />
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ 4. Cancellation */
const W = 760;
const H = 230;
/** x positions (0..1) of the hum signal's main peaks across the drawn width */
function peakXs(cycles: number, phase: number): number[] {
  const h = SIGNALS.hum;
  const xs: number[] = [];
  const n = 400;
  let prev = sampleSignal(h, 0, phase);
  let cur = sampleSignal(h, (1 / n) * cycles, phase);
  for (let i = 2; i <= n; i++) {
    const next = sampleSignal(h, (i / n) * cycles, phase);
    const u = (i - 1) / n;
    if (cur > prev && cur >= next && cur > 0.55 && u > 0.08 && u < 0.92) xs.push(u);
    prev = cur;
    cur = next;
  }
  return xs;
}
const yOf = (u: number, cycles: number, phase: number, amp: number, polarity: number) => {
  const t = Math.min(1, Math.sin(Math.PI * u) * 1.6);
  return H / 2 - polarity * amp * sampleSignal(SIGNALS.hum, u * cycles, phase) * t * (H / 2);
};

const CancelWaves: SceneComponent = () => {
  const { frame, p, at } = useEvents();
  const enter = EASE.out(Math.min(1, frame / 12));
  const two = p("two-waves", 16, EASE.inOut);
  const meet = p("meet", 12, EASE.inOut);
  // the white "what you hear" line: full noise when the waves first meet, flat once they cancel
  const peaks = p("peaks", 10, EASE.backOut);
  const valleys = p("valleys", 10, EASE.backOut);
  const cancel = p("cancel", 16, EASE.inOut);
  const quiet = p("quiet", 12, EASE.out);
  // waves travel, then decelerate to a stop on "peaks" so the markers stay readable
  const P = at("peaks");
  const ph = 0.22 * (frame < P ? frame : P + 4 * EASE.out(Math.min(1, (frame - P) / 8)));
  const noiseY = mix(560, 800, two);
  const antiY = mix(1060, 800, two);
  const sumAmp = 0.85 * (1 - cancel);
  const level = mix(0.86 + drift(frame, 11, 0.05, 2), 0.08, cancel);
  const xs = peakXs(2.5, ph);
  return (
    <AbsoluteFill>
      <Stage tint="green" spot={{ x: 460, y: 900, r: 820 }} dust={14} />
      <div style={{ position: "absolute", left: 50, top: noiseY, opacity: enter * (1 - cancel * 0.7) }}>
        <Waveform width={W} height={H} signal="hum" cycles={2.5} amplitude={0.85} phase={ph} color={NOISE} strokeWidth={6} draw={enter} id="noise" />
      </div>
      <div style={{ position: "absolute", left: 50, top: antiY, opacity: enter * (1 - cancel * 0.7) }}>
        <Waveform width={W} height={H} signal="hum" cycles={2.5} amplitude={0.85} phase={ph} polarity={-1} color={MINT} strokeWidth={6} draw={enter} id="anti" />
      </div>
      <div style={{ position: "absolute", left: 70, top: noiseY - 40, opacity: enter * (1 - two), ...mono(29, NOISE) }}>NOISE</div>
      <div style={{ position: "absolute", left: 70, top: antiY + H + 6, opacity: enter * (1 - two), ...mono(29, MINT) }}>ANTI-NOISE</div>
      {/* peak / valley markers converge on the axis as the waves cancel */}
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        {xs.map((u, i) => {
          const x = 50 + u * W;
          // markers ride the waves, then slide onto the axis as the waves cancel
          const yPeak = 800 + mix(yOf(u, 2.5, ph, 0.85, 1), H / 2, cancel);
          const yValley = 800 + mix(yOf(u, 2.5, ph, 0.85, -1), H / 2, cancel);
          return (
            <g key={i}>
              <circle cx={x} cy={yPeak} r={13 * peaks * (1 - p("quiet", 10))} fill={NOISE} stroke="#0B0C0F" strokeWidth={3} />
              <circle cx={x} cy={yValley} r={13 * valleys * (1 - p("quiet", 10))} fill={MINT} stroke="#0B0C0F" strokeWidth={3} />
              {valleys > 0.5 && cancel < 0.9 ? (
                <>
                  <path d={`M ${x} ${yPeak + 22} L ${x} ${800 + H / 2 - 10}`} stroke={NOISE} strokeWidth={3} strokeDasharray="5 6" opacity={valleys * (1 - cancel)} />
                  <path d={`M ${x} ${yValley - 22} L ${x} ${800 + H / 2 + 10}`} stroke={MINT} strokeWidth={3} strokeDasharray="5 6" opacity={valleys * (1 - cancel)} />
                </>
              ) : null}
            </g>
          );
        })}
      </svg>
      <div style={{ position: "absolute", left: 640, top: 690, opacity: peaks * (1 - cancel), ...mono(27, NOISE) }}>PEAK</div>
      <div style={{ position: "absolute", left: 640, top: 1060, opacity: valleys * (1 - cancel), ...mono(27, MINT) }}>VALLEY</div>
      <div style={{ position: "absolute", left: 50, top: 800, opacity: meet }}>
        <Waveform width={W} height={H} signal="hum" cycles={2.5} amplitude={Math.max(0.001, sumAmp)} phase={ph} color={INK} strokeWidth={7} glow={0.8} draw={meet} id="sum" axis />
      </div>
      <div style={{ position: "absolute", left: 70, top: 1120, opacity: meet, ...mono(29, INK) }}>WHAT YOU HEAR {cancel > 0.6 ? "≈ 0" : ""}</div>
      <div style={{ position: "absolute", left: 880, top: 560, opacity: enter }}>
        <LevelMeter level={level} label="AT EAR" valueLabel={cancel > 0.5 ? "quiet" : "loud"} height={520} width={64} />
      </div>
      <Chip x={70} y={1200} text="NOISE CANCELED" color={MINT} t={quiet} />
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ 5. Feedback microphone */
const CUP5 = { x: 20, y: 540 };
const FeedbackLoop: SceneComponent = () => {
  const { frame, p } = useEvents();
  const enter = EASE.out(Math.min(1, frame / 14));
  const inside = p("inside", 12);
  const left = p("left", 12);
  const loop = p("loop", 18, EASE.inOut);
  const correct = p("correct", 18, EASE.inOut);
  const ix = CUP5.x + EARCUP_ANCHORS.innerMic.x;
  const iy = CUP5.y + EARCUP_ANCHORS.innerMic.y;
  const cx = CUP5.x + EARCUP_ANCHORS.chip.x;
  const cy = CUP5.y + EARCUP_ANCHORS.chip.y;
  const residual = 0.42 * (1 - correct);
  return (
    <AbsoluteFill>
      <Stage tint="neutral" spot={{ x: 420, y: 900, r: 760 }} dust={14} />
      <div style={{ position: "absolute", left: CUP5.x, top: CUP5.y, width: 700, height: 760, opacity: enter, transform: `translateX(${(1 - enter) * -60}px)` }}>
        <EarcupCutaway reveal={1} showInnerMic innerMic={inside * (0.7 + 0.3 * Math.sin(frame / 2.5) ** 2)} chipGlow={Math.max(loop * 0.6, correct)} driverGlow={correct * 0.6} cone={Math.sin(frame * 0.9) * 0.6 * (1 - correct)} accent={MINT} />
      </div>
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <SignalPath d={`M ${ix - 6} ${iy - 24} C ${ix - 40} ${iy - 150} ${cx + 40} ${cy - 170} ${cx + 10} ${cy - 44}`} draw={loop} travel={frame / 16} packets={3} color="rgba(86,201,139,0.85)" width={4.5} />
        <Callout ax={ix} ay={iy} lx={760} ly={660} title="Feedback mic" subtitle="inside the cup" t={inside} color={MINT} titleSize={32} />
      </svg>
      {/* at-ear monitor */}
      <div style={{ position: "absolute", left: 740, top: 860, width: 290, height: 250, borderRadius: 20, background: "rgba(16,17,22,0.9)", border: "1.5px solid rgba(255,255,255,0.12)", opacity: left, transform: `translateY(${(1 - left) * 20}px)` }}>
        <div style={{ position: "absolute", left: 18, top: 14, ...mono(26, MUTED) }}>AT YOUR EAR</div>
        <div style={{ position: "absolute", left: 18, top: 60 }}>
          <Waveform width={254} height={120} signal="rough" cycles={3} amplitude={Math.max(0.01, residual)} phase={frame * 0.3} color={correct > 0.7 ? MINT : NOISE} strokeWidth={4} id="residual" axis />
        </div>
        <div style={{ position: "absolute", left: 18, bottom: 14, ...mono(26, correct > 0.7 ? MINT : NOISE) }}>{correct > 0.7 ? "corrected" : "what's left"}</div>
      </div>
      <Chip x={740} y={1150} text="CHIP ADJUSTS" color={MINT} t={correct} />
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ 6. Spectrum */
const BANDS = 24;
const LOW_END = 7;
const SpectrumScene: SceneComponent = () => {
  const { frame, p } = useEvents();
  const enter = EASE.out(Math.min(1, frame / 14));
  const low = p("low", 14);
  const engines = p("engines", 10);
  const rumble = p("rumble", 10);
  const cancelLow = p("low", 24, EASE.inOut, 8);
  const levels = Array.from({ length: BANDS }, (_, i) => {
    // illustrative noise spectrum: strong steady lows, weaker highs (not a measurement)
    const base = i <= LOW_END ? 0.92 - i * 0.035 : 0.58 - (i - LOW_END) * 0.018;
    const jitter = i <= LOW_END ? drift(frame, i + 1, 0.025, 0.6) : drift(frame, i + 1, 0.12, 2.6);
    const lv = Math.max(0.04, base + jitter);
    const reveal = Math.min(1, Math.max(0, enter * 1.6 - (i / BANDS) * 0.6));
    return lv * reveal * (i <= LOW_END ? mix(1, 0.14, cancelLow) : 1);
  });
  return (
    <AbsoluteFill>
      <Stage tint="green" spot={{ x: 540, y: 880, r: 820 }} dust={12} />
      <div style={{ position: "absolute", left: 70, top: 560, opacity: enter }}>
        <SpectrumBars
          width={940}
          height={640}
          levels={levels}
          colorAt={(i) => (i <= LOW_END ? (cancelLow > 0.5 ? MINT : NOISE) : NOISE)}
          dimmed={(i) => (i <= LOW_END ? 1 : mix(1, 0.55, low))}
          regions={[{ from: 0, to: LOW_END, label: "ANC WORKS HERE", color: MINT, t: low }]}
          lowLabel="LOW"
          highLabel="HIGH"
        />
      </div>
      <div style={{ position: "absolute", left: 70, top: 1250, ...mono(27, MUTED, 400), opacity: enter }}>illustration · loudness by pitch</div>
      <Chip x={70} y={1310} text="ENGINES" color={MINT} t={engines} />
      <Chip x={300} y={1310} text="TRAIN RUMBLE" color={MINT} t={rumble} />
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ 7. Wavelength + padding */
const WaveRow: React.FC<{ y: number; label: string; cycles: number; showSum: number; delayFrac: number; frame: number; color: string; padding?: number; enter: number }> = ({ y, label, cycles, showSum, delayFrac, frame, color, padding = 0, enter }) => {
  const phase = frame * 0.12 * cycles;
  const err = 2 * Math.PI * cycles * delayFrac; // same time delay → phase error grows with pitch
  const residual = Math.abs(2 * Math.sin(err / 2)); // amplitude of noise + delayed anti-noise
  const amp = 0.8;
  const W7 = 820;
  const padX = 470;
  const after = mix(1, 0.15, padding);
  return (
    <div style={{ position: "absolute", left: 70, top: y, width: W7, height: 230, opacity: enter }}>
      <div style={{ position: "absolute", left: 0, top: -40, ...mono(29, color) }}>{label}</div>
      <div style={{ position: "absolute", right: 0, top: -40, ...mono(27, showSum > 0.5 ? (residual > 0.6 ? PINK : MINT) : MUTED) }}>
        {showSum > 0.5 ? (residual > 0.6 ? "doesn't cancel" : "cancels") : ""}
      </div>
      {/* original wave (fades as the sum appears) */}
      <div style={{ position: "absolute", left: 0, top: 0, width: padding > 0 ? padX : W7, height: 230, overflow: "hidden", opacity: 1 - showSum * 0.75 }}>
        <Waveform width={W7} height={230} signal="sine" cycles={cycles} amplitude={amp} phase={phase} color={color} strokeWidth={5} glow={0.5} taper={false} id={`row-${label}`} />
      </div>
      {padding > 0 ? (
        <div style={{ position: "absolute", left: padX, top: 0, width: W7 - padX, height: 230, overflow: "hidden", opacity: 1 - showSum * 0.75 }}>
          <div style={{ position: "absolute", left: -padX, top: 0 }}>
            <Waveform width={W7} height={230} signal="sine" cycles={cycles} amplitude={amp * after} phase={phase} color={color} strokeWidth={5} glow={0.3} taper={false} id={`row-${label}-after`} />
          </div>
        </div>
      ) : null}
      {/* sum with the same small delay */}
      <div style={{ position: "absolute", left: 0, top: 0, opacity: showSum * (1 - padding) }}>
        <Waveform width={W7} height={230} signal="sine" cycles={cycles} amplitude={amp} phase={phase} sumWith={[{ signal: "sine", polarity: -1, amplitude: amp, phase: phase - err }]} color={INK} strokeWidth={5} glow={0.6} taper={false} axis id={`sum-${label}`} />
      </div>
    </div>
  );
};

const WavelengthScene: SceneComponent = () => {
  const { frame, p } = useEvents();
  const enter = EASE.out(Math.min(1, frame / 12));
  const short = p("short", 18, EASE.inOut);
  const sum = p("cancel-try", 14);
  const pad = p("padding", 14, EASE.out);
  const blocks = p("blocks", 16, EASE.inOut);
  const highCycles = mix(3, 9, short);
  return (
    <AbsoluteFill>
      <Stage tint="warm" spot={{ x: 540, y: 900, r: 820 }} dust={12} />
      <WaveRow y={600} label="LOW HUM" cycles={1.5} showSum={sum} delayFrac={0.028} frame={frame} color={NOISE} enter={enter} />
      <WaveRow y={960} label="HIGH-PITCHED" cycles={highCycles} showSum={sum} delayFrac={0.028} frame={frame} color={PINK} padding={blocks} enter={enter} />
      <div style={{ position: "absolute", left: 70, top: 1220, ...mono(27, MUTED, 400), opacity: sum * (1 - pad) }}>same tiny timing error on both</div>
      {/* padding block slides in over the high row */}
      <div
        style={{
          position: "absolute",
          left: 70 + 470 - 30,
          top: 930,
          width: 60,
          height: 290,
          borderRadius: 18,
          transform: `translateY(${(1 - pad) * -520}px)`,
          opacity: pad,
          background: "repeating-radial-gradient(circle at 30% 30%, #3B3F49 0 6px, #2A2D35 6px 12px)",
          border: `2px solid ${NOISE}`,
          boxShadow: `0 0 30px ${NOISE}55`,
        }}
      />
      <Chip x={600} y={1250} text="PADDING BLOCKS HIGHS" color={NOISE} t={blocks} size={22} />
    </AbsoluteFill>
  );
};

/* ------------------------------------------------------------------ 8. Summary */
const Summary3D: SceneComponent = () => {
  const { frame, p, at } = useEvents();
  const enter = EASE.out(Math.min(1, frame / 14));
  const explode = 0.7 * p("active", 22, EASE.inOut) * (1 - p("gone", 14, EASE.inOut));
  const active = p("active", 10, EASE.out, 6);
  const padding = p("padding-highs", 10);
  const gone = p("gone", 12, EASE.inOut);
  const hum = p("hum", 8) * (1 - gone);
  return (
    <AbsoluteFill>
      <Stage tint="indigo" grid horizon={1180} spot={{ x: 540, y: 900, r: 820 }} dust={18} gridShift={frame * 1.2} />
      <svg width={1080} height={1920} style={{ position: "absolute", inset: 0 }}>
        <SoundRings cx={-140} cy={930} phase={frame / 18} count={5} maxR={620} color={NOISE} opacity={hum} arc={64} direction={0} />
      </svg>
      <div style={{ position: "absolute", left: 0, top: 470, width: 1080, height: 940, opacity: enter }}>
        <Headphones3D width={1080} height={940} yaw={-28 + frame * 0.45} pitch={8} roll={-3} explode={explode} micGlow={0.4 + 0.6 * gone} distance={mix(8.2, 12.5, explode / 0.7)} accent="#C6CEDA" />
      </div>
      <Chip x={96} y={1250} text="ACTIVE → LOWS" color={MINT} t={active} size={26} />
      <Chip x={96} y={1335} text="PADDING → HIGHS" color={NOISE} t={padding} size={26} />
      <AbsoluteFill style={{ background: MINT, opacity: frame >= at("gone") ? Math.max(0, 0.14 - (frame - at("gone")) * 0.01) : 0, mixBlendMode: "screen" }} />
    </AbsoluteFill>
  );
};

export const scenes: Record<string, SceneComponent> = { Hook3D, MicCutaway, InvertScope, CancelWaves, FeedbackLoop, SpectrumScene, WavelengthScene, Summary3D };
