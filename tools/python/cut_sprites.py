"""Cut a character sheet (poses on a dark, flat background) into transparent, aligned pose sprites.

Usage: python tools/python/cut_sprites.py <spec.json>

spec.json:
{
  "source": "assets/characters/host/sheet.webp",
  "outDir": "public/characters/host",
  "scale": 3,                      # Lanczos upscale factor
  "background": {"maxLum": 62, "blueBias": -2},
  "canvas": [380, 250],            # sprite canvas in SOURCE pixels (w, h); bottom-anchored
  "poses": [{"name": "idle", "box": [x0, y0, x1, y1], "expression": "neutral",
             "gesture": "left"|"right" (optional: image side of the gesturing hand),
             "textBaked": true (optional: pose contains text, never mirror), "cardText": "..."}, ...]
}

Background = pixels with luma < maxLum and blue >= red + blueBias that are connected to the top/left/right
edge of the crop (flood fill), so dark hair/outlines inside the figure are kept. Each figure is placed on a
common canvas with its head (centroid of the top 70 px of the mask) at the horizontal centre and its bottom
on the canvas bottom, so poses line up when cross-faded. Writes <name>.png per pose and character.json.
"""
from __future__ import annotations

import json
import sys
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter


def background_mask(rgb: np.ndarray, max_lum: float, blue_bias: float) -> np.ndarray:
    r, g, b = (rgb[..., i].astype(np.float32) for i in range(3))
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    cand = (lum < max_lum) & (b >= r + blue_bias)
    h, w = cand.shape
    bg = np.zeros_like(cand)
    q: deque[tuple[int, int]] = deque()
    for x in range(w):
        if cand[0, x]:
            q.append((0, x))
    for y in range(h):
        for x in (0, w - 1):
            if cand[y, x]:
                q.append((y, x))
    while q:
        y, x = q.popleft()
        if bg[y, x] or not cand[y, x]:
            continue
        bg[y, x] = True
        if y > 0:
            q.append((y - 1, x))
        if y < h - 1:
            q.append((y + 1, x))
        if x > 0:
            q.append((y, x - 1))
        if x < w - 1:
            q.append((y, x + 1))
    return bg


def main() -> None:
    spec_path = Path(sys.argv[1])
    spec = json.loads(spec_path.read_text())
    root = Path.cwd()
    src = Image.open(root / spec["source"]).convert("RGB")
    out_dir = root / spec["outDir"]
    out_dir.mkdir(parents=True, exist_ok=True)
    scale = int(spec.get("scale", 3))
    bgs = spec.get("background", {})
    cw, ch = spec["canvas"]
    poses_out = {}
    for pose in spec["poses"]:
        x0, y0, x1, y1 = pose["box"]
        crop = np.asarray(src.crop((x0, y0, x1, y1)))
        bg = background_mask(crop, bgs.get("maxLum", 62), bgs.get("blueBias", -2))
        alpha = np.where(bg, 0, 255).astype(np.uint8)
        fg_rows = np.where((alpha > 0).any(axis=1))[0]
        if not len(fg_rows):
            raise SystemExit(f"{pose['name']}: no foreground found")
        top = fg_rows[0]
        head = alpha[top : top + 70]
        ys, xs = np.nonzero(head)
        head_cx = float(xs.mean())
        rgba = np.dstack([crop, alpha])
        canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        img = Image.fromarray(rgba, "RGBA")
        px = int(round(cw / 2 - head_cx))
        py = ch - img.height
        canvas.alpha_composite(img, (max(0, px), max(0, py)), (max(0, -px), max(0, -py)))
        big = canvas.resize((cw * scale, ch * scale), Image.LANCZOS)
        r, g, b, a = big.split()
        rgb = Image.merge("RGB", (r, g, b)).filter(ImageFilter.UnsharpMask(radius=2, percent=60, threshold=2))
        a = a.filter(ImageFilter.GaussianBlur(0.8 * scale / 3))
        final = Image.merge("RGBA", (*rgb.split(), a))
        name = pose["name"]
        final.save(out_dir / f"{name}.png", optimize=True)
        clipped = bool((alpha[:, 0] > 0).any() or (alpha[:, -1] > 0).any() or (alpha[0] > 0).any())
        lost = (max(0, -px) > 0) or (px + img.width > cw) or (py < 0)
        print(f"{name}: head_cx={head_cx:.1f} offset={px},{py} edgeTouch={clipped} canvasClip={lost}")
        extra = {k: v for k, v in pose.items() if k not in ("name", "box", "expression")}
        poses_out[name] = {"file": f"{name}.png", "expression": pose.get("expression"), **extra}
    manifest = {
        "type": "sprite",
        "name": spec.get("name", out_dir.name),
        "width": cw * scale,
        "height": ch * scale,
        "anchor": "bottom-center",
        "poses": poses_out,
        "source": spec["source"],
        "license": spec.get("license", "user-supplied"),
    }
    (out_dir / "character.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"wrote {len(poses_out)} sprites + character.json to {out_dir}")


if __name__ == "__main__":
    main()
