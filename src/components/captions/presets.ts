import type { KeywordStyle } from "../../schemas/brand";
import { getBrandStyle } from "../backgrounds/brandStyles";
// same family as FONT_MONO in themes/fonts (not imported: that module loads fonts and is browser-side)
const FONT_MONO = "JetBrains Mono";

/**
 * Caption presets. `reference` reproduces the measured treatment from references/caption-style.json
 * (values are in 1080x1920 design px; CaptionTrack scales them to the composition size).
 */
export type CaptionPreset = {
  id: string;
  fontFamily: string;
  fontSize: number;
  activeWeight: number;
  contextWeight: number;
  keywordWeight: number;
  letterSpacingEm: number;
  lineHeight: number;
  /** baseline of the first line in design px */
  baselineY: number;
  maxWidth: number;
  maxCharsPerLine: number;
  colors: {
    active: string;
    context: string;
    keywordText: string;
    selectionFill: string;
    selectionStroke: string;
    handleFill: string;
    handleRing: string;
  };
  /** colors used when the scene declares a light caption tone */
  lightColors?: Partial<CaptionPreset["colors"]>;
  selection: {
    padX: number;
    padTop: number;
    padBottom: number;
    stroke: number;
    handleRadius: number;
    radius: number;
  };
  timing: {
    enterFrames: number;
    enterBlurPx: number;
    enterRisePx: number;
    exitFrames: number;
    /** previous word greys out and layout reserves the incoming word this many frames early */
    anticipateFrames: number;
    /** frames after keyword start before the box begins */
    boxDelayFrames: number;
    boxHandleFrames: number;
    boxEdgeFrames: number;
    boxFillFrames: number;
    /** max seconds a phrase stays after its last word if no next phrase arrives */
    maxHoldSec: number;
  };
  segment: { maxWords: number; maxChars: number; pauseSec: number };
  /** optional soft scrim behind the caption band (0 = none, matches reference) */
  scrimOpacity: number;
  /** progressive build (reference) vs whole phrase visible from the start */
  progressive: boolean;
  /**
   * keyword treatment: "box" = selection box with handles (reference), "marker" = filled highlighter,
   * "underline" = thick accent underline, "color" = accent-coloured text, "italic" = accent italic.
   * Non-box styles use `colors.selectionStroke` as the accent.
   */
  keywordStyle?: KeywordStyle;
  /** optional separate face for keywords (e.g. an italic serif inside the selection box) */
  keywordFont?: { family: string; italic?: boolean; weight?: number; sizeScale?: number; letterSpacingEm?: number };
  /** soft glow behind caption text (brand style "neon") */
  glow?: boolean;
  /** dark outline around each word (design px), for captions over busy illustrated pictures ("build" preset) */
  outline?: { color: string; width: number };
};

export const REFERENCE_PRESET: CaptionPreset = {
  id: "reference",
  fontFamily: "Google Sans",
  fontSize: 70,
  activeWeight: 700,
  contextWeight: 400,
  keywordWeight: 700,
  letterSpacingEm: -0.012,
  lineHeight: 82,
  baselineY: 384,
  maxWidth: 860,
  maxCharsPerLine: 22,
  colors: {
    active: "#FAFDFF",
    context: "#77777D",
    keywordText: "#FAFDFF",
    selectionFill: "rgba(18, 29, 58, 0.94)",
    selectionStroke: "#3F72D4",
    handleFill: "#3D7BE0",
    handleRing: "#C9DCFF",
  },
  lightColors: {
    active: "#0C0D12",
    context: "#8C8D96",
    keywordText: "#0C0D12",
    selectionFill: "rgba(205, 222, 255, 0.85)",
    selectionStroke: "#3D6FD0",
  },
  selection: { padX: 10, padTop: 15, padBottom: 19, stroke: 3, handleRadius: 9.5, radius: 0 },
  timing: {
    enterFrames: 2.5,
    enterBlurPx: 7,
    enterRisePx: 0,
    exitFrames: 2,
    anticipateFrames: 1,
    boxDelayFrames: 1,
    boxHandleFrames: 2,
    boxEdgeFrames: 3,
    boxFillFrames: 2,
    maxHoldSec: 1.2,
  },
  segment: { maxWords: 5, maxChars: 34, pauseSec: 0.28 },
  scrimOpacity: 0,
  progressive: true,
};

/** A calmer full-phrase preset (whole phrase visible, active word highlighted). */
export const MINIMAL_PRESET: CaptionPreset = {
  ...REFERENCE_PRESET,
  id: "minimal",
  fontSize: 58,
  lineHeight: 70,
  baselineY: 1500,
  progressive: false,
  scrimOpacity: 0.35,
  colors: { ...REFERENCE_PRESET.colors, context: "#9A9AA3" },
};

/** Editorial: larger, tighter, lower-third placement for documentary pieces. */
export const EDITORIAL_PRESET: CaptionPreset = {
  ...REFERENCE_PRESET,
  id: "editorial",
  fontSize: 76,
  lineHeight: 86,
  letterSpacingEm: -0.025,
  baselineY: 1460,
  maxCharsPerLine: 16,
};

