/**
 * Approximate design-px footprint of a scene overlay (SceneOverlays layout: x/y = top-left anchor, shifted by align),
 * so captions can treat on-screen overlays as obstacles. Text width is estimated at 0.56 em per character unless the
 * overlay sets an explicit w; chips add their padding.
 */
export type OverlayLike = { type: string; text?: string; x: number; y: number; w?: number; h?: number; size: number; align: "left" | "center" | "right"; bg?: string; startFrame: number; endFrame: number };

export function overlayRect(o: OverlayLike): { x: number; y: number; w: number; h: number; startFrame: number; endFrame: number } {
  const chip = o.type === "chip";
  const padX = chip ? o.size * 0.7 : o.bg ? o.size * 0.4 : 0;
  const padY = chip ? o.size * 0.4 : o.bg ? o.size * 0.25 : 0;
  const longest = Math.max(1, ...(o.text ?? "").split("\n").map((l) => l.length));
  const lines = Math.max(1, (o.text ?? "").split("\n").length);
  const w = o.w ?? (o.type === "text" || chip ? longest * o.size * 0.56 + padX * 2 : 200);
  const h = o.h ?? (o.type === "text" || chip ? lines * o.size * 1.25 + padY * 2 : 200);
  const x = o.align === "center" ? o.x - w / 2 : o.align === "right" ? o.x - w : o.x;
  return { x, y: o.y, w, h, startFrame: o.startFrame, endFrame: o.endFrame };
}
