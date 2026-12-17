// Scenes for "How your keyboard knows which key you pressed" (~53 s).
// Every motion is a pure function of the scene-local frame and is pinned to storyboard events,
// which are pinned to narration words (see ../storyboard.json). Claims: ../research.md.
import React from "react";
import { AbsoluteFill, interpolate } from "remotion";
import {
  useEvents,
  withEditable,
  type SceneComponent,
} from "../../../src/storyboard/SceneContext";
import { Stage } from "../../../src/components/backgrounds/Stage";
import { Keyboard3D } from "../../../src/components/three-dimensional/Keyboard3D";
import {
  SwitchCutaway,
  SWITCH_ANCHORS,
} from "../../../src/components/objects/SwitchCutaway";
import {
  KeyMatrix,
  crossing,
} from "../../../src/components/diagrams/KeyMatrix";
import { Callout } from "../../../src/components/diagrams/Callout";
import { SignalPath } from "../../../src/components/diagrams/SignalPath";
import { AppWindow } from "../../../src/components/interfaces/AppWindow";
import { TextEditor } from "../../../src/components/interfaces/TextEditor";
import { EASE, drift, mix, progress } from "../../../src/animation/motion";
import { FONT_MONO, FONT_SANS } from "../../../src/themes/fonts";

const MINT = "#56C98B";
const ROW = "#5AB8FF";
const COL = "#F2B24C";
const PINK = "#E8779F";
const INK = "#F4F5F7";
const MUTED = "#8C8E97";

const mono = (
  size: number,
  color: string,
  weight = 700,
): React.CSSProperties => ({
  fontFamily: `"${FONT_MONO}"`,
  fontSize: size,
  fontWeight: weight,
  color,
  letterSpacing: "0.04em",
});

const Chip: React.FC<{
  x: number;
  y: number;
  text: React.ReactNode;
  color: string;
  t: number;
  size?: number;
}> = ({ x, y, text, color, t, size = 28 }) => (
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
      background: "rgba(12,13,18,0.88)",
      border: `1.5px solid ${color}88`,
      boxShadow: `0 10px 30px rgba(0,0,0,0.45), 0 0 24px ${color}33`,
      ...mono(size, color),
      whiteSpace: "nowrap",
    }}
  >
    <div
      style={{
        width: 12,
        height: 12,
        borderRadius: 6,
        background: color,
        boxShadow: `0 0 12px ${color}`,
      }}
    />
    {text}
  </div>
);

/** A key tap: 0 → 1 in 3 frames, hold, back up over 5 frames. */
const tap = (frame: number, start: number, hold = 4) => {
  if (frame < start) return 0;
  const f = frame - start;
  if (f < 3) return EASE.in(f / 3);
  if (f < 3 + hold) return 1;
  return Math.max(0, 1 - EASE.out((f - 3 - hold) / 5));
};

/* ------------------------------------------------------------------ 1. Hook */
const LETTERS = "QWERTYUIOPASDFGHJKLZXCVBNM".split("");
const Hook3D: SceneComponent = withEditable(
  {
    key: {
      type: "select",
      label: "Pressed key",
      default: "G",
      options: LETTERS,
    },
    question: { type: "text", label: "Question chip", default: "WHICH KEY?" },
    rowLabel: { type: "text", label: "Row label", default: "ROW 3" },
    colLabel: { type: "text", label: "Column label", default: "COL 5" },
    glow: { type: "color", label: "Key glow", default: MINT },
  },
  ({ v }) => {
    const { frame, p, at } = useEvents();
    const enter = EASE.out(Math.min(1, frame / 16));
    // G goes down on "Press" and stays held through the x-ray reveal
    const press =
      frame >= at("press")
        ? EASE.in(Math.min(1, (frame - at("press")) / 3))
        : 0;
    const xray = p("grid", 16, EASE.inOut);
    const push = p("hit", 30, EASE.inOut);
    return (
      <AbsoluteFill>
        <Stage
          tint="indigo"
          grid
          horizon={1240}
          spot={{ x: 540, y: 880, r: 860 }}
          dust={20}
          gridShift={frame * 1.1}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 420,
            width: 1080,
            height: 900,
            opacity: enter,
            transform: `translateY(${(1 - enter) * 50}px)`,
          }}
        >
          <Keyboard3D
            width={1080}
            height={900}
            tilt={mix(48, 62, xray)}
            yaw={-14 + frame * 0.12 + drift(frame, 2, 1.5, 0.5)}
            roll={4}
            distance={mix(12.6, 10.4, push)}
            pressed={{ [v.key]: press }}
            glow={{ [v.key]: Math.max(press * 0.9, xray) }}
            glowColor={v.glow}
            xray={xray * 0.92}
            trace={{ label: v.key, t: p("grid", 12, EASE.out, 8) }}
          />
        </div>
        <Chip
          x={96}
          y={1240}
          text={v.question}
          color={INK}
          t={p("which", 10) * (1 - p("grid", 8))}
        />
        <Chip
          x={96}
          y={1240}
          text={
            <span>
              <span style={{ color: ROW }}>{v.rowLabel}</span> ×{" "}
              <span style={{ color: COL }}>{v.colLabel}</span>
            </span>
          }
          color={v.glow}
          t={p("grid", 10, EASE.out, 10)}
        />
      </AbsoluteFill>
    );
  },
);

