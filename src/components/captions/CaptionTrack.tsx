import React, { useMemo } from "react";
import { isLightColor, withAlpha } from "../backgrounds/BrandLook";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { Word } from "../../schemas/words";
import { EASE, progress } from "../../animation/motion";
import { fontMetrics, measureWidth, type FontSpec } from "../../utilities/measure";
import { chooseLineBreak, phraseFrames, segmentPhrases, type Phrase } from "./segment";
import { getCaptionPreset, type CaptionPreset } from "./presets";
import { useFontsReady } from "../../themes/fonts";

export type Rect = { x: number; y: number; w: number; h: number; label?: string };

/** Per-frame caption context, typically derived from storyboard scenes. */
export type CaptionZone = {
  startFrame: number;
  endFrame: number;
  hidden?: boolean;
  baselineY?: number;
  tone?: "dark" | "light";
  /** design-px rects captions must avoid */
  protect?: Rect[];
  /** design-px rects that only apply while on screen (scene overlays); a phrase avoids every rect whose frames overlap it */
  timedProtect?: Array<Rect & { startFrame: number; endFrame: number }>;
};

export type CaptionTrackProps = {
  /** Aligned words. Timing must come from real alignment for narrated renders. */
  words: Word[];
  /** word ids that receive the selection box (semantic keywords) */
  keywordIds?: number[];
  /** per-keyword accent (word id → hex): semantic colour coding — the concept's colour on its keyword box */
  keywordColors?: Record<string, string>;
  /** word ids that must start a new phrase */
  breaksBefore?: number[];
  /** preset id or full preset */
  preset?: string | CaptionPreset;
  overrides?: Partial<CaptionPreset>;
  /** narration offset in frames relative to this component's timeline */
  offsetFrames?: number;
  zones?: CaptionZone[];
  /** draw debug guides (band + safe area) */
  debug?: boolean;
};

type LaidWord = {
  word: Word;
  startF: number;
  endF: number;
  line: number;
  isKeyword: boolean;
};

type PhrasePlan = {
  phrase: Phrase;
  startF: number;
  endF: number;
  words: LaidWord[];
  lineCount: number;
};

const DESIGN_W = 1080;
const DESIGN_H = 1920;

/** Build phrase plans: segmentation, line breaks and frame windows. Pure given measurements. */
function planPhrases(words: Word[], preset: CaptionPreset, fps: number, offsetFrames: number, keywordSet: Set<number>, breaksBefore: number[], scale: number, maxWidth: number): PhrasePlan[] {
  const phrases = segmentPhrases(words, { ...preset.segment, breaksBefore });
  const byId = new Map(words.map((w) => [w.id, w]));
  const bold: FontSpec = { family: preset.fontFamily, size: preset.fontSize * scale, weight: preset.activeWeight, letterSpacingEm: preset.letterSpacingEm };
  const space = measureWidth(" ", bold);
  return phrases.map((p, i) => {
    const ws = p.wordIds.map((id) => byId.get(id)!);
    const texts = ws.map((w) => w.text);
    const widths = texts.map((t) => measureWidth(t, bold));
    const brk = chooseLineBreak(texts, widths, space, maxWidth, preset.maxCharsPerLine);
    const { startF, endF } = phraseFrames(phrases, i, fps, preset.timing, words, offsetFrames);
    return {
      phrase: p,
      startF,
      endF,
      lineCount: brk === -1 ? 1 : 2,
      words: ws.map((w, k) => ({
        word: w,
        startF: Math.round(w.start * fps) + offsetFrames,
        endF: Math.round(w.end * fps) + offsetFrames,
        line: brk === -1 || k < brk ? 0 : 1,
        isKeyword: keywordSet.has(w.id),
      })),
    };
  });
}

const intersects = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/**
 * CaptionTrack — reference caption treatment as a reusable, frame-accurate component.
 *
 *  - progressive word build; active word bold white, spoken words regular gray
 *  - 2–3 frame blur/opacity entrance per word, 2 frame phrase exit
 *  - semantic keyword selection box: handles → edges grow from centre → sides + fill
 *  - line layout measured from real glyph widths; each line centred on its visible words
 *  - zone-based hiding, tone switching and collision avoidance with protected rects
 */
