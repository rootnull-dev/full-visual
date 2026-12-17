/**
 * Canvas-based text measurement (same font engine as the DOM/SVG renderer in Chrome).
 * Must only be called after fonts are loaded (see themes/fonts.ts); results are cached.
 */
let ctx: CanvasRenderingContext2D | null = null;
const cache = new Map<string, number>();
const metricsCache = new Map<string, { capHeight: number; ascent: number; descent: number }>();

function getCtx(): CanvasRenderingContext2D {
  if (!ctx) {
    const c = document.createElement("canvas");
    ctx = c.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable for text measurement");
  }
  return ctx;
}

export type FontSpec = { family: string; size: number; weight: number; letterSpacingEm?: number; style?: "italic" };

const fontString = (f: FontSpec) => `${f.style === "italic" ? "italic " : ""}${f.weight} ${f.size}px "${f.family}"`;

export function measureWidth(text: string, f: FontSpec): number {
  const key = `${fontString(f)}|${f.letterSpacingEm ?? 0}|${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const c = getCtx();
  c.font = fontString(f);
  // canvas letterSpacing is supported in Chromium; also add it manually as a fallback check
  const ls = (f.letterSpacingEm ?? 0) * f.size;
  (c as unknown as { letterSpacing: string }).letterSpacing = "0px";
  const w = c.measureText(text).width + ls * text.length;
  cache.set(key, w);
  return w;
}

export function fontMetrics(f: FontSpec) {
  const key = fontString(f);
  const hit = metricsCache.get(key);
  if (hit) return hit;
  const c = getCtx();
  c.font = fontString(f);
  const h = c.measureText("H");
  const m = c.measureText("Hgy");
  const res = {
    capHeight: h.actualBoundingBoxAscent,
    ascent: m.fontBoundingBoxAscent ?? f.size * 0.92,
    descent: m.fontBoundingBoxDescent ?? f.size * 0.24,
  };
  metricsCache.set(key, res);
  return res;
}

/** Fit text into a width by reducing the font size (returns the size). */
export function fitFontSize(text: string, f: FontSpec, maxWidth: number, minSize = 12): number {
  let size = f.size;
  while (size > minSize && measureWidth(text, { ...f, size }) > maxWidth) size -= 1;
  return size;
}