/* ------------------------------------------------------------------ 2. Switch cutaway */
const SW = { x: 160, y: 450 };
const SwitchScene: SceneComponent = withEditable(
  {
    keycap: { type: "text", label: "Keycap label", default: "KEYCAP" },
    contacts: { type: "text", label: "Contacts label", default: "CONTACTS" },
    contactsSub: {
      type: "text",
      label: "Contacts subtitle",
      default: "two metal leaves",
    },
    circuit: { type: "text", label: "Circuit label", default: "CIRCUIT" },
    closed: { type: "text", label: "Closed chip", default: "CIRCUIT CLOSED" },
    accent: { type: "color", label: "Circuit colour", default: MINT },
  },
  ({ v }) => {
    const { frame, p, at } = useEvents();
    const reveal = EASE.out(Math.min(1, frame / 14));
    const press = p("touch", 8, EASE.in);
    const closed = p("close", 6);
    const current = frame >= at("close") ? (frame - at("close")) / 40 : 0;
    const ax = SW.x + SWITCH_ANCHORS.contacts.x;
    const ay = SW.y + SWITCH_ANCHORS.contacts.y;
    return (
      <AbsoluteFill>
        <Stage tint="neutral" spot={{ x: 540, y: 820, r: 760 }} dust={14} />
        <div
          style={{
            position: "absolute",
            left: SW.x,
            top: SW.y,
            transform: `translateY(${(1 - reveal) * 80}px) scale(${mix(1.02, 1.1, reveal)})`,
            transformOrigin: "50% 40%",
          }}
        >
          <SwitchCutaway
            press={press}
            current={current}
            loop={0.4 + 0.6 * closed}
            accent={v.accent}
          />
        </div>
        <svg
          width={1080}
          height={1920}
          style={{ position: "absolute", inset: 0, overflow: "visible" }}
        >
          <Callout
            ax={SW.x + SWITCH_ANCHORS.cap.x - 120}
            ay={SW.y + SWITCH_ANCHORS.cap.y + press * 74 - 10}
            lx={110}
            ly={500}
            title={v.keycap}
            t={p("under", 14, EASE.out, 6)}
            color={INK}
            titleSize={30}
          />
          <Callout
            ax={ax}
            ay={ay}
            lx={790}
            ly={700}
            title={v.contacts}
            subtitle={v.contactsSub}
            t={p("contacts", 16)}
            color={COL}
            titleSize={32}
          />
          <Callout
            ax={SW.x + 380}
            ay={SW.y + 720}
            lx={110}
            ly={1290}
            title={v.circuit}
            subtitle="on the board"
            t={p("close", 16)}
            color={v.accent}
            titleSize={30}
          />
        </svg>
        <Chip
          x={110}
          y={1345}
          text={v.closed}
          color={v.accent}
          t={p("close", 10, EASE.out, 4)}
        />
      </AbsoluteFill>
    );
  },
);

