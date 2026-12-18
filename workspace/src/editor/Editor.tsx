/**
 * The editor: one full-window workspace for the Build step.
 *
 *   top      step navigation (Projects · Idea · Script · Voice · Edit · Final · Live board)
 *   left     Project panel: format, checks and approvals, assets, keyframes, export
 *   centre   live preview with its own transport, beside Overview / Inspector / Transcript / Requests
 *            the word-snapped timeline below (resizable, with a scene filmstrip)
 *   right    Scenes: one card per scene with its rendered keyframe
 *   bottom   dock: project switcher, tool shortcuts, "ask the agent" box, job status, theme
 *
 * It edits the same storyboard.json / words.json as the classic studio and reuses its Preview, Timeline and
 * Inspector, so nothing about the data or the saved files changes. Undo/redo covers storyboard edits.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PlayerRef } from "@remotion/player";
import {
  ArrowUp, AudioLines, Box, Captions, Check, ChevronLeft, ChevronRight, Clapperboard, FileText, Flag, Grid3x3, GripHorizontal, History, Home, Info, Layers, LayoutGrid, Lightbulb, Loader, Lock, LockOpen,
  Maximize, MessageSquare, Mic, Moon, MoreHorizontal, Music, PanelBottom, PanelLeft, PanelRight, Pause, Play, Plus, Radio, Redo2, RefreshCw, ScrollText, SkipBack, SkipForward, SlidersHorizontal,
  Sparkles, Sun, TriangleAlert, Type, Undo2, Volume2, VolumeX, Wand2, X,
} from "lucide-react";
import type { ResolvedProject } from "../../../src/storyboard/timeline";
import { api, ago, useFetch, type Status } from "../api";
import type { Ctx } from "../ProjectView";
import { clone, sceneWords, type ProjectSummary, type RawStoryboard } from "../model";
import { ApprovalBadge, navigate, Progress } from "../ui";
import type { FlowId } from "../flow/FlowViews";
import { Preview } from "../studio/Preview";
import { Inspector } from "../studio/Inspector";
import { Timeline, usePhrases, type Sel } from "../studio/Timeline";
import { usePeaks } from "../studio/Waveform";
import { RequestBox } from "../studio/Requests";
import { ProjectSettings } from "../studio/Studio";

export type EditorShell = {
  groups: Array<{ id: FlowId; label: string; done: boolean; current: boolean }>;
  setTab: (t: FlowId) => void;
  status: Status | null;
  save: { state: "idle" | "saving" | "saved" | "error"; msg?: string };
  onClassic: () => void;
};

type Panel = "overview" | "inspector" | "transcript" | "requests";
const TAB_FOR: Record<Sel["kind"], string> = { scene: "scene", event: "motion", camera: "motion", presenter: "motion", overlay: "overlays", sfx: "audio", music: "audio", phrase: "captions", word: "captions" };
const STEP_ICON: Record<string, React.ReactNode> = { idea: <Lightbulb size={18} />, script: <FileText size={18} />, voice: <Mic size={18} />, build: <Clapperboard size={18} />, final: <Flag size={18} /> };

const clock = (sec: number) => {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${(s - m * 60).toFixed(1).padStart(4, "0")}`;
};
const stored = <T extends string | number | boolean>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    if (v === null) return fallback;
    return (typeof fallback === "number" ? Number(v) : typeof fallback === "boolean" ? v === "1" : v) as T;
  } catch {
    return fallback;
  }
};
const store = (key: string, v: string | number | boolean) => {
  try {
    localStorage.setItem(key, typeof v === "boolean" ? (v ? "1" : "0") : String(v));
  } catch {
    /* private mode: the choice just does not persist */
  }
};
const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export const Editor: React.FC<{ ctx: Ctx; resolved: ResolvedProject | null; issues: string[]; shell: EditorShell }> = ({ ctx: base, resolved, issues, shell }) => {
  const lastGood = useRef<ResolvedProject | null>(null);
  if (resolved) lastGood.current = resolved;
  const r = resolved ?? lastGood.current;
  const playerRef = useRef<PlayerRef>(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [guides, setGuides] = useState(() => stored<boolean>("fv-ed-guides", false));
  const [sceneId, setSceneId] = useState<string | null>(r?.scenes[0]?.id ?? null);
  const [sel, setSel] = useState<Sel | null>(null);
  const [itab, setItab] = useState("direction");
  const [panel, setPanel] = useState<Panel>("overview");
  const [theme, setTheme] = useState<"light" | "dark">(() => (stored<string>("fv-ed-theme", "light") === "dark" ? "dark" : "light"));
  const [left, setLeft] = useState(() => stored<boolean>("fv-ed-left", true));
  const [right, setRight] = useState(() => stored<boolean>("fv-ed-right", true));
  // narrow windows: the side panels become drawers over the preview, one at a time, closed by default
  const NARROW = "(max-width: 1099px)";
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW).matches);
  useEffect(() => {
    const m = window.matchMedia(NARROW);
    const f = () => setNarrow(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const showLeft = narrow ? drawer === "left" : left;
  const showRight = narrow ? drawer === "right" : right;
  const toggleSide = (side: "left" | "right") => (narrow ? setDrawer((d) => (d === side ? null : side)) : side === "left" ? setLeft((v) => !v) : setRight((v) => !v));
  const closeSide = (side: "left" | "right") => (narrow ? setDrawer(null) : side === "left" ? setLeft(false) : setRight(false));
  const [tlOpen, setTlOpen] = useState(() => stored<boolean>("fv-ed-tl", true));
  const [tlH, setTlH] = useState(() => stored<number>("fv-ed-tlh", 250));
  const [settings, setSettings] = useState(false);
  const [quality, setQuality] = useState<"final" | "draft">("final");
  const [, bump] = useState(0);
  const { data: wave } = usePeaks(base.detail.audioUrl);
  const projects = useFetch<ProjectSummary[]>("/api/projects");

  useEffect(() => store("fv-ed-theme", theme), [theme]);
  useEffect(() => store("fv-ed-left", left), [left]);
  useEffect(() => store("fv-ed-right", right), [right]);
  useEffect(() => store("fv-ed-tl", tlOpen), [tlOpen]);
  useEffect(() => store("fv-ed-tlh", tlH), [tlH]);
  useEffect(() => store("fv-ed-guides", guides), [guides]);

  // ---------------------------------------------------------------- undo / redo (storyboard edits)
  const hist = useRef<{ undo: RawStoryboard[]; redo: RawStoryboard[]; last: number }>({ undo: [], redo: [], last: 0 });
  const draftRef = useRef(base.draft);
  draftRef.current = base.draft;
  const edit = useCallback(
    (fn: (d: RawStoryboard) => void) => {
      const h = hist.current;
      const now = Date.now();
      // typing and slider drags arrive as bursts: one undo step per burst
      if (now - h.last > 700) {
        h.undo.push(draftRef.current);
        if (h.undo.length > 80) h.undo.shift();
      }
      h.last = now;
      h.redo = [];
      base.edit(fn);
      bump((n) => n + 1);
    },
    [base.edit], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const restore = (snap: RawStoryboard) =>
    base.edit((d) => {
      for (const k of Object.keys(d)) delete d[k];
      Object.assign(d, clone(snap));
    });
  const undo = useCallback(() => {
    const h = hist.current;
    const snap = h.undo.pop();
    if (!snap) return;
    h.redo.push(draftRef.current);
    h.last = 0;
    restore(snap);
    bump((n) => n + 1);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const redo = useCallback(() => {
    const h = hist.current;
    const snap = h.redo.pop();
    if (!snap) return;
    h.undo.push(draftRef.current);
    h.last = 0;
    restore(snap);
    bump((n) => n + 1);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const ctx: Ctx = useMemo(() => ({ ...base, edit }), [base, edit]);

  // ---------------------------------------------------------------- transport
  const total = r?.durationInFrames ?? 1;
  const fps = r?.fps ?? 30;
  const seek = useCallback(
    (f: number) => {
      const c = Math.max(0, Math.min(total - 1, Math.round(f)));
      playerRef.current?.seekTo(c);
      setFrame(c);
    },
    [total],
  );
  const onFrame = useCallback((f: number) => setFrame(f), []);
  const toggle = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    if (p.isPlaying()) p.pause();
    else p.play();
  }, []);
  const curIndex = r ? Math.max(0, r.scenes.findIndex((s) => frame >= s.startFrame && frame < s.endFrame)) : 0;
  const jumpScene = useCallback(
    (dir: 1 | -1) => {
      if (!r) return;
      // "previous" first rewinds to the start of the current scene, like a music player
      const cur = r.scenes[curIndex];
      const target = dir === -1 && frame - cur.startFrame > fps * 0.5 ? cur : r.scenes[Math.max(0, Math.min(r.scenes.length - 1, curIndex + dir))];
      setSceneId(target.id);
      setSel({ kind: "scene", scene: target.id });
      seek(target.startFrame);
    },
    [r, curIndex, frame, fps, seek],
  );

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (typing(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod || e.altKey) return;
      else if (e.key === " ") {
        e.preventDefault();
        toggle();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        seek((playerRef.current?.getCurrentFrame() ?? frame) + (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? fps : 1));
      } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        jumpScene(e.key === "ArrowUp" ? -1 : 1);
      } else if (e.key.toLowerCase() === "g") setGuides((v) => !v);
      else if (e.key.toLowerCase() === "m") toggleMute();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }); // rebinding every render keeps the handlers' closures current

  const toggleMute = () => {
    const p = playerRef.current;
    if (!p) return;
    if (p.isMuted()) p.unmute();
    else p.mute();
    setMuted(p.isMuted());
  };

  // while playing, the selection follows the scene under the playhead
  useEffect(() => {
    if (!playing || !r) return;
    const s = r.scenes[curIndex];
    if (s && s.id !== sceneId) setSceneId(s.id);
  }, [curIndex, playing, r, sceneId]);
  useEffect(() => {
    if (r && sceneId && !r.scenes.some((s) => s.id === sceneId)) setSceneId(r.scenes[0]?.id ?? null);
  }, [r, sceneId]);

  // ---------------------------------------------------------------- preview size: as tall as the card allows
  const bodyRef = useRef<HTMLDivElement>(null);
  const [stageW, setStageW] = useState(240);
  const [allIssues, setAllIssues] = useState(false);
  // keep the picked scene's card in view when the selection comes from the timeline or the keyboard
  useEffect(() => {
    document.querySelector(".ed-scenes .ed-scene.sel, .ed-scene.sel")?.scrollIntoView({ block: "nearest" });
  }, [sceneId]);
  const W = r?.width ?? 1080;
  const H = r?.height ?? 1920;
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const fit = () => setStageW(Math.round(Math.max(150, Math.min(((el.clientHeight - 74) * W) / H, el.clientWidth * 0.52))));
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [W, H, !!r]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- timeline height (drag the grip)
  const grip = (e: React.PointerEvent) => {
    e.preventDefault();
    const y0 = e.clientY;
    const h0 = tlH;
    const move = (ev: PointerEvent) => setTlH(Math.max(140, Math.min(window.innerHeight - 320, h0 + (y0 - ev.clientY))));
    const up = () => window.removeEventListener("pointermove", move);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up, { once: true });
  };

  // ---------------------------------------------------------------- ask the agent (queues a request; never calls a model)
  const [ask, setAsk] = useState("");
  const [askScene, setAskScene] = useState(true);
  const [asking, setAsking] = useState(false);
  const askRef = useRef<HTMLInputElement>(null);
  const sendAsk = async () => {
    const text = ask.trim();
    if (!text || asking) return;
    setAsking(true);
    try {
      await api("POST", `/api/projects/${ctx.id}/requests`, { text, scene: askScene && sceneId ? sceneId : undefined });
      setAsk("");
      setPanel("requests");
      ctx.notify("Queued. Tell your agent: check the workspace requests");
      ctx.reload();
    } catch (e) {
      ctx.notify((e as Error).message, "err");
    } finally {
      setAsking(false);
    }
  };
  const prefillAsk = (text: string) => {
    setAsk(text);
    setTimeout(() => {
      const el = askRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(text.length, text.length);
    }, 0);
  };

  const { detail, draft, words } = ctx;
  const phrases = usePhrases(draft, r, words);
  const thumbOf = useCallback(
    (id: string) => {
      const kf = detail.keyframes[id];
      const file = kf?.files[1] ?? kf?.files[0];
      return file ? `/files/${ctx.id}/review/keyframes/${file}?v=${Date.parse(kf.at)}` : undefined;
    },
    [detail.keyframes, ctx.id],
  );

  if (!r) {
    return (
      <div className="ed" data-theme={theme}>
        <TopNav id={ctx.id} shell={shell} />
        <div className="ed-blank">
          <div className="ed-card ed-blank-card">
            <h2>The storyboard can't be previewed yet</h2>
            <ul>{issues.map((i) => <li key={i}>{i}</li>)}</ul>
            <p>The editor needs narration with aligned words and a valid storyboard. Finish the Voice step, or ask your agent to draft the storyboard.</p>
            <button className="ed-btn" onClick={() => shell.setTab("voice")}>Go to Voice</button>
          </div>
        </div>
      </div>
    );
  }

  const locked = (id: string) => !!detail.sceneApprovals[id];
  const onSel = (s: Sel) => {
    setSel(s);
    if ("scene" in s) setSceneId(s.scene);
    else if (s.kind === "sfx" || s.kind === "word") {
      const f = s.kind === "sfx" ? r.sfx[s.index]?.frame : Math.round((words.find((w) => w.id === s.id)?.start ?? 0) * r.fps);
      const sc = f !== undefined ? r.scenes.find((x) => f >= x.startFrame && f < x.endFrame) : undefined;
      if (sc) setSceneId(sc.id);
    }
    setItab(TAB_FOR[s.kind]);
    setPanel("inspector");
  };
  const pick = (id: string, f?: number) => {
    setSceneId(id);
    setSel({ kind: "scene", scene: id });
    seek(f ?? r.scenes.find((x) => x.id === id)?.startFrame ?? 0);
  };
  const openTool = (tab: string) => {
    setItab(tab);
    setPanel("inspector");
  };

  const myJobs = ctx.jobs.filter((j) => j.project === ctx.id);
  const running = myJobs.find((j) => j.status === "running");
  const queued = myJobs.filter((j) => j.status === "queued").length;
  const kfBusy = myJobs.some((j) => j.kind === "keyframes" && (j.status === "running" || j.status === "queued"));
  const renderBusy = myJobs.some((j) => j.kind === "render" && (j.status === "running" || j.status === "queued"));
  const stale = new Set(detail.keyframesStale ?? []);
  const missing = r.scenes.filter((s) => !detail.keyframes[s.id]).length;
  const ap = detail.approvals;
  const finalReady = ap.voice.state === "approved" && ap.storyboard.state === "approved" && ap.preview.state === "approved";
  const errors = issues.length ? issues : detail.validation.errors;
  const warnings = detail.validation.warnings;
  const openReq = detail.requests.filter((q) => q.status === "open").length;
  const lastRender = detail.renders.find((x) => x.file === `${ctx.id}-final.mp4`) ?? detail.renders[0];
  const dur = r.durationInFrames / r.fps;
  const overlays = draft.scenes.reduce((n, s) => n + (s.overlays?.length ?? 0), 0);
  const cur = r.scenes.find((s) => s.id === sceneId);
  const h = hist.current;

  return (
    <div className={`ed ${showLeft ? "" : "no-left"} ${showRight ? "" : "no-right"} ${narrow ? "narrow" : ""}`} data-theme={theme}>
      <TopNav id={ctx.id} shell={shell} />

      <div className="ed-main">
        {/* ------------------------------------------------ left: project */}
        {showLeft ? (
          <aside className="ed-card ed-side">
            <div className="ed-side-head">
              <b>Project</b>
              <button className="ed-icon" onClick={() => closeSide("left")} title="Hide the project panel" aria-label="Hide the project panel"><X size={16} /></button>
            </div>
            <div className="ed-side-body">
              <div className="ed-proj">
                <div className="ed-proj-t" title={draft.title}>{draft.title}</div>
                <div className="ed-sub">{H}p · {r.fps} fps · {W === 1080 && H === 1920 ? "9:16" : `${W}×${H}`} · {clock(dur)}</div>
                <button className={`ed-icon ed-proj-more ${settings ? "on" : ""}`} onClick={() => setSettings((v) => !v)} title="Title, style, brand and presenter" aria-label="Project settings"><MoreHorizontal size={16} /></button>
              </div>
              {settings ? <div className="ed-settings"><ProjectSettings ctx={ctx} /></div> : null}

              <div className="ed-sec">
                <div className="ed-sec-h">Checks</div>
                <div className={`ed-check ${errors.length ? "bad" : warnings.length ? "warn" : "ok"}`} title={[...errors, ...warnings].join("\n")}>
                  {errors.length ? <TriangleAlert size={15} /> : warnings.length ? <TriangleAlert size={15} /> : <Check size={15} />}
                  <span>{errors.length ? `${errors.length} error${errors.length > 1 ? "s" : ""} in the storyboard` : warnings.length ? `${warnings.length} warning${warnings.length > 1 ? "s" : ""}` : "Storyboard is valid"}</span>
                </div>
                {errors.length ? (
                  <>
                    <ul className="ed-issues">{(allIssues ? errors : errors.slice(0, 2)).map((x) => <li key={x}>{x}</li>)}</ul>
                    {errors.length > 2 ? <button className="ed-link ed-more" onClick={() => setAllIssues((v) => !v)}>{allIssues ? "Show fewer" : `Show all ${errors.length}`}</button> : null}
                  </>
                ) : null}
                {(["storyboard", "preview"] as const).map((k) => (
                  <div key={k} className="ed-row">
                    <span className="ed-row-k">{k === "storyboard" ? "Storyboard" : "Animation"}</span>
                    <ApprovalBadge state={ap[k]} />
                    <button className="ed-link" onClick={() => ctx.approve(k, ap[k].state !== "approved")}>{ap[k].state === "approved" ? "Undo" : "Approve"}</button>
                  </div>
                ))}
              </div>

              <div className="ed-sec">
                <div className="ed-sec-h">Assets</div>
                <button className="ed-asset" onClick={() => { setSel({ kind: "music" }); openTool("audio"); }}><span className="ed-asset-i"><Music size={15} /></span>Music<em>{draft.music ? "1 bed" : "none"}</em></button>
                <button className="ed-asset" onClick={() => openTool("audio")}><span className="ed-asset-i"><AudioLines size={15} /></span>Sound effects<em>{r.sfx.length} cue{r.sfx.length === 1 ? "" : "s"}</em></button>
                <button className="ed-asset" onClick={() => openTool("captions")}><span className="ed-asset-i"><Captions size={15} /></span>Captions<em>{phrases.length} phrase{phrases.length === 1 ? "" : "s"}</em></button>
                <button className="ed-asset" onClick={() => openTool("overlays")}><span className="ed-asset-i"><Layers size={15} /></span>Overlays<em>{overlays} item{overlays === 1 ? "" : "s"}</em></button>
              </div>

              <div className="ed-sec">
                <div className="ed-sec-h">Keyframes</div>
                <div className="ed-sub">{missing ? `${missing} scene${missing > 1 ? "s" : ""} not rendered yet` : stale.size ? `${stale.size} scene${stale.size > 1 ? "s" : ""} changed since the last render` : "All scenes are up to date"}</div>
                <button className="ed-btn ghost wide" disabled={kfBusy} onClick={() => ctx.runJob("keyframes")}>{kfBusy ? <Loader size={14} className="spin" /> : <RefreshCw size={14} />} Render changed keyframes</button>
              </div>

              <div className="ed-sec ed-export">
                <div className="ed-sec-h">Export</div>
                <label className="ed-field">
                  <span>Quality</span>
                  <select value={quality} onChange={(e) => setQuality(e.target.value as "final" | "draft")}>
                    <option value="final">Final · 1080×1920, mastered, QA</option>
                    <option value="draft">Draft · 540×960, fast</option>
                  </select>
                </label>
                <button className="ed-btn primary wide" disabled={renderBusy || (quality === "final" && !finalReady)} onClick={() => ctx.runJob("render", { quality })} title={quality === "final" && !finalReady ? "Approve the voice, the storyboard and the animation first" : ""}>
                  {renderBusy ? <Loader size={14} className="spin" /> : null} Render video
                </button>
                {quality === "final" && !finalReady ? <div className="ed-sub">Final needs the voice, storyboard and animation approved. A draft has no gate.</div> : null}
                {lastRender ? <a className="ed-sub ed-last" href={lastRender.url} target="_blank" rel="noreferrer">{lastRender.file} · {(lastRender.size / 1e6).toFixed(1)} MB · {ago(lastRender.mtime)}</a> : null}
              </div>
            </div>
          </aside>
        ) : null}

        {/* ------------------------------------------------ centre */}
        <div className="ed-center">
          <section className="ed-card ed-stage">
            <header className="ed-stage-head">
              <Clapperboard size={17} />
              <h1 title={draft.title}>{draft.title}</h1>
              <span className={`ed-save ${shell.save.state}`} title={shell.save.msg}>{shell.save.state === "saving" ? "Saving…" : shell.save.state === "error" ? "Not saved" : shell.save.state === "saved" ? "Saved" : "On disk"}</span>
              <span className="ed-grow" />
              <button className="ed-icon" onClick={undo} disabled={!h.undo.length} title="Undo (⌘Z)" aria-label="Undo"><Undo2 size={16} /></button>
              <button className="ed-icon" onClick={redo} disabled={!h.redo.length} title="Redo (⇧⌘Z)" aria-label="Redo"><Redo2 size={16} /></button>
              <button className="ed-btn ghost" onClick={() => shell.setTab("final")}>Final <ChevronRight size={14} /></button>
            </header>
            {shell.save.state === "error" ? <div className="ed-banner">The last edit was not saved: {shell.save.msg}</div> : issues.length ? <div className="ed-banner">The last edit makes the timeline invalid, so the preview shows the last valid version. {issues[0]}</div> : null}
            <div className="ed-stage-body" ref={bodyRef}>
              <div className="ed-player" style={{ width: Math.max(stageW, 204) }}>
                <div className="ed-screen" style={{ width: stageW }}>
                  <Preview
                    bare
                    guides={guides}
                    resolved={r}
                    draft={draft}
                    playerRef={playerRef}
                    onFrame={onFrame}
                    onPlaying={setPlaying}
                    sceneId={sceneId}
                    selOverlay={sel?.kind === "overlay" ? sel.index : null}
                    onSelOverlay={(i) => sceneId && onSel({ kind: "overlay", scene: sceneId, index: i })}
                    locked={sceneId ? locked(sceneId) : false}
                    edit={edit}
                    stale={!resolved}
                  />
                </div>
                <div className="ed-transport">
                  <button className="ed-icon" onClick={() => jumpScene(-1)} title="Previous scene (↑)" aria-label="Previous scene"><SkipBack size={15} /></button>
                  <button className="ed-icon" onClick={() => seek(frame - 1)} title="Back one frame (←)" aria-label="Back one frame"><ChevronLeft size={16} /></button>
                  <button className="ed-play" onClick={toggle} title="Play or pause (Space)" aria-label={playing ? "Pause" : "Play"}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
                  <button className="ed-icon" onClick={() => seek(frame + 1)} title="Forward one frame (→)" aria-label="Forward one frame"><ChevronRight size={16} /></button>
                  <button className="ed-icon" onClick={() => jumpScene(1)} title="Next scene (↓)" aria-label="Next scene"><SkipForward size={15} /></button>
                </div>
                <div className="ed-transport sub">
                  <span className="ed-time"><b>{clock(frame / r.fps)}</b> / {clock(dur)}</span>
                  <span className="ed-grow" />
                  <button className={`ed-icon ${guides ? "on" : ""}`} onClick={() => setGuides((v) => !v)} title="Safe zones, caption baseline and overlay boxes (G)" aria-label="Toggle guides"><Grid3x3 size={15} /></button>
                  <button className="ed-icon" onClick={toggleMute} title="Mute (M)" aria-label={muted ? "Unmute" : "Mute"}>{muted ? <VolumeX size={15} /> : <Volume2 size={15} />}</button>
                  <button className="ed-icon" onClick={() => playerRef.current?.requestFullscreen()} title="Full screen" aria-label="Full screen"><Maximize size={15} /></button>
                </div>
              </div>

              <div className="ed-info">
                <div className="ed-tabs" role="tablist">
                  {(
                    [
                      ["overview", "Overview", <Info size={14} key="i" />],
                      ["inspector", "Inspector", <SlidersHorizontal size={14} key="i" />],
                      ["transcript", "Transcript", <ScrollText size={14} key="i" />],
                      ["requests", `Requests${openReq ? ` ${openReq}` : ""}`, <MessageSquare size={14} key="i" />],
                    ] as Array<[Panel, string, React.ReactNode]>
                  ).map(([id, label, icon]) => (
                    <button key={id} role="tab" aria-selected={panel === id} className={panel === id ? "on" : ""} onClick={() => setPanel(id)}>{icon}{label}</button>
                  ))}
                </div>
                <div className="ed-info-body">
                  {panel === "overview" ? (
                    <Overview ctx={ctx} r={r} cur={cur} curIndex={cur ? r.scenes.indexOf(cur) : 0} phrases={phrases.length} onEdit={() => openTool("direction")} />
                  ) : panel === "inspector" ? (
                    sceneId ? <Inspector ctx={ctx} resolved={r} sceneId={sceneId} tab={itab} setTab={setItab} frame={frame} sel={sel} onSel={onSel} seek={seek} /> : <div className="ed-empty">Pick a scene.</div>
                  ) : panel === "transcript" ? (
                    <Transcript r={r} frame={frame} keywords={draft.captions?.keywords ?? []} seek={seek} onWord={(id) => onSel({ kind: "word", id })} />
                  ) : (
                    <RequestBox ctx={ctx} placeholder="Describe the change. It is queued for your agent." />
                  )}
                </div>
              </div>
            </div>
          </section>

          {tlOpen ? (
            <section className="ed-card ed-tl" style={{ height: tlH }}>
              <div className="ed-grip" onPointerDown={grip} title="Drag to resize the timeline"><GripHorizontal size={16} /></div>
              <Timeline
                draft={draft}
                resolved={r}
                words={words}
                peaks={wave?.peaks ?? null}
                frame={frame}
                playing={playing}
                onSeek={seek}
                sel={sel}
                onSel={onSel}
                locked={locked}
                edit={edit}
                editWords={ctx.editWords}
                sceneThumb={thumbOf}
                toolsLeft={
                  <span className="ed-tl-undo">
                    <button className="ed-icon" onClick={undo} disabled={!h.undo.length} title="Undo (⌘Z)" aria-label="Undo"><Undo2 size={15} /></button>
                    <button className="ed-icon" onClick={redo} disabled={!h.redo.length} title="Redo (⇧⌘Z)" aria-label="Redo"><Redo2 size={15} /></button>
                  </span>
                }
                toolsRight={<button className="ed-icon" onClick={() => setTlOpen(false)} title="Hide the timeline" aria-label="Hide the timeline"><X size={16} /></button>}
              />
            </section>
          ) : null}
        </div>

        {/* ------------------------------------------------ right: scenes */}
        {showRight ? (
          <aside className="ed-card ed-side ed-scenes">
            <div className="ed-side-head">
              <b>Scenes</b>
              <span className="ed-sub">{r.scenes.length}</span>
              <span className="ed-grow" />
              <button className="ed-icon" onClick={() => closeSide("right")} title="Hide the scenes panel" aria-label="Hide the scenes panel"><X size={16} /></button>
            </div>
            <div className="ed-side-body">
              {r.scenes.map((s, i) => {
                const thumb = thumbOf(s.id);
                const lk = locked(s.id);
                const rep = detail.renderers?.[s.id];
                const is3d = rep ? rep.actual === "three" : s.render?.engine ? s.render.engine !== "remotion-2d" : false;
                const inScene = frame >= s.startFrame && frame < s.endFrame;
                return (
                  <div key={s.id} className={`ed-scene ${sceneId === s.id ? "sel" : ""} ${inScene ? "now" : ""}`} onClick={() => pick(s.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && pick(s.id)}>
                    <div className="ed-scene-img">
                      {thumb ? <img src={thumb} alt="" loading="lazy" /> : <span>not rendered</span>}
                      <i>{i + 1}</i>
                    </div>
                    <div className="ed-scene-txt">
                      <div className="ed-scene-t">Scene {i + 1}<span className="ed-scene-d">{clock((s.endFrame - s.startFrame) / r.fps)}</span></div>
                      <p>{s.intent ?? s.id}</p>
                      <div className="ed-chips">
                        <span className={`ed-chip ${is3d ? "c3d" : ""}`} title={rep ? `rendered as ${rep.actual === "three" ? "3D" : "2D"}${rep.issue ? ` · ${rep.issue}` : ""}` : "declared; not verified by a keyframe render yet"}>{is3d ? <Box size={10} /> : null}{is3d ? "3D" : "2D"}</span>
                        {rep && !rep.ok ? <span className="ed-chip bad" title={rep.issue}>check</span> : null}
                        {stale.has(s.id) ? <span className="ed-chip warn" title="changed since its keyframes were rendered">changed</span> : null}
                        {lk ? <span className="ed-chip ok" title="approved and locked"><Lock size={10} />locked</span> : null}
                      </div>
                    </div>
                    <div className="ed-scene-act" onClick={(e) => e.stopPropagation()}>
                      <button
                        className="ed-icon"
                        title={lk ? "Unlock this scene" : "Approve and lock this scene"}
                        aria-label={lk ? "Unlock scene" : "Approve and lock scene"}
                        onClick={() => api("POST", `/api/projects/${ctx.id}/scene-approve`, { scene: s.id, approved: !lk }).then(() => { ctx.notify(lk ? `Scene ${i + 1} unlocked` : `Scene ${i + 1} approved and locked`); ctx.reload(); }).catch((e) => ctx.notify((e as Error).message, "err"))}
                      >
                        {lk ? <Lock size={14} /> : <LockOpen size={14} />}
                      </button>
                      <button className="ed-icon" title="Render this scene's keyframes again" aria-label="Render keyframes for this scene" disabled={lk || kfBusy} onClick={() => ctx.runJob("keyframes", { scenes: [s.id], force: true })}><RefreshCw size={14} /></button>
                      <button className="ed-icon" title="Ask the agent to change this scene" aria-label="Ask the agent about this scene" onClick={() => { setSceneId(s.id); setAskScene(true); prefillAsk(""); }}><Wand2 size={14} /></button>
                    </div>
                  </div>
                );
              })}
              <button className="ed-add" onClick={() => { setAskScene(false); prefillAsk(`Add a scene after scene ${Math.max(1, (cur ? r.scenes.indexOf(cur) : r.scenes.length - 1) + 1)}: `); }} title="New scenes need scene code, so this queues a request for your agent">
                <Plus size={15} /> Request a scene
              </button>
            </div>
          </aside>
        ) : null}
      </div>

      {/* ------------------------------------------------ dock */}
      <footer className="ed-dock">
        <div className="ed-dock-l">
          <button className="ed-round" onClick={() => navigate("/")} title="All projects" aria-label="All projects"><LayoutGrid size={17} /></button>
          <label className="ed-switch" title="Switch project">
            <span className="ed-avatar">{(draft.title || ctx.id).slice(0, 1).toUpperCase()}</span>
            <select value={ctx.id} onChange={(e) => navigate(`/project/${e.target.value}?step=build`)}>
              {(projects.data ?? [{ id: ctx.id, title: draft.title } as ProjectSummary]).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
        </div>

        <nav className="ed-tools" aria-label="Editor tools">
          <DockBtn icon={<PanelLeft size={18} />} label="Project" on={showLeft} onClick={() => toggleSide("left")} />
          <DockBtn icon={<Clapperboard size={18} />} label="Scene" on={panel === "inspector" && itab === "scene"} onClick={() => openTool("scene")} />
          <DockBtn icon={<Sparkles size={18} />} label="Motion" on={panel === "inspector" && itab === "motion"} onClick={() => openTool("motion")} />
          <DockBtn icon={<Type size={18} />} label="Captions" on={panel === "inspector" && itab === "captions"} onClick={() => openTool("captions")} />
          <DockBtn icon={<AudioLines size={18} />} label="Audio" on={panel === "inspector" && itab === "audio"} onClick={() => openTool("audio")} />
          <DockBtn icon={<Layers size={18} />} label="Overlays" on={panel === "inspector" && itab === "overlays"} onClick={() => openTool("overlays")} />
          <DockBtn icon={<PanelBottom size={18} />} label="Timeline" on={tlOpen} onClick={() => setTlOpen((v) => !v)} />
          <DockBtn icon={<PanelRight size={18} />} label="Scenes" on={showRight} onClick={() => toggleSide("right")} />
        </nav>

        <form className="ed-ask" onSubmit={(e) => { e.preventDefault(); void sendAsk(); }}>
          <Wand2 size={17} />
          {sceneId && cur ? (
            <button type="button" className={`ed-ask-scope ${askScene ? "on" : ""}`} onClick={() => setAskScene((v) => !v)} title={askScene ? "The request is about this scene. Click to make it about the whole video." : "The request is about the whole video. Click to limit it to the selected scene."}>
              {askScene ? `Scene ${r.scenes.indexOf(cur) + 1}` : "Whole video"}
            </button>
          ) : null}
          <input ref={askRef} value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Ask your agent to change something…" aria-label="Ask your agent to change something" />
          <button type="submit" className="ed-send" disabled={!ask.trim() || asking} title="Queue the request for Claude Code or Codex" aria-label="Queue the request">{asking ? <Loader size={15} className="spin" /> : <ArrowUp size={16} />}</button>
        </form>

        <div className="ed-dock-r">
          {running ? (
            <span className="ed-job" title={running.log.slice(-1)[0]}>
              <Loader size={14} className="spin" /> {running.label}
              {running.progress ? <Progress done={running.progress.done} total={running.progress.total} /> : null}
              {queued ? <em>+{queued}</em> : null}
              <button className="ed-link" onClick={() => api("DELETE", `/api/jobs/${running.id}`)}>Cancel</button>
            </span>
          ) : shell.status && !shell.status.done ? (
            <span className="ed-job" title={`${shell.status.actor} · ${ago(shell.status.updatedAt)}`}><span className="ed-live" /> {shell.status.step}</span>
          ) : null}
          <button className="ed-round" onClick={() => navigate(`/project/${ctx.id}/board`)} title="Live production board" aria-label="Live production board"><Radio size={16} /></button>
          <button className="ed-round" onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))} title={theme === "light" ? "Dark editor" : "Light editor"} aria-label="Switch light or dark editor">{theme === "light" ? <Moon size={16} /> : <Sun size={16} />}</button>
          <button className="ed-round" onClick={shell.onClassic} title="Back to the classic studio layout" aria-label="Classic studio layout"><History size={16} /></button>
        </div>
      </footer>
    </div>
  );
};

const DockBtn: React.FC<{ icon: React.ReactNode; label: string; on?: boolean; onClick: () => void }> = ({ icon, label, on, onClick }) => (
  <button className={`ed-tool ${on ? "on" : ""}`} onClick={onClick} aria-pressed={!!on}>
    {icon}
    <span>{label}</span>
  </button>
);

const TopNav: React.FC<{ id: string; shell: EditorShell }> = ({ id, shell }) => (
  <nav className="ed-top" aria-label="Production steps">
    <div className="ed-pill">
      <button className="ed-step" onClick={() => navigate("/")}><Home size={18} /><span>Projects</span></button>
      {shell.groups.map((g) => (
        <button key={g.id} className={`ed-step ${g.id === "build" ? "on" : ""} ${g.done ? "done" : ""}`} onClick={() => shell.setTab(g.id)} aria-current={g.id === "build" ? "step" : undefined}>
          {STEP_ICON[g.id]}
          <span>{g.id === "build" ? "Edit" : g.label}</span>
          {g.done ? <i className="ed-step-ok"><Check size={9} strokeWidth={3} /></i> : null}
        </button>
      ))}
      <button className="ed-step" onClick={() => navigate(`/project/${id}/board`)}><Radio size={18} /><span>Live board</span></button>
    </div>
  </nav>
);

const Overview: React.FC<{ ctx: Ctx; r: ResolvedProject; cur: ResolvedProject["scenes"][number] | undefined; curIndex: number; phrases: number; onEdit: () => void }> = ({ ctx, r, cur, curIndex, phrases, onEdit }) => {
  const { detail, draft } = ctx;
  const qa = detail.qa;
  const check = (name: string) => qa?.checks?.find((c) => c.name.toLowerCase().startsWith(name));
  const loud = check("loudness")?.detail.split(" (")[0];
  const sync = check("narration sync")?.detail.split(";")[0];
  const final = detail.renders.find((x) => x.file === `${ctx.id}-final.mp4`);
  const raw = cur ? draft.scenes.find((s) => s.id === cur.id) : undefined;
  const rows: Array<[string, React.ReactNode]> = [
    ["Duration", clock(r.durationInFrames / r.fps)],
    ["Resolution", `${r.width} × ${r.height}`],
    ["Frame rate", `${r.fps} fps`],
    ["Scenes", String(r.scenes.length)],
    ["Narration", `${r.words.length} words · ${phrases} caption phrases`],
    ["Brand", String(draft.brand ?? "default")],
    ["Sound", `${r.sfx.length} effect cues${draft.music ? " · music bed" : ""}`],
    ["Loudness", loud ?? "measured on render"],
    ["Voice sync", sync ?? "measured on render"],
    ["QA", qa?.summary ? `${qa.summary.fails} fail · ${qa.summary.warns} warn` : "not run yet"],
    ["Last render", final ? `${(final.size / 1e6).toFixed(1)} MB · ${ago(final.mtime)}` : "none yet"],
  ];
  return (
    <div className="ed-overview">
      <dl className="ed-facts">
        {rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </React.Fragment>
        ))}
      </dl>
      {cur ? (
        <div className="ed-now">
          <div className="ed-now-h">
            <span>Scene {curIndex + 1}</span>
            <button className="ed-link" onClick={onEdit}>Edit direction</button>
          </div>
          <h3>{cur.intent ?? cur.id}</h3>
          {(["sees", "changes", "why"] as const).map((k) => (raw?.[k] ? <p key={k}><b>{k === "sees" ? "Viewer sees" : k === "changes" ? "What changes" : "Why"}</b>{String(raw[k])}</p> : null))}
        </div>
      ) : null}
    </div>
  );
};

