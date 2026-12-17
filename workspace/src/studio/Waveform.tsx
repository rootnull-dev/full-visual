import React, { useEffect, useRef, useState } from "react";

const PEAKS_PER_SEC = 200;
const cache = new Map<string, Promise<{ peaks: Float32Array; duration: number }>>();

/** Decode the narration once and keep max-abs peaks at 200/s (cached per URL; the URL carries the file mtime). */
export function usePeaks(url: string | null) {
  const [data, setData] = useState<{ peaks: Float32Array; duration: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    if (!cache.has(url)) {
      cache.set(
        url,
        fetch(url)
          .then((r) => {
            if (!r.ok) throw new Error(`audio ${r.status}`);
            return r.arrayBuffer();
          })
          .then(async (buf) => {
            const ctx = new OfflineAudioContext(1, 1, 44100);
            const audio = await ctx.decodeAudioData(buf);
            const ch = audio.getChannelData(0);
            const step = audio.sampleRate / PEAKS_PER_SEC;
            const n = Math.ceil(ch.length / step);
            const peaks = new Float32Array(n);
            for (let i = 0; i < n; i++) {
              let m = 0;
              const a = Math.floor(i * step);
              const b = Math.min(ch.length, Math.floor((i + 1) * step));
              for (let k = a; k < b; k++) {
                const v = Math.abs(ch[k]);
                if (v > m) m = v;
              }
              peaks[i] = m;
            }
            return { peaks, duration: audio.duration };
          }),
      );
    }
    cache
      .get(url)!
      .then((d) => alive && setData(d))
      .catch((e) => alive && setErr((e as Error).message));
    return () => {
      alive = false;
    };
  }, [url]);
  return { data, err };
}

/** Draws the waveform between t0 and t1 seconds into the given pixel size. */
export const WaveCanvas: React.FC<{ peaks: Float32Array | null; t0: number; t1: number; width: number; height: number; color?: string; played?: number }> = ({ peaks, t0, t1, width, height, color = "#5b8cff", played }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.max(1, Math.round(width * dpr));
    c.height = Math.max(1, Math.round(height * dpr));
    const g = c.getContext("2d")!;
    g.scale(dpr, dpr);
    g.clearRect(0, 0, width, height);
    if (!peaks) return;
    let max = 0.0001;
    for (let i = 0; i < peaks.length; i++) if (peaks[i] > max) max = peaks[i];
    const mid = height / 2;
    for (let x = 0; x < width; x++) {
      const a = Math.floor((t0 + ((t1 - t0) * x) / width) * PEAKS_PER_SEC);
      const b = Math.max(a + 1, Math.floor((t0 + ((t1 - t0) * (x + 1)) / width) * PEAKS_PER_SEC));
      let m = 0;
      for (let k = a; k < b && k < peaks.length; k++) if (k >= 0 && peaks[k] > m) m = peaks[k];
      const h = Math.max(1, (m / max) * (height * 0.46));
      const t = t0 + ((t1 - t0) * x) / width;
      g.fillStyle = played !== undefined && t <= played ? "#9fb8ff" : color;
      g.fillRect(x, mid - h, 1, h * 2);
    }
  }, [peaks, t0, t1, width, height, color, played]);
  return <canvas ref={ref} style={{ width, height, display: "block" }} />;
};
