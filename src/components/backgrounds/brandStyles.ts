import type { BrandBackground, BrandLines, BrandStyleId, KeywordStyle } from "../../schemas/brand";

/**
 * Brand drawing styles. A style changes the *drawing language* of every scene, not only its palette:
 *  - treatment: an SVG filter applied to each scene's content (outline extraction, glow, chalk, duotone print),
 *    so existing scenes — including the 3D canvas — re-skin without code changes;
 *  - ornaments: style furniture drawn above scenes and under captions (title block, rulers, registration marks…);
 *  - captions: font / glow / keyword treatment;
 *  - defaults for paper, ink, accent, backdrop pattern and line weight (applied by the workspace, still editable).
 * All six are original designs for this project.
 */
export type StyleTreatment = "none" | "line" | "glow" | "chalk" | "duotone";
export type StyleOrnaments = "none" | "frame" | "blueprint" | "neon" | "chalk" | "print";

export type BrandStyleDef = {
  id: BrandStyleId;
  label: string;
  blurb: string;
  palette: { paper: string; ink: string; accent: string };
  background: BrandBackground;
  lines: BrandLines;
  keyword: KeywordStyle;
  treatment: StyleTreatment;
  ornaments: StyleOrnaments;
  captions: { font?: "sans" | "mono"; glow?: boolean };
};

export const BRAND_STYLE_DEFS: Record<BrandStyleId, BrandStyleDef> = {
  studio: {
    id: "studio",
    label: "Studio depth",
    blurb: "Dark cinematic stage, lit 3D objects, soft spotlight and dust. Scenes drawn as built.",
    palette: { paper: "#08080C", ink: "#F4F5F7", accent: "#56C98B" },
    background: "stage",
    lines: "light",
    keyword: "box",
    treatment: "none",
    ornaments: "none",
    captions: {},
  },
  hairline: {
    id: "hairline",
    label: "Hairline",
    blurb: "Every object reduced to thin ink outlines on bright paper; colour only on the accent.",
    palette: { paper: "#FAFAF7", ink: "#1A1A1E", accent: "#FF5A36" },
    background: "plain",
    lines: "light",
    keyword: "underline",
    treatment: "line",
    ornaments: "frame",
    captions: {},
  },
  blueprint: {
    id: "blueprint",
    label: "Blueprint",
    blurb: "Technical drawing: white linework on drafting blue, ruler, registration marks and a title block.",
    palette: { paper: "#123A6B", ink: "#E8F1FF", accent: "#FFD25A" },
    background: "mat",
    lines: "light",
    keyword: "box",
    treatment: "line",
    ornaments: "blueprint",
    captions: { font: "mono" },
  },
  neon: {
    id: "neon",
    label: "Neon schematic",
    blurb: "Glowing outlines on black like a lit schematic, faint scanlines, captions with a glow.",
    palette: { paper: "#05060A", ink: "#7FF3FF", accent: "#FF3DCB" },
    background: "dots",
    lines: "light",
    keyword: "color",
    treatment: "glow",
    ornaments: "neon",
    captions: { glow: true },
  },
  chalk: {
    id: "chalk",
    label: "Chalkboard",
    blurb: "Hand-drawn feel: wobbly, grainy chalk lines on a smudged slate board.",
    palette: { paper: "#1E2B27", ink: "#EEF0E6", accent: "#F6D36B" },
    background: "plain",
    lines: "medium",
    keyword: "underline",
    treatment: "chalk",
    ornaments: "chalk",
    captions: {},
  },
  print: {
    id: "print",
    label: "Riso print",
    blurb: "Two-ink duotone on warm paper: shadows go to paper, mid-tones to the accent ink, highlights to ink, with grain.",
    palette: { paper: "#F3EBDD", ink: "#1E2A4A", accent: "#E8503A" },
    background: "dots",
    lines: "light",
    keyword: "marker",
    treatment: "duotone",
    ornaments: "print",
    captions: {},
  },
};

export const BRAND_STYLE_LIST = Object.values(BRAND_STYLE_DEFS);
export const getBrandStyle = (id: string | undefined): BrandStyleDef => BRAND_STYLE_DEFS[(id ?? "studio") as BrandStyleId] ?? BRAND_STYLE_DEFS.studio;

/* ---------- applying a style / palette to brand data (shared by the workspace and the style-sheet renderer) ---------- */
const rgb = (h: string) => {
  const m = /^#([0-9a-f]{6})/i.exec(h ?? "");
  const n = m ? parseInt(m[1], 16) : 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (c: number[]) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
export const mixHex = (a: string, b: string, t: number) => {
  const x = rgb(a);
  const y = rgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
};
export const isLightHex = (h: string) => {
  const [r, g, b] = rgb(h);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type BrandRaw = Record<string, any>;

/** Accent → theme accent + caption keyword colours (so the brand reads as one system). Mutates `b`. */
export function applyAccent(b: BrandRaw, accent: string) {
  const paper = b.colors?.bg ?? "#08080C";
  b.colors = { ...(b.colors ?? {}), accent, accentDeep: mixHex(accent, "#000000", 0.35) };
  b.captions = { ...(b.captions ?? {}), colors: { ...(b.captions?.colors ?? {}) } };
  Object.assign(b.captions.colors, { selectionStroke: accent, handleFill: accent, handleRing: mixHex(accent, "#FFFFFF", 0.65), selectionFill: mixHex(paper, accent, isLightHex(paper) ? 0.18 : 0.22) });
}

/** Paper/ink → theme bg/ink/inkMuted + caption text colours derived for that paper. Mutates `b`. */
export function applyPaperInk(b: BrandRaw, paper: string, ink: string) {
  b.colors = { ...(b.colors ?? {}), bg: paper, ink, inkMuted: mixHex(ink, paper, 0.45) };
  b.captions = { ...(b.captions ?? {}), colors: { ...(b.captions?.colors ?? {}), active: ink, context: mixHex(ink, paper, 0.5), keywordText: ink } };
  if (b.colors.accent) applyAccent(b, b.colors.accent);
}

/** Apply a drawing style with its default palette, backdrop and keyword treatment. Mutates `b`. */
export function applyStyle(b: BrandRaw, id: BrandStyleId) {
  const st = BRAND_STYLE_DEFS[id];
  applyPaperInk(b, st.palette.paper, st.palette.ink);
  applyAccent(b, st.palette.accent);
  b.look = { ...(b.look ?? {}), style: id, preset: undefined, background: st.background, lines: st.lines, keyword: st.keyword };
}