export const CaptionTrack: React.FC<CaptionTrackProps> = ({ words, keywordIds = [], keywordColors = {}, breaksBefore = [], preset: presetIn, overrides, offsetFrames = 0, zones = [], debug = false }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const preset = typeof presetIn === "object" ? presetIn : getCaptionPreset(presetIn, overrides);
  const scale = Math.min(width / DESIGN_W, height / DESIGN_H) * (width > height ? 1.55 : 1);
  const s = (v: number) => v * scale;
  const maxWidth = Math.min(s(preset.maxWidth) * (width > height ? 1.5 : 1), width - s(160));
  const keywordSet = useMemo(() => new Set(keywordIds), [keywordIds]);
  const fontsReady = useFontsReady();

  const kwStyle = preset.keywordStyle ?? "box";
  const plans = useMemo(
    () => (fontsReady ? planPhrases(words, preset, fps, offsetFrames, keywordSet, breaksBefore, scale, maxWidth) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fontsReady, words, preset, fps, offsetFrames, keywordSet, breaksBefore.join(","), scale, maxWidth],
  );

  const zone = zones.find((z) => frame >= z.startFrame && frame < z.endFrame);
  if (zone?.hidden) return null;
  const plan = plans.find((p) => frame >= p.startF && frame < p.endF);
  if (!plan) return null;

  const tone = zone?.tone ?? "dark";
  const colors = tone === "light" ? { ...preset.colors, ...(preset.lightColors ?? {}) } : preset.colors;
  const fontSize = s(preset.fontSize);
  const metrics = fontMetrics({ family: preset.fontFamily, size: fontSize, weight: preset.activeWeight });
  const capH = metrics.capHeight;
  const lineH = s(preset.lineHeight);

  // vertical placement (design px → canvas px), with collision avoidance
  const designBaseline = zone?.baselineY ?? preset.baselineY;
  let baseline = (designBaseline / DESIGN_H) * height;
  const bandFor = (b: number): Rect => ({
    x: (width - maxWidth) / 2,
    y: b - capH - s(preset.selection.padTop) - s(6),
    w: maxWidth,
    h: capH + (plan.lineCount - 1) * lineH + s(preset.selection.padTop + preset.selection.padBottom) + s(12),
  });
  const timed = (zone?.timedProtect ?? []).filter((r) => r.startFrame < plan.endF && r.endFrame > plan.startF);
  const protect = [...(zone?.protect ?? []), ...timed].map((r) => ({ x: r.x * (width / DESIGN_W), y: r.y * (height / DESIGN_H), w: r.w * (width / DESIGN_W), h: r.h * (height / DESIGN_H) }));
  if (protect.some((r) => intersects(bandFor(baseline), r))) {
    const band = bandFor(baseline);
    const candidates: number[] = [];
    for (const r of protect) {
      candidates.push(r.y - (band.h - (baseline - band.y)) - s(16)); // above
      candidates.push(r.y + r.h + (baseline - band.y) + s(16)); // below
    }
    const minB = s(180) + capH;
    const maxB = height - s(220);
    const ok = candidates
      .filter((b) => b >= minB && b <= maxB && !protect.some((r) => intersects(bandFor(b), r)))
      .sort((a, b) => Math.abs(a - baseline) - Math.abs(b - baseline));
    if (ok.length) baseline = ok[0];
  }

  const ant = preset.timing.anticipateFrames;
  // words enter the layout `ant` frames before they become visible (reference: the line re-centres
  // and the previous word turns grey one frame before the next word appears)
  const visible = plan.words.filter((w, i) => !preset.progressive || frame >= w.startF - (i === 0 ? 0 : ant));
  const entered = plan.words.filter((w) => frame >= w.startF);
  const activeIdx = preset.progressive
    ? visible.length > entered.length
      ? -1 // anticipation frame: nobody is active
      : entered.length - 1
    : plan.words.findIndex((w, i) => frame >= w.startF && (i === plan.words.length - 1 || frame < plan.words[i + 1].startF));
  const exiting = frame >= plan.endF - preset.timing.exitFrames;
  const exitT = exiting ? progress(frame, plan.endF - preset.timing.exitFrames, preset.timing.exitFrames, EASE.linear) : 0;

  // compute per-word weight + width, then centre each line on its visible words
  type Placed = LaidWord & { x: number; y: number; w: number; weight: number; state: "active" | "context" | "keyword" };
  const placed: Placed[] = [];
  for (let line = 0; line < plan.lineCount; line++) {
    const lw = (preset.progressive ? visible : plan.words).filter((w) => w.line === line);
    const items = lw.map((w) => {
      const idx = plan.words.indexOf(w);
      const isActive = idx === activeIdx || frame < w.startF; // reserved slots measure at entry weight
      const state: Placed["state"] = w.isKeyword ? "keyword" : isActive ? "active" : "context";
      const weight = state === "context" ? preset.contextWeight : state === "keyword" ? preset.keywordWeight : preset.activeWeight;
      const kf = state === "keyword" ? preset.keywordFont : undefined;
      const wpx = kf
        ? measureWidth(w.word.text, { family: kf.family, size: fontSize * (kf.sizeScale ?? 1), weight: kf.weight ?? weight, letterSpacingEm: kf.letterSpacingEm ?? preset.letterSpacingEm, style: kf.italic ? "italic" : undefined })
        : measureWidth(w.word.text, { family: preset.fontFamily, size: fontSize, weight, letterSpacingEm: preset.letterSpacingEm });
      return { w, weight, wpx, state };
    });
    const spaceW = measureWidth(" ", { family: preset.fontFamily, size: fontSize, weight: preset.contextWeight });
    // keyword boxes need a little more room than a normal space
    const padded = kwStyle === "box" || kwStyle === "marker";
    const gaps = items.map((it, i) => (i === 0 ? 0 : spaceW + (padded && (it.state === "keyword" || items[i - 1].state === "keyword") ? s(preset.selection.padX) * 0.9 : 0)));
    const total = items.reduce((a, it) => a + it.wpx, 0) + gaps.reduce((a, b) => a + b, 0);
    let x = (width - total) / 2;
    items.forEach((it, i) => {
      x += gaps[i];
      placed.push({ ...it.w, x, y: baseline + line * lineH, w: it.wpx, weight: it.weight, state: it.state });
      x += it.wpx;
    });
  }

  const pad = preset.selection;
  const T = preset.timing;
  // marker: text sits on the accent fill, so pick a readable ink; color/italic: the word itself is the accent
  const keywordFill =
    kwStyle === "marker" ? (isLightColor(colors.selectionStroke) ? "#0B0B0F" : "#FFFFFF") : kwStyle === "color" || kwStyle === "italic" ? colors.selectionStroke : colors.keywordText;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "visible",
        filter: preset.glow ? `drop-shadow(0 0 ${s(6)}px ${withAlpha(colors.selectionStroke, 0.75)}) drop-shadow(0 0 ${s(18)}px ${withAlpha(colors.active, 0.35)})` : undefined,
      }}
      data-fv-layer="captions"
    >
      {preset.scrimOpacity > 0 ? (
        <rect x={0} y={baseline - capH - s(60)} width={width} height={capH + (plan.lineCount - 1) * lineH + s(130)} fill={`rgba(0,0,0,${preset.scrimOpacity})`} style={{ filter: `blur(${s(30)}px)` }} />
      ) : null}
      {debug ? (
        <rect {...(({ x, y, w, h }) => ({ x, y, width: w, height: h }))(bandFor(baseline))} fill="none" stroke="#ff3b3b" strokeDasharray="8 6" />
      ) : null}
      {/* selection boxes (behind text) */}
      {placed
        .filter((p) => p.state === "keyword")
        .map((p) => {
          const b = frame - (p.startF + T.boxDelayFrames);
          if (b < 0 || frame < p.startF) return null;
          const hT = progress(b, 0, T.boxHandleFrames, EASE.backOut);
          const eT = progress(b, 1, T.boxEdgeFrames, EASE.out);
          const fT = progress(b, T.boxEdgeFrames, T.boxFillFrames, EASE.out);
          const x0 = p.x - s(pad.padX);
          const y0 = p.y - capH - s(pad.padTop);
          const w = p.w + s(pad.padX) * 2;
          const h = capH + s(pad.padTop + pad.padBottom);
          const cx = x0 + w / 2;
          const half = (w / 2) * eT;
          const sw = s(pad.stroke);
          const r = s(pad.handleRadius) * hT;
          const fade = 1 - exitT * 0.6;
          const stroke = keywordColors[String(p.word.id)] ?? colors.selectionStroke;
          const handleFill = keywordColors[String(p.word.id)] ?? colors.handleFill;
          if (kwStyle === "color" || kwStyle === "italic") return null;
          if (kwStyle === "marker") {
            const gT = progress(b, 0, T.boxEdgeFrames + T.boxFillFrames, EASE.out);
            return (
              <rect key={`box-${p.word.id}`} data-fv-keyword={p.word.word} x={x0} y={y0 + s(4)} width={w * gT} height={h - s(6)} rx={s(6)} fill={stroke} opacity={fade} />
            );
          }
          if (kwStyle === "underline") {
            const gT = progress(b, 0, T.boxEdgeFrames + T.boxFillFrames, EASE.out);
            return (
              <rect key={`box-${p.word.id}`} data-fv-keyword={p.word.word} x={p.x} y={p.y + s(12)} width={p.w * gT} height={s(8)} rx={s(4)} fill={stroke} opacity={fade} />
            );
          }
          return (
            <g key={`box-${p.word.id}`} opacity={fade} data-fv-keyword={p.word.word}>
              <rect x={x0} y={y0} width={w} height={h} fill={colors.selectionFill} opacity={fT} rx={s(pad.radius)} />
              {/* top + bottom edges grow from centre */}
              <line x1={cx - half} x2={cx + half} y1={y0} y2={y0} stroke={stroke} strokeWidth={sw} />
              <line x1={cx - half} x2={cx + half} y1={y0 + h} y2={y0 + h} stroke={stroke} strokeWidth={sw} />
              {/* sides draw from the handles */}
              <line x1={x0} x2={x0} y1={y0} y2={y0 + h * fT} stroke={stroke} strokeWidth={sw} />
              <line x1={x0 + w} x2={x0 + w} y1={y0 + h} y2={y0 + h - h * fT} stroke={stroke} strokeWidth={sw} />
              {r > 0.2 ? (
                <>
                  <circle cx={x0} cy={y0} r={r} fill={handleFill} stroke={colors.handleRing} strokeWidth={s(2.4)} />
                  <circle cx={x0 + w} cy={y0 + h} r={r} fill={handleFill} stroke={colors.handleRing} strokeWidth={s(2.4)} />
                </>
              ) : null}
            </g>
          );
        })}
      {/* words */}
      {placed.map((p) => {
        if (preset.progressive && frame < p.startF) return null; // reserved slot, not yet visible
        const e = preset.progressive ? progress(frame, p.startF, T.enterFrames, EASE.out) : 1;
        const blur = interpolate(e, [0, 1], [s(T.enterBlurPx), 0]);
        let fill = p.state === "context" ? colors.context : p.state === "keyword" ? ((kwStyle === "color" || kwStyle === "italic") && keywordColors[String(p.word.id)] ? keywordColors[String(p.word.id)] : keywordFill) : colors.active;
        let opacity = interpolate(e, [0, 1], [0.35, 1]);
        if (exiting) {
          opacity *= 1 - exitT * 0.45;
          if (p.state !== "keyword") fill = colors.context;
        }
        return (
          <text
            key={p.word.id}
            x={p.x}
            y={p.y - (1 - e) * s(T.enterRisePx)}
            fill={fill}
            opacity={opacity}
            stroke={preset.outline?.color}
            strokeWidth={preset.outline ? s(preset.outline.width) : undefined}
            strokeLinejoin={preset.outline ? "round" : undefined}
            style={{
              paintOrder: preset.outline ? "stroke" : undefined,
              fontFamily: `"${p.state === "keyword" && preset.keywordFont ? preset.keywordFont.family : preset.fontFamily}"`,
              fontSize: p.state === "keyword" && preset.keywordFont ? fontSize * (preset.keywordFont.sizeScale ?? 1) : fontSize,
              fontWeight: p.state === "keyword" && preset.keywordFont?.weight ? preset.keywordFont.weight : p.weight,
              fontStyle: p.state === "keyword" && (kwStyle === "italic" || preset.keywordFont?.italic) ? "italic" : undefined,
              letterSpacing: `${p.state === "keyword" && preset.keywordFont?.letterSpacingEm !== undefined ? preset.keywordFont.letterSpacingEm : preset.letterSpacingEm}em`,
              filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
              fontKerning: "normal",
            }}
            data-fv-word={p.word.id}
          >
            {p.word.text}
          </text>
        );
      })}
    </svg>
  );
};