/* ------------------------------------------------------------------ 3. One wire per key vs. the matrix */
const WG = { x: 204, y: 480, cell: 96 };
const CHIP = { x: 660, y: 1250 };
const WiringScene: SceneComponent = withEditable(
  {
    counterLabel: {
      type: "text",
      label: "Counter label",
      default: "WIRES TO THE CHIP",
    },
    keysLabel: { type: "text", label: "Keys label", default: "KEYS" },
    chipLabel: { type: "text", label: "Chip label", default: "CHIP" },
    wireColor: { type: "color", label: "Single-wire colour", default: COL },
  },
  ({ v }) => {
    const { frame, p, at } = useEvents();
    const wiresIn = (i: number) =>
      progress(
        frame,
        at("wiring") + (i % 8) * 1.2 + Math.floor(i / 8) * 1.6,
        16,
        EASE.inOut,
      );
    const bundle = p("bundle", 18, EASE.inOut);
    const toGrid = p("grid", 18, EASE.inOut);
    const gridReveal = p("grid", 26, EASE.linear, 4);
    const sixteen = p("sixteen", 14);
    const wave = (r: number, c: number) =>
      progress(frame, at("sixtyfour") + (r + c) * 1.4, 10, EASE.out);
    const pressed: Record<string, number> = {};
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++)
        pressed[`${r},${c}`] =
          wave(r, c) *
          (1 - progress(frame, at("sixtyfour") + (r + c) * 1.4 + 18, 12));
    // counter: 0 → 64 while wires draw, 64 → 16 on "sixteen"
    const wireCount =
      frame < at("sixteen")
        ? Math.round(64 * Math.min(1, Math.max(0, (frame - at("wiring")) / 40)))
        : Math.round(mix(64, 16, sixteen));
    const keysLabel = p("sixtyfour", 12, EASE.out, 6);
    return (
      <AbsoluteFill>
        <Stage tint="black" spot={{ x: 540, y: 760, r: 760 }} dust={12} />
        <svg
          width={1080}
          height={1920}
          style={{ position: "absolute", inset: 0 }}
        >
          {/* one wire per key */}
          <g opacity={1 - toGrid}>
            {Array.from({ length: 64 }).map((_, i) => {
              const r = Math.floor(i / 8);
              const c = i % 8;
              const { x, y } = crossing(WG, r, c);
              const tx = CHIP.x + (c - 3.5) * mix(14, 4, bundle);
              const ty = CHIP.y - 40;
              const d = `M ${x} ${y} C ${x} ${y + 260 - r * 20}, ${tx} ${ty - 220}, ${tx} ${ty}`;
              return (
                <SignalPath
                  key={i}
                  d={d}
                  draw={wiresIn(i)}
                  packets={0}
                  arrow={false}
                  width={mix(2.5, 3.5, bundle)}
                  color={v.wireColor}
                  opacity={0.35 + 0.35 * bundle}
                />
              );
            })}
            {Array.from({ length: 64 }).map((_, i) => {
              const { x, y } = crossing(WG, Math.floor(i / 8), i % 8);
              return (
                <rect
                  key={`k${i}`}
                  x={x - 19}
                  y={y - 19}
                  width={38}
                  height={38}
                  rx={8}
                  fill="rgba(28,31,38,0.95)"
                  stroke="rgba(170,176,190,0.55)"
                  strokeWidth={2}
                />
              );
            })}
          </g>
          {toGrid > 0 ? (
            <g opacity={toGrid}>
              <KeyMatrix
                rows={8}
                cols={8}
                cell={WG.cell}
                x={WG.x}
                y={WG.y}
                reveal={gridReveal}
                pressed={pressed}
                keySize={38}
                lineWidth={4}
                rowColor={ROW}
                colColor={COL}
                hit={null}
              />
            </g>
          ) : null}
          {/* chip */}
          <g>
            <rect
              x={CHIP.x - 120}
              y={CHIP.y - 40}
              width={240}
              height={96}
              rx={16}
              fill="#15171D"
              stroke="#5C6270"
              strokeWidth={3}
            />
            {Array.from({ length: 10 }).map((_, i) => (
              <rect
                key={i}
                x={CHIP.x - 108 + i * 24}
                y={CHIP.y + 56}
                width={10}
                height={16}
                fill="#7A8090"
              />
            ))}
            <text
              x={CHIP.x}
              y={CHIP.y + 18}
              textAnchor="middle"
              fontFamily={`"${FONT_MONO}"`}
              fontWeight={800}
              fontSize={30}
              fill={INK}
            >
              {v.chipLabel}
            </text>
          </g>
        </svg>
        {/* counter */}
        <div
          style={{
            position: "absolute",
            left: 90,
            top: 1300,
            opacity: p("wiring", 10),
          }}
        >
          <div style={{ ...mono(26, MUTED) }}>{v.counterLabel}</div>
          <div
            style={{
              fontFamily: `"${FONT_SANS}"`,
              fontWeight: 800,
              fontSize: 132,
              lineHeight: 1.05,
              color: frame >= at("sixteen") ? MINT : v.wireColor,
              letterSpacing: "-0.02em",
            }}
          >
            {wireCount}
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            left: 410,
            top: 1300,
            opacity: keysLabel,
            transform: `translateX(${(1 - keysLabel) * -30}px)`,
          }}
        >
          <div style={{ ...mono(26, MUTED) }}>{v.keysLabel}</div>
          <div
            style={{
              fontFamily: `"${FONT_SANS}"`,
              fontWeight: 800,
              fontSize: 132,
              lineHeight: 1.05,
              color: INK,
            }}
          >
            64
          </div>
        </div>
        <Chip
          x={90}
          y={1222}
          text={
            <span>
              <span style={{ color: ROW }}>8 ROWS</span> +{" "}
              <span style={{ color: COL }}>8 COLUMNS</span>
            </span>
          }
          color={MINT}
          t={p("cross", 10)}
          size={24}
        />
      </AbsoluteFill>
    );
  },
);

