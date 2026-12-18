import React, { useEffect, useMemo, useRef, useState } from "react";
import { Player, type PlayerRef } from "@remotion/player";
import { Production } from "../../../src/compositions/Production";
import type { ResolvedProject } from "../../../src/storyboard/timeline";
import type { RawStoryboard } from "../model";

type Props = {
  resolved: ResolvedProject;
  draft: RawStoryboard;
  playerRef: React.RefObject<PlayerRef | null>;
  onFrame: (f: number) => void;
  onPlaying: (p: boolean) => void;
  sceneId: string | null;
  selOverlay: number | null;
  onSelOverlay: (i: number) => void;
  locked: boolean;
  edit: (fn: (d: RawStoryboard) => void) => void;
  stale: boolean;
  /** editor layout: no header, legend or built-in player controls (the editor draws its own transport) */
  bare?: boolean;
  /** show the layout guides; when set, the parent owns the toggle */
  guides?: boolean;
};

const ProductionAny = Production as unknown as React.FC<Record<string, unknown>>;

/**
 * Live preview: the real Production composition running in @remotion/player with the storyboard resolved in the
 * browser — no MP4 render. Guides show the caption baseline, protected regions and overlay boxes (drag to position).
 */
export const Preview: React.FC<Props> = ({ resolved, draft, playerRef, onFrame, onPlaying, sceneId, selOverlay, onSelOverlay, locked, edit, stale, bare, guides: guidesProp }) => {
  const [guidesOwn, setGuides] = useState(true);
  const guides = guidesProp ?? guidesOwn;
  const wrap = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 360, h: 640 });
  const inputProps = useMemo(() => ({ project: resolved, debug: false }), [resolved]);
  const W = resolved.width;
  const H = resolved.height;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const availH = el.clientHeight - 8;
      const availW = el.clientWidth - 8;
      const h = Math.min(availH, (availW * H) / W);
      setBox({ w: Math.round((h * W) / H), h: Math.round(h) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [W, H]);

  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    const onF = (e: { detail: { frame: number } }) => onFrame(e.detail.frame);
    const onSeek = (e: { detail: { frame: number } }) => onFrame(e.detail.frame);
    const onPlay = () => onPlaying(true);
    const onPause = () => onPlaying(false);
    p.addEventListener("frameupdate", onF);
    p.addEventListener("seeked", onSeek);
    p.addEventListener("play", onPlay);
    p.addEventListener("pause", onPause);
    p.addEventListener("ended", onPause);
    return () => {
      p.removeEventListener("frameupdate", onF);
      p.removeEventListener("seeked", onSeek);
      p.removeEventListener("play", onPlay);
      p.removeEventListener("pause", onPause);
      p.removeEventListener("ended", onPause);
    };
  }, [playerRef, onFrame, onPlaying, box.w]);

  const rs = resolved.scenes.find((s) => s.id === sceneId);
  const ds = draft.scenes.find((s) => s.id === sceneId);
  const k = box.w / W;

  // drag an overlay box in design pixels
  const [drag, setDrag] = useState<{ i: number; x0: number; y0: number; ox: number; oy: number; dx: number; dy: number } | null>(null);
  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => setDrag((d) => (d ? { ...d, dx: (e.clientX - d.x0) / k, dy: (e.clientY - d.y0) / k } : d));
    const up = () =>
      setDrag((d) => {
        if (d && (Math.abs(d.dx) > 2 || Math.abs(d.dy) > 2)) {
          const si = draft.scenes.findIndex((s) => s.id === sceneId);
          edit((nd) => {
            const o = nd.scenes[si].overlays[d.i];
            o.x = Math.round(d.ox + d.dx);
            o.y = Math.round(d.oy + d.dy);
          });
        }
        return null;
      });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [drag?.i]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={`preview ${bare ? "bare" : ""}`}>
      {bare ? null : <div className="pv-tools">
        <b>Live preview</b>
        <span className="muted small">
          {W}×{H} · {resolved.fps} fps · {(resolved.durationInFrames / resolved.fps).toFixed(2)} s
        </span>
        {stale ? <span className="badge warn" title="the current storyboard has errors; showing the last valid version">last valid version</span> : null}
        <span className="spacer" />
        <label className="check small">
          <input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} /> guides
        </label>
      </div>}
      <div className="pv-stage" ref={wrap}>
        <div className="pv-frame" style={{ width: box.w, height: box.h }}>
          <Player
            ref={playerRef}
            component={ProductionAny}
            inputProps={inputProps}
            durationInFrames={resolved.durationInFrames}
            fps={resolved.fps}
            compositionWidth={W}
            compositionHeight={H}
            style={{ width: box.w, height: box.h }}
            controls={!bare}
            clickToPlay={!!bare}
            doubleClickToFullscreen
            spaceKeyToPlayOrPause={!bare}
            showVolumeControls
            allowFullscreen
            numberOfSharedAudioTags={6}
            errorFallback={({ error }: { error: Error }) => (
              <div className="pv-error">
                <b>Scene error</b>
                <pre>{error.message}</pre>
              </div>
            )}
          />
          {guides ? (
            <svg className="pv-guides" viewBox={`0 0 ${W} ${H}`} style={{ width: box.w, height: box.h }}>
              <rect x={0} y={0} width={W} height={220} className="g-safe" />
              <rect x={0} y={H - 380} width={W} height={380} className="g-safe" />
              {rs ? (
                <>
                  {rs.protect.map((p, i) => (
                    <g key={i}>
                      <rect x={p.x} y={p.y} width={p.w} height={p.h} className="g-protect" />
                      {p.label ? (
                        <text x={p.x + 8} y={p.y + 34} className="g-label">
                          {p.label}
                        </text>
                      ) : null}
                    </g>
                  ))}
                  {rs.captions.baselineY !== undefined ? <line x1={0} x2={W} y1={rs.captions.baselineY} y2={rs.captions.baselineY} className="g-base" /> : null}
                  {(ds?.overlays ?? []).map((o: { x: number; y: number; w?: number; h?: number; size?: number; text?: string; id: string }, i: number) => {
                    const dx = drag?.i === i ? drag.dx : 0;
                    const dy = drag?.i === i ? drag.dy : 0;
                    const w = o.w ?? Math.max(120, (o.text?.length ?? 6) * (o.size ?? 48) * 0.55);
                    const h = o.h ?? (o.size ?? 48) * 1.4;
                    return (
                      <rect
                        key={o.id}
                        x={o.x + dx}
                        y={o.y + dy}
                        width={w}
                        height={h}
                        className={`g-overlay ${selOverlay === i ? "sel" : ""} ${locked ? "locked" : ""}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelOverlay(i);
                          if (!locked) setDrag({ i, x0: e.clientX, y0: e.clientY, ox: o.x, oy: o.y, dx: 0, dy: 0 });
                        }}
                      />
                    );
                  })}
                </>
              ) : null}
            </svg>
          ) : null}
        </div>
      </div>
      {guides && !bare ? <div className="pv-legend small muted">grey = platform UI zones · red = protected regions · yellow = caption baseline · blue = overlays (drag to move)</div> : null}
    </div>
  );
};