/**
 * Build: 1–2 bold white words at a time with a thin dark outline, centred at ~69 % of frame height, no grey-out.
 * Measured from the "build it from nothing" reference breakdown (white #FAF6F5, outline #1E1510 ≈ 3 % of text height,
 * text ≈ 5.6 % of frame height). Used by projects/keyboard-build-test.
 */
export const BUILD_PRESET: CaptionPreset = {
  ...REFERENCE_PRESET,
  id: "build",
  fontSize: 84,
  activeWeight: 700,
  contextWeight: 700,
  keywordWeight: 800,
  letterSpacingEm: -0.01,
  lineHeight: 92,
  baselineY: 1340,
  maxWidth: 900,
  maxCharsPerLine: 18,
  colors: { ...REFERENCE_PRESET.colors, active: "#FAF6F5", context: "#FAF6F5", keywordText: "#FAF6F5" },
  lightColors: undefined,
  timing: { ...REFERENCE_PRESET.timing, enterFrames: 2, enterBlurPx: 0, enterRisePx: 6, exitFrames: 1, maxHoldSec: 0.6 },
  segment: { maxWords: 2, maxChars: 16, pauseSec: 0.2 },
  scrimOpacity: 0,
  progressive: true,
  outline: { color: "#1E1510", width: 9 },
};

/**
 * "serif-box": the reference band and selection box, but each keyword is set in an italic serif (Instrument Serif,
 * OFL) a little larger than the sans — the GitHub-repo-explainer look studied in references/library/agent-sync-style.
 */
export const SERIF_BOX_PRESET: CaptionPreset = {
  ...REFERENCE_PRESET,
  id: "serif-box",
  // darker context grey on cream/light scenes: ≥ 3:1 against #E9E7DF paper (reference grey measured 2.8:1)
  lightColors: { ...REFERENCE_PRESET.lightColors, context: "#6F7079" },
  keywordFont: { family: "Instrument Serif", italic: true, weight: 400, sizeScale: 1.16, letterSpacingEm: -0.005 },
};

export const CAPTION_PRESETS: Record<string, CaptionPreset> = {
  reference: REFERENCE_PRESET,
  "serif-box": SERIF_BOX_PRESET,
  minimal: MINIMAL_PRESET,
  editorial: EDITORIAL_PRESET,
  build: BUILD_PRESET,
};

export function getCaptionPreset(id: string | undefined, overrides?: Partial<CaptionPreset>): CaptionPreset {
  const base = CAPTION_PRESETS[id ?? "reference"] ?? REFERENCE_PRESET;
  return overrides ? { ...base, ...overrides, colors: { ...base.colors, ...(overrides.colors ?? {}) } } : base;
}

/**
 * The caption preset a project actually uses: brand preset/colours over the storyboard preset, plus the storyboard's
 * phrase-spacing overrides. Shared by the composition, QA and SRT export so they always segment identically.
 */
export function projectCaptionPreset(
  captions: { preset?: string; segment?: Partial<CaptionPreset["segment"]> },
  brand?: { captions?: { preset?: string; colors?: Partial<CaptionPreset["colors"]>; lightColors?: Partial<CaptionPreset["colors"]> }; look?: { keyword?: KeywordStyle; style?: string } } | null,
): CaptionPreset {
  const base = CAPTION_PRESETS[brand?.captions?.preset ?? captions.preset ?? "reference"] ?? REFERENCE_PRESET;
  const colors = brand?.captions?.colors && Object.keys(brand.captions.colors).length ? { ...base.colors, ...brand.captions.colors } : base.colors;
  // explicit brand colours win in both tones (the brand editor derives them for its own paper colour)
  const lightBase = brand?.captions?.colors && Object.keys(brand.captions.colors).length ? { ...(base.lightColors ?? {}), ...brand.captions.colors } : base.lightColors;
  // a brand's own light-scene colours (captions.lightColors) win on light scenes
  const lightColors = brand?.captions?.lightColors && Object.keys(brand.captions.lightColors).length ? { ...(lightBase ?? {}), ...brand.captions.lightColors } : lightBase;
  const style = brand?.look?.style ? getBrandStyle(brand.look.style) : null;
  const keywordStyle = brand?.look?.keyword ?? style?.keyword ?? base.keywordStyle ?? "box";
  const fontFamily = style?.captions.font === "mono" ? FONT_MONO : base.fontFamily;
  // mono glyphs are wider: keep the same line capacity by trimming the size a little
  const fontSize = style?.captions.font === "mono" ? Math.round(base.fontSize * 0.86) : base.fontSize;
  return { ...base, fontFamily, fontSize, glow: style?.captions.glow ?? base.glow, colors, lightColors, keywordStyle, segment: { ...base.segment, ...(captions.segment ?? {}) } };
}