/* ------------------------------------------------------------------ 4. Scanning */
const SM = { x: 200, y: 700, cell: 140 };
const SCAN_LABELS = [
  ["1", "2", "3", "4", "5"],
  ["Q", "W", "E", "R", "T"],
  ["A", "S", "D", "F", "G"],
  ["Z", "X", "C", "V", "B"],
];
const HIT = { r: 2, c: 4 };
const ScanScene: SceneComponent = withEditable(
  {
    sendLabel: {
      type: "text",
      label: "Send label",
      default: "SEND → one column at a time",
    },
    readLabel: {
      type: "text",
      label: "Read label",
      default: "READ ← every row at once",
    },
    windowTitle: {
      type: "text",
      label: "Window title",
      default: "matrix scan",
    },
    resultKey: { type: "text", label: "Result key", default: "G" },
    stepFrames: {
      type: "number",
      label: "Frames per column",
      default: 6,
      min: 2,
      max: 20,
      step: 1,
    },
  },
  ({ v }) => {
    const { frame, p, at } = useEvents();
    const STEP = Math.round(v.stepFrames);
    const reveal = progress(frame, 0, 22, EASE.linear);
    const start = at("column");
    // first frame at/after "lights" where the sweep sits on the hit column -> hold there
    let hold = at("lights");
    while (Math.floor((hold - start) / STEP) % 5 !== HIT.c) hold++;
    const scanning = frame >= start;
    const idx = scanning
      ? Math.floor((Math.min(frame, hold) - start) / STEP)
      : -1;
    const col = idx >= 0 ? idx % 5 : -1;
    const io = p("column", 10);
    const keyDown = p("column", 4);
    const lit = col === HIT.c ? 1 : 0;
    const colDrive = [0, 1, 2, 3, 4].map((c) => (c === col ? 1 : 0));
    const rowRead = [0, 1, 2, 3].map((r) =>
      r === HIT.r ? lit * (frame >= hold ? 1 : 0.9) : 0,
    );
    const passes = idx >= 0 ? Math.floor(idx / 5) : 0;
    // last four scan steps, as the controller would log them (rows listed top→bottom)
    const reading = frame >= at("rows");
    const log: string[] = [];
    for (let k = Math.max(0, idx - 3); k <= idx; k++) {
      const c = k % 5;
      log.push(
        `drive col ${c + 1}` +
          (reading ? `   rows ${c === HIT.c ? "0010" : "0000"}` : ""),
      );
    }
    const result = p("key", 12);
    return (
      <AbsoluteFill>
        <Stage tint="neutral" spot={{ x: 540, y: 780, r: 760 }} dust={12} />
        <svg
          width={1080}
          height={1920}
          style={{ position: "absolute", inset: 0, overflow: "visible" }}
        >
          <KeyMatrix
            rows={4}
            cols={5}
            cell={SM.cell}
            x={SM.x}
            y={SM.y}
            labels={SCAN_LABELS}
            reveal={reveal}
            pressed={{ [`${HIT.r},${HIT.c}`]: keyDown }}
            colDrive={colDrive}
            rowRead={rowRead}
            showIO={io}
            hit={{ ...HIT, t: p("crossing", 12) }}
            keySize={74}
            rowColor={ROW}
            colColor={COL}
          />
          <text
            x={70}
            y={SM.y - 196}
            fontFamily={`"${FONT_MONO}"`}
            fontSize={24}
            fontWeight={700}
            fill={COL}
            opacity={io}
          >
            {v.sendLabel}
          </text>
          <text
            x={1040}
            y={SM.y - 196}
            textAnchor="end"
            fontFamily={`"${FONT_MONO}"`}
            fontSize={24}
            fontWeight={700}
            fill={ROW}
            opacity={p("rows", 10)}
          >
            {v.readLabel}
          </text>
        </svg>
        <AppWindow
          x={70}
          y={1240}
          width={540}
          height={250}
          title={v.windowTitle}
          status={
            scanning
              ? frame >= hold
                ? "KEY FOUND"
                : `PASS ${passes + 1}`
              : "IDLE"
          }
          statusColor={frame >= hold ? MINT : COL}
        >
          <div
            style={{
              padding: "14px 22px",
              ...mono(25, "#C9CBD2", 600),
              lineHeight: 1.45,
              opacity: p("chip", 10),
            }}
          >
            {log.length === 0 ? (
              <div style={{ color: MUTED }}>waiting…</div>
            ) : null}
            {log.map((l, i) => (
              <div
                key={i}
                style={{
                  color: l.includes("0010")
                    ? MINT
                    : i === log.length - 1
                      ? INK
                      : MUTED,
                }}
              >
                {"> "}
                {l}
              </div>
            ))}
          </div>
        </AppWindow>
        <Chip
          x={70}
          y={1160}
          text={
            <span>
              <span style={{ color: ROW }}>ROW 3</span> ×{" "}
              <span style={{ color: COL }}>COL 5</span> ={" "}
              <span style={{ color: INK }}>{v.resultKey}</span>
            </span>
          }
          color={MINT}
          t={result}
          size={30}
        />
      </AbsoluteFill>
    );
  },
);

