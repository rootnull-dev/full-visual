"""Frame-level visual QA on a rendered video.

Usage:
  .venv/bin/python -I tools/python/frame_qa.py VIDEO SPEC_JSON OUT_JSON

SPEC_JSON: {"fps":30, "width":1080, "height":1920,
            "captionChecks":[{"t":1.23, "band":[y0,y1], "text":"phrase"}],
            "sampleTimes":[...]}

Checks
 * captionContrast: WCAG contrast of the caption's own text colours (activeLum / contextLum from the
   preset, passed in the spec) against a conservative background estimate: the 90th percentile
   luminance of the caption band after removing text-coloured pixels. Text pixels are those whose
   luminance is within 0.03 of either text colour or above the 97th percentile. The measured
   brightest-glyph luminance is also reported to confirm text was on screen.
 * flatFrames: frames whose luminance std-dev is tiny (unintended empty frames).
 * edgeClipping: content that contrasts with the band background touching the left/right frame border
   in the caption band (likely text overflow).
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import numpy as np


def frame_at(video: str, t: float, w: int, h: int) -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-ss", f"{max(0, t):.3f}", "-i", video, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h}", "-"],
        check=True,
        capture_output=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.uint8).reshape(h, w, 3).astype(np.float32) / 255.0


def rel_lum(rgb: np.ndarray) -> np.ndarray:
    c = np.where(rgb <= 0.03928, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    return 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]


def contrast(l1: float, l2: float) -> float:
    a, b = max(l1, l2), min(l1, l2)
    return (a + 0.05) / (b + 0.05)


def main() -> int:
    video, spec_path, out_path = sys.argv[1:4]
    spec = json.loads(Path(spec_path).read_text())
    W, H = spec["width"], spec["height"]
    # analyse at half resolution for speed
    w, h = W // 2, H // 2
    sy = h / H
    results = {"captionChecks": [], "flatFrames": [], "edgeClipping": []}
    for chk in spec.get("captionChecks", []):
        img = frame_at(video, chk["t"], w, h)
        y0, y1 = int(chk["band"][0] * sy), int(chk["band"][1] * sy)
        band = img[max(0, y0):min(h, y1)]
        if band.size == 0:
            results["captionChecks"].append({"t": chk["t"], "text": chk.get("text"), "error": f"caption band {chk['band']} outside the frame"})
            continue
        L = rel_lum(band)
        hi = np.percentile(L, 97)
        text_mask = L >= hi
        for key in ("activeLum", "contextLum"):
            if key in chk:
                text_mask |= np.abs(L - chk[key]) < 0.03
        glyph = float(np.percentile(L[L >= hi], 60)) if (L >= hi).any() else float(L.max())
        bg_pixels = L[~text_mask]
        bg = float(np.percentile(bg_pixels, 90)) if bg_pixels.size else float(np.median(L))
        active_lum = chk.get("activeLum", glyph)
        ratio = contrast(active_lum, bg)
        ctx_ratio = contrast(chk["contextLum"], bg) if "contextLum" in chk else None
        # content touching the left/right border = edge pixels that stand out from the band's own background
        # (works on dark and light/cream backgrounds; a bright paper background alone is not clipping)
        ref = float(np.median(L))
        edge = float(np.abs(L[:, :6] - ref).max()) > 0.4 or float(np.abs(L[:, -6:] - ref).max()) > 0.4
        results["captionChecks"].append({"t": chk["t"], "text": chk.get("text"), "contrast": round(ratio, 2), "contextContrast": round(ctx_ratio, 2) if ctx_ratio is not None else None, "glyphLum": round(glyph, 3), "bgLum": round(bg, 4), "touchesEdge": bool(edge)})
        if edge:
            results["edgeClipping"].append({"t": chk["t"], "text": chk.get("text")})
    for t in spec.get("sampleTimes", []):
        img = frame_at(video, t, w // 2, h // 2)
        L = rel_lum(img)
        std = float(L.std())
        if std < 0.004:
            results["flatFrames"].append({"t": t, "std": round(std, 5), "mean": round(float(L.mean()), 4)})
    Path(out_path).write_text(json.dumps(results, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