const Transcript: React.FC<{ r: ResolvedProject; frame: number; keywords: number[]; seek: (f: number) => void; onWord: (id: number) => void }> = ({ r, frame, keywords, seek, onWord }) => {
  const t = frame / r.fps;
  const kw = useMemo(() => new Set(keywords), [keywords]);
  const active = useRef<HTMLSpanElement | null>(null);
  const activeId = r.words.find((w) => t >= w.start && t < w.end)?.id;
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeId]);
  if (!r.words.length) return <div className="ed-empty">No narration yet.</div>;
  return (
    <div className="ed-transcript">
      {r.scenes.map((s, i) => {
        const ws = sceneWords(r, s.id);
        if (!ws.length) return null;
        return (
          <div key={s.id} className={`ed-tr ${frame >= s.startFrame && frame < s.endFrame ? "now" : ""}`}>
            <button className="ed-tr-h" onClick={() => seek(s.startFrame)}>
              <b>Scene {i + 1}</b>
              <span>{clock(s.startFrame / r.fps)}</span>
            </button>
            <p>
              {ws.map((w) => (
                <span
                  key={w.id}
                  ref={w.id === activeId ? active : undefined}
                  className={`${w.id === activeId ? "on" : t >= w.end ? "said" : ""} ${kw.has(w.id) ? "kw" : ""}`}
                  onClick={() => seek(Math.round(w.start * r.fps))}
                  onDoubleClick={() => onWord(w.id)}
                  title={`w${w.id} · ${w.start.toFixed(2)} s · double-click to edit`}
                >
                  {w.text}{" "}
                </span>
              ))}
            </p>
          </div>
        );
      })}
    </div>
  );
};