/* ------------------------------------------------------------------ 5. Bounce + debounce */
// Raw contact: toggles at these fractions of the trace after the press edge, then stays high.
const BOUNCES = [0.18, 0.205, 0.235, 0.25, 0.275, 0.29, 0.315];
const STABLE_AT = 0.33;
const CLEAN_AT = 0.56;
const rawLevel = (u: number) => {
  if (u < BOUNCES[0]) return 0;
  if (u >= STABLE_AT) return 1;
  let level = 0;
  for (const b of BOUNCES) if (u >= b) level = 1 - level;
  return level;
};
const tracePath = (
  w: number,
  h: number,
  upTo: number,
  fn: (u: number) => number,
) => {
  const pts: string[] = [];
  let prev = fn(0);
  pts.push(`M 0 ${h - prev * h}`);
  const N = 600;
  for (let i = 1; i <= Math.floor(N * upTo); i++) {
    const u = i / N;
    const v = fn(u);
    const x = u * w;
    if (v !== prev) pts.push(`L ${x} ${h - prev * h} L ${x} ${h - v * h}`);
    prev = v;
    if (i === Math.floor(N * upTo)) pts.push(`L ${x} ${h - v * h}`);
  }
  return pts.join(" ");
};
const BounceScene: SceneComponent = withEditable(
  {
    windowTitle: {
      type: "text",
      label: "Scope title",
      default: "contact signal · one key press",
    },
    rawLabel: { type: "text", label: "Raw channel", default: "RAW CONTACT" },
    cleanLabel: { type: "text", label: "Clean channel", default: "DEBOUNCED" },
    rawTyped: {
      type: "text",
      label: "Typed without debounce",
      default: "gggg",
    },
    cleanTyped: { type: "text", label: "Typed with debounce", default: "g" },
    chip: {
      type: "text",
      label: "Problem chip",
      default: "ONE TAP → MANY LETTERS",
    },
    bounceColor: { type: "color", label: "Bounce colour", default: PINK },
  },
  ({ v }) => {
    const { frame, p, at } = useEvents();
    // time axis of the trace: the press edge lands on "bounce", the bounces span "flickering on and off", stable by "settle"
    const draw = interpolate(
      frame,
      [8, at("bounce"), at("settle"), at("settle") + 30],
      [0, BOUNCES[0], STABLE_AT, 1],
      { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
    );
    const afterSteady = frame >= at("steady");
    const cleanDraw = afterSteady
      ? CLEAN_AT + (1 - CLEAN_AT) * p("steady", 14, EASE.linear)
      : CLEAN_AT * p("waits", 16, EASE.linear);
    const W = 860;
    const H = 120;
    const edges = BOUNCES.filter((b) => b <= draw).length;
    const pressesCounted = Math.ceil(edges / 2);
    const windowT = p("waits", 12);
    const steady = p("steady", 10);
    const rawText = v.rawTyped.slice(
      0,
      Math.max(
        0,
        Math.min(v.rawTyped.length, Math.floor((frame - at("tap")) / 3) + 1),
      ),
    );
    const cleanText = frame >= at("tap") + 2 ? v.cleanTyped : "";
    const enter = EASE.out(Math.min(1, frame / 14));
    return (
      <AbsoluteFill>
        <Stage tint="warm" spot={{ x: 540, y: 760, r: 760 }} dust={10} />
        <div
          style={{
            opacity: enter,
            transform: `translateY(${(1 - enter) * 40}px)`,
          }}
        >
          <AppWindow
            x={70}
            y={460}
            width={940}
            height={540}
            title={v.windowTitle}
            status={
              frame >= at("steady")
                ? "1 PRESS"
                : edges > 0
                  ? `${pressesCounted} PRESSES?`
                  : "ARMED"
            }
            statusColor={frame >= at("steady") ? MINT : PINK}
          >
            <svg
              width={940}
              height={480}
              style={{ position: "absolute", left: 0, top: 0 }}
            >
              {Array.from({ length: 11 }).map((_, i) => (
                <line
                  key={i}
                  x1={40 + i * 86}
                  x2={40 + i * 86}
                  y1={20}
                  y2={460}
                  stroke="rgba(255,255,255,0.05)"
                  strokeWidth={1.5}
                />
              ))}
              <text
                x={40}
                y={52}
                fontFamily={`"${FONT_MONO}"`}
                fontSize={25}
                fontWeight={700}
                fill={PINK}
              >
                {v.rawLabel}
              </text>
              <text
                x={900}
                y={52}
                textAnchor="end"
                fontFamily={`"${FONT_MONO}"`}
                fontSize={25}
                fill="#C9CBD2"
                opacity={p("flicker", 8)}
              >
                edges seen: {edges}
              </text>
              <g transform="translate(40 80)">
                <path
                  d={tracePath(W, H, draw, rawLevel)}
                  fill="none"
                  stroke={v.bounceColor}
                  strokeWidth={5}
                  strokeLinejoin="round"
                />
                {/* bounce zone highlight */}
                <rect
                  x={BOUNCES[0] * W - 8}
                  y={-12}
                  width={(STABLE_AT - BOUNCES[0]) * W + 16}
                  height={H + 24}
                  rx={10}
                  fill={PINK}
                  opacity={0.08 * p("flicker", 10)}
                  stroke={PINK}
                  strokeOpacity={0.4 * p("flicker", 10)}
                  strokeDasharray="6 6"
                />
              </g>
              <line
                x1={20}
                x2={920}
                y1={250}
                y2={250}
                stroke="rgba(255,255,255,0.08)"
                strokeWidth={1.5}
              />
              <text
                x={40}
                y={292}
                fontFamily={`"${FONT_MONO}"`}
                fontSize={25}
                fontWeight={700}
                fill={MINT}
                opacity={p("waits", 8)}
              >
                {v.cleanLabel}
              </text>
              <g transform="translate(40 320)" opacity={p("waits", 8)}>
                <path
                  d={tracePath(W, H, cleanDraw, (u) =>
                    u >= CLEAN_AT && afterSteady ? 1 : 0,
                  )}
                  fill="none"
                  stroke={MINT}
                  strokeWidth={5}
                />
                {/* wait-for-steady window */}
                <g opacity={windowT}>
                  <rect
                    x={STABLE_AT * W}
                    y={-30}
                    width={(CLEAN_AT - STABLE_AT) * W * windowT}
                    height={H + 40}
                    rx={8}
                    fill={MINT}
                    opacity={0.1}
                  />
                  <text
                    x={STABLE_AT * W + 8}
                    y={H + 2}
                    fontFamily={`"${FONT_MONO}"`}
                    fontSize={22}
                    fontWeight={700}
                    fill={MINT}
                  >
                    WAIT FOR STEADY
                  </text>
                </g>
                {steady > 0 ? (
                  <circle
                    cx={CLEAN_AT * W}
                    cy={0}
                    r={10 + 18 * (1 - steady)}
                    fill="none"
                    stroke={MINT}
                    strokeWidth={4}
                    opacity={1 - steady * 0.6}
                  />
                ) : null}
              </g>
            </svg>
          </AppWindow>
        </div>
        <TextEditor
          x={70}
          y={1040}
          width={450}
          height={200}
          title="without debounce"
          lines={[rawText]}
          frame={frame}
          fontSize={56}
          highlightColor={PINK}
        />
        <TextEditor
          x={560}
          y={1040}
          width={450}
          height={200}
          title="with debounce"
          lines={[cleanText]}
          frame={frame}
          fontSize={56}
          highlightColor={MINT}
        />
        <Chip
          x={70}
          y={1265}
          text={v.chip}
          color={v.bounceColor}
          t={p("tap", 10, EASE.out, 6)}
          size={26}
        />
      </AbsoluteFill>
    );
  },
);

/* ------------------------------------------------------------------ 6. Ghost keys and diodes */
const GM = { x: 380, y: 800, cell: 330 };
const GHOST_LABELS = [
  ["A", "B"],
  ["C", "D"],
];
const GhostScene: SceneComponent = withEditable(
  {
    ghostLabel: { type: "text", label: "Ghost label", default: "GHOST" },
    problemChip: {
      type: "text",
      label: "Problem chip",
      default: "3 PRESSED · 4 SEEN",
    },
    fixedChip: {
      type: "text",
      label: "Fixed chip",
      default: "DIODES · 3 SEEN",
    },
    diodeChip: {
      type: "text",
      label: "Diode chip",
      default: "ONE-WAY DIODE AT EACH SWITCH",
    },
    sneakColor: { type: "color", label: "Sneak path colour", default: PINK },
  },
  ({ v }) => {
    const { frame, p, at } = useEvents();
    const reveal = progress(frame, 0, 18, EASE.linear);
    const pressA = p("three", 4, EASE.in);
    const pressB = p("three", 4, EASE.in, 5);
    const pressD = p("three", 4, EASE.in, 10);
    const top = GM.y - GM.cell * 0.7;
    const right = GM.x + GM.cell + GM.cell * 0.7;
    const a = crossing(GM, 0, 0);
    const b = crossing(GM, 0, 1);
    const d = crossing(GM, 1, 1);
    const sneakD = `M ${a.x} ${top} L ${a.x} ${a.y} L ${b.x} ${b.y} L ${d.x} ${d.y} L ${right} ${d.y}`;
    const blockedD = `M ${a.x} ${top} L ${a.x} ${a.y} L ${b.x - 6} ${b.y}`;
    const diodes = p("diode", 12);
    const blocked = frame >= at("blocks");
    const sneak = blocked ? 0 : p("sneak", 40, EASE.linear);
    const sneakFade = 1 - p("diode", 10);
    const blockDraw = p("blocks", 22, EASE.linear);
    const blockMark = progress(frame, at("blocks") + 22, 10, EASE.backOut);
    const ghostT = p("ghost", 10) * (1 - p("blocks", 10, EASE.out, 24));
    const row1High =
      frame >= at("fourth") && !(frame >= at("blocks") + 24) ? 1 : 0;
    return (
      <AbsoluteFill>
        <Stage tint="indigo" spot={{ x: 560, y: 860, r: 760 }} dust={12} />
        <svg
          width={1080}
          height={1920}
          style={{ position: "absolute", inset: 0, overflow: "visible" }}
        >
          <KeyMatrix
            rows={2}
            cols={2}
            cell={GM.cell}
            x={GM.x}
            y={GM.y}
            labels={GHOST_LABELS}
            reveal={reveal}
            pressed={{ "0,0": pressA, "0,1": pressB, "1,1": pressD }}
            colDrive={[p("three", 8, EASE.out, 12), 0]}
            rowRead={[p("sneak", 8, EASE.out, 8), row1High]}
            showIO={p("three", 10)}
            ghost={{ r: 1, c: 0, t: ghostT }}
            diodes={diodes}
            keySize={128}
            lineWidth={6}
            rowColor={ROW}
            colColor={COL}
          />
          <g opacity={sneakFade}>
            <SignalPath
              d={sneakD}
              draw={sneak}
              travel={frame / 30}
              packets={4}
              color={v.sneakColor}
              width={8}
              arrow
              packetColor="#FFD3E2"
            />
          </g>
          {blocked ? (
            <g>
              <SignalPath
                d={blockedD}
                draw={blockDraw}
                travel={frame / 30}
                packets={3}
                color={MINT}
                width={8}
                arrow={false}
                packetColor="#C9FFE2"
              />
              <g
                transform={`translate(${b.x - 40} ${b.y - 70}) scale(${blockMark})`}
                opacity={blockMark > 0 ? 1 : 0}
              >
                <circle r={30} fill="#1A0D12" stroke={PINK} strokeWidth={5} />
                <path
                  d="M -12 -12 L 12 12 M 12 -12 L -12 12"
                  stroke={PINK}
                  strokeWidth={6}
                  strokeLinecap="round"
                />
              </g>
            </g>
          ) : null}
          {ghostT > 0 ? (
            <text
              x={crossing(GM, 1, 0).x}
              y={crossing(GM, 1, 0).y + 120}
              textAnchor="middle"
              fontFamily={`"${FONT_MONO}"`}
              fontSize={32}
              fontWeight={800}
              fill={PINK}
              opacity={ghostT}
            >
              {v.ghostLabel}
            </text>
          ) : null}
          <text
            x={a.x - 26}
            y={top - 84}
            textAnchor="middle"
            fontFamily={`"${FONT_MONO}"`}
            fontSize={24}
            fontWeight={700}
            fill={COL}
            opacity={p("three", 10)}
          >
            DRIVEN
          </text>
        </svg>
        <Chip
          x={600}
          y={1390}
          text={v.problemChip}
          color={PINK}
          t={p("ghost", 10) * (1 - p("blocks", 8, EASE.out, 24))}
          size={26}
        />
        <Chip
          x={600}
          y={1390}
          text={v.fixedChip}
          color={MINT}
          t={p("blocks", 10, EASE.out, 26)}
          size={26}
        />
        <Chip
          x={520}
          y={1470}
          text={v.diodeChip}
          color={MINT}
          t={p("diode", 10) * (1 - p("blocks", 8, EASE.out, 24))}
          size={22}
        />
      </AbsoluteFill>
    );
  },
);

/* ------------------------------------------------------------------ 7. USB → computer */
const UsbScene: SceneComponent = withEditable(
  {
    key: {
      type: "select",
      label: "Key on the keyboard",
      default: "G",
      options: LETTERS,
    },
    packet: { type: "text", label: "Packet label", default: "KEY CODE · G" },
    comment: {
      type: "text",
      label: "Editor first line",
      default: "// press a key",
    },
    typed: { type: "text", label: "Typed letter", default: "g" },
    cableLabel: { type: "text", label: "Cable chip", default: "USB" },
  },
  ({ v }) => {
    const { frame, p, at } = useEvents();
    const enter = EASE.out(Math.min(1, frame / 16));
    const cable = "M 540 820 C 540 960, 860 900, 860 1040 L 860 1100";
    const travel = progress(
      frame,
      at("code"),
      Math.max(1, at("computer") - at("code")),
      EASE.inOut,
    );
    const packetT = p("code", 8) * (1 - p("computer", 8, EASE.out, 6));
    const letter = frame >= at("letter") ? v.typed : "";
    // point along the cable (sampled analytically: cubic + line)
    const pt = (u: number) => {
      if (u < 0.82) {
        const t = u / 0.82;
        const x =
          (1 - t) ** 3 * 540 +
          3 * (1 - t) ** 2 * t * 540 +
          3 * (1 - t) * t * t * 860 +
          t ** 3 * 860;
        const y =
          (1 - t) ** 3 * 820 +
          3 * (1 - t) ** 2 * t * 960 +
          3 * (1 - t) * t * t * 900 +
          t ** 3 * 1040;
        return { x, y };
      }
      return { x: 860, y: mix(1040, 1100, (u - 0.82) / 0.18) };
    };
    const pk = pt(travel);
    return (
      <AbsoluteFill>
        <Stage tint="green" spot={{ x: 540, y: 760, r: 760 }} dust={12} />
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 330,
            width: 1080,
            height: 560,
            opacity: enter,
          }}
        >
          <Keyboard3D
            width={1080}
            height={560}
            tilt={50}
            yaw={-8 + frame * 0.08}
            distance={11.5}
            glow={{ [v.key]: 0.9 }}
            pressed={{ [v.key]: tap(frame, at("code") - 6, 6) }}
          />
        </div>
        <svg
          width={1080}
          height={1920}
          style={{ position: "absolute", inset: 0, overflow: "visible" }}
        >
          <path
            d={cable}
            fill="none"
            stroke="#2A2D35"
            strokeWidth={22}
            strokeLinecap="round"
            opacity={enter}
          />
          <path
            d={cable}
            fill="none"
            stroke="#4A4F5C"
            strokeWidth={10}
            strokeLinecap="round"
            opacity={enter}
          />
          <SignalPath
            d={cable}
            draw={frame >= at("code") ? travel : 0}
            packets={0}
            color={MINT}
            width={6}
            arrow={false}
          />
          {/* USB plug at the computer end */}
          <g transform="translate(860 1100)" opacity={enter}>
            <rect x={-26} y={0} width={52} height={60} rx={6} fill="#9AA2B2" />
            <rect x={-18} y={60} width={36} height={26} fill="#C9CED8" />
          </g>
        </svg>
        <div
          style={{
            position: "absolute",
            left: pk.x,
            top: pk.y,
            transform: `translate(-50%, -50%) scale(${mix(0.6, 1, packetT)})`,
            opacity: packetT,
            padding: "12px 22px",
            borderRadius: 14,
            background: "#0F1A14",
            border: `2px solid ${MINT}`,
            boxShadow: `0 0 30px ${MINT}66`,
            ...mono(26, MINT, 800),
            whiteSpace: "nowrap",
          }}
        >
          {v.packet}
        </div>
        <TextEditor
          x={70}
          y={1010}
          width={620}
          height={300}
          title="notes.txt"
          lines={[v.comment, letter]}
          frame={frame}
          fontSize={50}
          highlightLast={letter ? letter.length : 0}
          highlightColor={MINT}
          status={letter ? "TYPED" : undefined}
        />
        <Chip
          x={70}
          y={930}
          text={v.cableLabel}
          color={INK}
          t={p("usb", 10)}
          size={26}
        />
      </AbsoluteFill>
    );
  },
);

