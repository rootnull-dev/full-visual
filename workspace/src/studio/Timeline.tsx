import React, { useEffect, useMemo, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { resolveSeconds, type ResolvedProject } from "../../../src/storyboard/timeline";
import { segmentPhrases, type Phrase } from "../../../src/components/captions/segment";
import { projectCaptionPreset } from "../../../src/components/captions/presets";
import { refForTime, refLabel, type RawStoryboard, type Word } from "../model";
import { WaveCanvas } from "./Waveform";

export type Sel =
  | { kind: "scene"; scene: string }
  | { kind: "event"; scene: string; index: number }
  | { kind: "camera"; scene: string; index: number }
  | { kind: "overlay"; scene: string; index: number }
  | { kind: "presenter"; index: number }
  | { kind: "sfx"; index: number }
  | { kind: "phrase"; index: number }
  | { kind: "word"; id: number }
  | { kind: "music" };

export const sameSel = (a: Sel | null, b: Sel | null) => JSON.stringify(a) === JSON.stringify(b);

/** Phrases exactly as the caption track / QA / SRT segment them. */
export function usePhrases(draft: RawStoryboard, resolved: ResolvedProject | null, words: Word[]): Phrase[] {
  return useMemo(() => {
    if (!words.length) return [];
    const preset = projectCaptionPreset(draft.captions ?? {}, resolved?.brandProfile as Parameters<typeof projectCaptionPreset>[1]);
    return segmentPhrases(words, { ...preset.segment, breaksBefore: draft.captions?.breaksBefore ?? [] });
  }, [draft.captions, resolved?.brandProfile, words]);
}

type Props = {
  draft: RawStoryboard;
  resolved: ResolvedProject;
  words: Word[];
  peaks: Float32Array | null;
  frame: number;
  playing: boolean;
  onSeek: (frame: number) => void;
  sel: Sel | null;
  onSel: (s: Sel) => void;
  locked: (sceneId: string) => boolean;
  edit: (fn: (d: RawStoryboard) => void) => void;
  editWords: (fn: (w: Word[]) => void) => void;
  /** keyframe image for a scene: the scenes track becomes a taller filmstrip */
  sceneThumb?: (sceneId: string) => string | undefined;
  /** extra controls at the start / end of the toolbar (the editor adds undo/redo and collapse) */
  toolsLeft?: React.ReactNode;
  toolsRight?: React.ReactNode;
};

const LABEL_W = 112;
const TRACKS = [
  { id: "scenes", label: "Scenes", h: 34 },
  { id: "anim", label: "Animations", h: 46 },
  { id: "captions", label: "Captions", h: 30 },
  { id: "narration", label: "Narration", h: 76 },
  { id: "music", label: "Music", h: 24 },
  { id: "sfx", label: "SFX", h: 30 },
] as const;

type Drag = { key: string; t: number; startX: number; t0: number; moved: boolean; commit: (t: number) => void; min: number; max: number };

export const Timeline: React.FC<Props> = ({ draft, resolved, words, peaks, frame, playing, onSeek, sel, onSel, locked, edit, editWords, sceneThumb, toolsLeft, toolsRight }) => {
  const trackH = (t: (typeof TRACKS)[number]) => (t.id === "scenes" && sceneThumb ? 60 : t.h);
  const fps = resolved.fps;
  const dur = resolved.durationInFrames / fps;
  const [zoom, setZoom] = useState(48); // px per second
  const scroller = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [snap, setSnap] = useState(true);
  const bounds = useRef<{ min: number; max: number } | null>(null);
  const width = Math.ceil(dur * zoom) + 40;
  const wordMap = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const phrases = usePhrases(draft, resolved, words);
  const keywordSet = new Set<number>(draft.captions?.keywords ?? []);

  // keep the playhead in view while playing
  useEffect(() => {
    const el = scroller.current;
    if (!el || !playing) return;
    const x = (frame / fps) * zoom;
    if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - LABEL_W - 40) el.scrollLeft = Math.max(0, x - 80);
  }, [frame, playing, fps, zoom]);
  // …and bring it back into view when another scene is picked (scenes list, ↑/↓), without fighting a manual scroll
  const selScene = sel && "scene" in sel ? sel.scene : null;
  useEffect(() => {
    const el = scroller.current;
    const sc = resolved.scenes.find((x) => x.id === selScene);
    if (!el || playing || !sc) return;
    const x0 = (sc.startFrame / fps) * zoom;
    const x1 = (Math.min(sc.endFrame, sc.startFrame + fps * 2) / fps) * zoom;
    if (x0 < el.scrollLeft || x1 > el.scrollLeft + el.clientWidth - LABEL_W - 40) el.scrollLeft = Math.max(0, x0 - 80);
  }, [selScene]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const dx = e.clientX - drag.startX;
      const t = Math.min(drag.max, Math.max(drag.min, drag.t0 + dx / zoom));
      setDrag((d) => (d ? { ...d, t, moved: d.moved || Math.abs(dx) > 3 } : d));
    };
    const up = () => {
      setDrag((d) => {
        if (d?.moved) d.commit(d.t);
        return null;
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [drag?.key, zoom]); // eslint-disable-line react-hooks/exhaustive-deps

  const startDrag = (e: React.PointerEvent, key: string, t0: number, commit: (t: number) => void, min = 0, max = dur) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const wrapped = (t: number) => {
      bounds.current = { min, max };
      try {
        commit(t);
      } finally {
        bounds.current = null;
      }
    };
    setDrag({ key, t: t0, startX: e.clientX, t0, moved: false, commit: wrapped, min, max });
  };
  const tOf = (key: string, t: number) => (drag?.key === key && drag.moved ? drag.t : t);
  const secs = (ref: unknown, scene?: { start: number; end: number }) => {
    try {
      return resolveSeconds(ref as never, { words: wordMap, scene });
    } catch {
      return null;
    }
  };  /** word-pinned ref for t; when snapping would leave the allowed range, pin with an exact offset instead */
  const toRef = (t: number) => {
    if (!snap) return Math.round(t * 100) / 100;
    const d0 = bounds.current;
    const r = refForTime(t, words);
    const at = secs(r);
    if (d0 && at !== null && (at < d0.min - 1e-6 || at > d0.max + 1e-6)) return refForTime(t, words, 0);
    return r;
  };


  const onRulerClick = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    onSeek(Math.max(0, Math.min(resolved.durationInFrames - 1, Math.round(((e.clientX - r.left) / zoom) * fps))));
  };

  const ticks: number[] = [];
  const step = zoom > 80 ? 0.5 : zoom > 30 ? 1 : 2;
  for (let t = 0; t <= dur; t += step) ticks.push(t);

  // presenter keys and camera keys with their draft indices
  const pKeys = (draft.presenter?.keys ?? []).map((k: { at: unknown; pose: string }, i: number) => ({ i, t: secs(k.at), pose: k.pose }));

  return (
    <div className="timeline">
      <div className="tl-tools">
        <b>Timeline</b>
        {toolsLeft}
        <span className="muted small">
          {(frame / fps).toFixed(2)} s · frame {frame}
        </span>
        <span className="spacer" />
        <label className="check small" title="Dragged items pin to the nearest word (keeps animation in sync with the narration)">
          <input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} /> snap to words
        </label>
        <span className="small muted">zoom</span>
        <input type="range" min={14} max={260} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        {drag?.moved ? <span className="drag-tip mono small">→ {refLabel(toRef(drag.t), words)}</span> : null}
        {toolsRight}
      </div>
      <div className="tl-body">
        <div className="tl-labels" style={{ width: LABEL_W }}>
          <div className="tl-ruler-label" />
          {TRACKS.map((t) => (
            <div key={t.id} className="tl-label" style={{ height: trackH(t) }}>
              {t.label}
            </div>
          ))}
        </div>
        <div className="tl-scroll" ref={scroller}>
          <div className="tl-inner" style={{ width }}>
            <div className="tl-ruler" onClick={onRulerClick}>
              {ticks.map((t) => (
                <span key={t} className={`tick ${t % 5 === 0 ? "major" : ""}`} style={{ left: t * zoom }}>
                  {t % (zoom > 30 ? 1 : 2) === 0 && Number.isInteger(t) ? `${t}s` : ""}
                </span>
              ))}
            </div>

            {/* scenes */}
            <div className={`tl-track ${sceneThumb ? "film" : ""}`} style={{ height: trackH(TRACKS[0]) }}>
              {resolved.scenes.map((s, i) => {
                const thumb = sceneThumb?.(s.id);
                const st = tOf(`scene-${s.id}`, s.startFrame / fps);
                const nextStart = i + 1 < resolved.scenes.length ? tOf(`scene-${resolved.scenes[i + 1].id}`, resolved.scenes[i + 1].startFrame / fps) : dur;
                const lk = locked(s.id);
                return (
                  <div
                    key={s.id}
                    className={`tl-scene ${sel?.kind === "scene" && sel.scene === s.id ? "sel" : ""} ${lk ? "locked" : ""}`}
                    style={{ left: st * zoom, width: Math.max(2, (nextStart - st) * zoom - 1) }}
                    onClick={() => {
                      onSel({ kind: "scene", scene: s.id });
                      onSeek(s.startFrame);
                    }}
                    title={`${s.id} · ${(s.startFrame / fps).toFixed(2)}–${(s.endFrame / fps).toFixed(2)} s${lk ? " · approved (locked)" : ""}`}
                  >
                    {i > 0 && !lk && !locked(resolved.scenes[i - 1].id) ? (
                      <span
                        className="tl-edge"
                        onPointerDown={(e) =>
                          startDrag(
                            e,
                            `scene-${s.id}`,
                            s.startFrame / fps,
                            (t) => edit((d) => void (d.scenes[i].from = toRef(t))),
                            // keep the previous scene's beats inside it and this scene's beats inside this one
                            Math.max(resolved.scenes[i - 1].startFrame / fps + 0.45, ...Object.values(resolved.scenes[i - 1].events).map((f) => (f + 1) / fps - (s.transition.frames - 1) / fps)),
                            Math.min((i + 1 < resolved.scenes.length ? resolved.scenes[i + 1].startFrame / fps : dur) - 0.45, ...Object.values(s.events).map((f) => f / fps)),
                          )
                        }
                      />
                    ) : null}
                    {thumb ? <span className="tl-film" style={{ backgroundImage: `url("${thumb}")` }} /> : null}
                    <span className="tl-scene-n">{i + 1}</span> {lk ? <Lock size={11} /> : null}
                    <span className="tl-scene-id">{s.id}</span>
                  </div>
                );
              })}
            </div>

            {/* animations: scene events (top row), camera + presenter keys (bottom row) */}
            <div className="tl-track" style={{ height: TRACKS[1].h }}>
              {draft.scenes.map((sc, si) => {
                const rs = resolved.scenes[si];
                if (!rs) return null;
                const lk = locked(sc.id);
                const sceneSpan = { start: rs.startFrame / fps, end: rs.endFrame / fps };
                return (
                  <React.Fragment key={sc.id}>
                    {(sc.events ?? []).map((ev: { id: string; at: unknown; action?: string }, ei: number) => {
                      const f = rs.events[ev.id];
                      if (f === undefined) return null;
                      const key = `ev-${sc.id}-${ei}`;
                      const t = tOf(key, f / fps);
                      const isSel = sel?.kind === "event" && sel.scene === sc.id && sel.index === ei;
                      return (
                        <span
                          key={key}
                          className={`tl-mark ev ${isSel ? "sel" : ""} ${lk ? "locked" : ""}`}
                          style={{ left: t * zoom }}
                          title={`${sc.id} · ${ev.id} @ ${refLabel(ev.at, words)}${ev.action ? ` — ${ev.action}` : ""}`}
                          onClick={() => {
                            onSel({ kind: "event", scene: sc.id, index: ei });
                            onSeek(f);
                          }}
                          onPointerDown={lk ? undefined : (e) => startDrag(e, key, f / fps, (nt) => edit((d) => void (d.scenes[si].events[ei].at = toRef(nt))), sceneSpan.start, sceneSpan.end - 0.02)}
                        >
                          <i />
                          {zoom > 40 ? <em>{ev.id}</em> : null}
                        </span>
                      );
                    })}
                    {(sc.camera ?? []).map((ck: { at: unknown; zoom?: number }, ci: number) => {
                      const s0 = secs(ck.at, sceneSpan);
                      if (s0 === null) return null;
                      const key = `cam-${sc.id}-${ci}`;
                      const t = tOf(key, s0);
                      return (
                        <span
                          key={key}
                          className={`tl-mark cam ${sel?.kind === "camera" && sel.scene === sc.id && sel.index === ci ? "sel" : ""}`}
                          style={{ left: t * zoom }}
                          title={`camera zoom ${ck.zoom ?? 1} @ ${refLabel(ck.at, words)}`}
                          onClick={() => {
                            onSel({ kind: "camera", scene: sc.id, index: ci });
                            onSeek(Math.round(s0 * fps));
                          }}
                          onPointerDown={lk ? undefined : (e) => startDrag(e, key, s0, (nt) => edit((d) => void (d.scenes[si].camera[ci].at = toRef(nt))), sceneSpan.start, sceneSpan.end)}
                        >
                          <i />
                        </span>
                      );
                    })}
                  </React.Fragment>
                );
              })}
              {pKeys.map((k: { i: number; t: number | null; pose: string }) => {
                if (k.t === null) return null;
                const key = `pk-${k.i}`;
                const t = tOf(key, k.t);
                return (
                  <span
                    key={key}
                    className={`tl-mark pres ${sel?.kind === "presenter" && sel.index === k.i ? "sel" : ""}`}
                    style={{ left: t * zoom }}
                    title={`presenter ${k.pose} @ ${refLabel(draft.presenter.keys[k.i].at, words)}`}
                    onClick={() => {
                      onSel({ kind: "presenter", index: k.i });
                      onSeek(Math.round(k.t! * fps));
                    }}
                    onPointerDown={(e) => startDrag(e, key, k.t!, (nt) => edit((d) => void (d.presenter.keys[k.i].at = toRef(nt))))}
                  >
                    <i />
                    {zoom > 60 ? <em>{k.pose}</em> : null}
                  </span>
                );
              })}
            </div>

            {/* captions */}
            <div className="tl-track" style={{ height: TRACKS[2].h }}>
              {phrases.map((p, i) => (
                <div
                  key={i}
                  className={`tl-phrase ${sel?.kind === "phrase" && sel.index === i ? "sel" : ""}`}
                  style={{ left: p.start * zoom, width: Math.max(3, (p.end - p.start) * zoom - 1) }}
                  title={p.wordIds.map((id) => wordMap.get(id)?.text).join(" ")}
                  onClick={() => {
                    onSel({ kind: "phrase", index: i });
                    onSeek(Math.round(p.start * fps));
                  }}
                >
                  {p.wordIds.map((id) => (
                    <span key={id} className={keywordSet.has(id) ? "kw" : ""}>
                      {wordMap.get(id)?.text}{" "}
                    </span>
                  ))}
                </div>
              ))}
            </div>

            {/* narration: waveform + words */}
            <div className="tl-track narration" style={{ height: TRACKS[3].h }}>
              <WaveCanvas peaks={peaks} t0={0} t1={width / zoom} width={width} height={44} color="#3d5fae" />
              <div className="tl-words">
                {words.map((w, wi) => {
                  const key = `w-${w.id}`;
                  const shift = drag?.key === key && drag.moved ? drag.t - w.start : 0;
                  const prev = words[wi - 1];
                  const next = words[wi + 1];
                  return (
                    <span
                      key={w.id}
                      className={`tl-word ${sel?.kind === "word" && sel.id === w.id ? "sel" : ""} ${w.interpolated ? "interp" : ""}`}
                      style={{ left: (w.start + shift) * zoom, width: Math.max(2, (w.end - w.start) * zoom - 1) }}
                      title={`w${w.id} “${w.text}” ${w.start.toFixed(3)}–${w.end.toFixed(3)} (drag to re-time)`}
                      onClick={() => {
                        onSel({ kind: "word", id: w.id });
                        onSeek(Math.round(w.start * fps));
                      }}
                      onPointerDown={(e) =>
                        startDrag(
                          e,
                          key,
                          w.start,
                          (nt) =>
                            editWords((ws) => {
                              const x = ws.find((q) => q.id === w.id)!;
                              const len = x.end - x.start;
                              x.start = Math.round(nt * 1000) / 1000;
                              x.end = Math.round((nt + len) * 1000) / 1000;
                            }),
                          prev ? prev.end : 0,
                          (next ? next.start : dur) - (w.end - w.start),
                        )
                      }
                    >
                      {zoom > 36 ? w.text : ""}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* music */}
            <div className="tl-track" style={{ height: TRACKS[4].h }}>
              {draft.music ? (
                <div className={`tl-music ${sel?.kind === "music" ? "sel" : ""}`} style={{ left: 0, width: dur * zoom }} onClick={() => onSel({ kind: "music" })}>
                  ♪ {draft.music.src} · {draft.music.gainDb ?? -24} dB, ducks {draft.music.duckDb ?? -10} dB under speech
                </div>
              ) : (
                <div className="tl-empty small muted" onClick={() => onSel({ kind: "music" })}>
                  no music bed — click to add
                </div>
              )}
            </div>

            {/* sfx */}
            <div className="tl-track" style={{ height: TRACKS[5].h }}>
              {resolved.sfx.map((s, i) => {
                const key = `sfx-${i}`;
                const t = tOf(key, s.frame / fps);
                const len = s.endFrame ? (s.endFrame - s.frame) / fps : 0.25;
                return (
                  <span
                    key={key}
                    className={`tl-sfx ${sel?.kind === "sfx" && sel.index === i ? "sel" : ""}`}
                    style={{ left: t * zoom, width: Math.max(8, len * zoom) }}
                    title={`${s.sound} @ ${refLabel(draft.sfx[i]?.at, words)} · ${s.gainDb} dB`}
                    onClick={() => {
                      onSel({ kind: "sfx", index: i });
                      onSeek(s.frame);
                    }}
                    onPointerDown={(e) =>
                      startDrag(e, key, s.frame / fps, (nt) =>
                        edit((d) => {
                          const e0 = d.sfx[i];
                          // keep "until" the same length when moving a ranged sound
                          if (e0.until !== undefined && s.endFrame) e0.until = toRef(nt + (s.endFrame - s.frame) / fps);
                          e0.at = toRef(nt);
                        }),
                      )
                    }
                  >
                    {zoom > 50 ? s.sound : ""}
                  </span>
                );
              })}
            </div>

            <div className="tl-playhead" style={{ left: (frame / fps) * zoom }} />
          </div>
        </div>
      </div>
    </div>
  );
};