/* ------------------------------------------------------------------ 8. Outro: fast typing */
const Outro3D: SceneComponent = withEditable(
  {
    phrase: {
      type: "text",
      label: "Typed phrase (letters, spaces)",
      default: "NEVER NOTICE",
    },
    stepFrames: {
      type: "number",
      label: "Frames per key",
      default: 3,
      min: 1,
      max: 12,
      step: 1,
    },
    xray: {
      type: "number",
      label: "X-ray amount",
      default: 0.3,
      min: 0,
      max: 1,
      step: 0.05,
    },
  },
  ({ v }) => {
    const { frame, p, at } = useEvents();
    const PHRASE = v.phrase.toUpperCase().replace(/[^A-Z ]/g, "");
    const start = at("burst");
    const step = Math.round(v.stepFrames);
    const pressed: Record<string, number> = {};
    const glow: Record<string, number> = {};
    let traceLabel = "N";
    let traceT = 0;
    PHRASE.split("").forEach((ch, i) => {
      const label = ch === " " ? "SPACE" : ch;
      const v = tap(frame, start + i * step, 2);
      pressed[label] = Math.max(pressed[label] ?? 0, v);
      glow[label] = Math.max(glow[label] ?? 0, v);
      if (v > 0.05 && label !== "SPACE") {
        traceLabel = label;
        traceT = v;
      }
    });
    const typedN = Math.max(
      0,
      Math.min(PHRASE.length, Math.floor((frame - start) / step) + 1),
    );
    const text = frame >= start ? PHRASE.slice(0, typedN).toLowerCase() : "";
    const finale = p("notice", 14);
    const enter = EASE.out(Math.min(1, frame / 14));
    return (
      <AbsoluteFill>
        <Stage
          tint="indigo"
          grid
          horizon={1240}
          spot={{ x: 540, y: 860, r: 860 }}
          dust={20}
          gridShift={frame * 1.4}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 380,
            width: 1080,
            height: 820,
            opacity: enter,
          }}
        >
          <Keyboard3D
            width={1080}
            height={820}
            tilt={56}
            yaw={10 - frame * 0.1}
            roll={-3}
            distance={mix(12.0, 11.2, finale)}
            pressed={pressed}
            glow={glow}
            xray={v.xray}
            trace={{ label: traceLabel, t: traceT }}
          />
        </div>
        <TextEditor
          x={70}
          y={1150}
          width={560}
          height={170}
          title="notes.txt"
          lines={[text]}
          frame={frame}
          fontSize={52}
          highlightColor={MINT}
        />
        <AbsoluteFill
          style={{
            background: MINT,
            opacity: finale > 0 ? 0.1 * (1 - finale) : 0,
            mixBlendMode: "screen",
          }}
        />
      </AbsoluteFill>
    );
  },
);

export const scenes: Record<string, SceneComponent> = {
  Hook3D,
  SwitchScene,
  WiringScene,
  ScanScene,
  BounceScene,
  GhostScene,
  UsbScene,
  Outro3D,
};
