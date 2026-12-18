import React, { useCallback, useEffect, useRef, useState } from "react";
import type { PlayerRef } from "@remotion/player";
import type { ResolvedProject } from "../../../src/storyboard/timeline";
import type { Ctx } from "../ProjectView";
import { ApprovalBadge, Field, Select, TextIn, Toggle, useMeta } from "../ui";
import { Storyboard } from "./Storyboard";
import { Preview } from "./Preview";
import { Inspector } from "./Inspector";
import { Timeline, type Sel } from "./Timeline";
import { usePeaks } from "./Waveform";
import { SceneCard, SceneGrid } from "./BuildSimple";

const TAB_FOR: Record<Sel["kind"], string> = { scene: "scene", event: "motion", camera: "motion", presenter: "motion", overlay: "overlays", sfx: "audio", music: "audio", phrase: "captions", word: "captions" };

/** Storyboard + live preview + inspector + timeline: the production workspace for one project. */
export const Studio: React.FC<{ ctx: Ctx; resolved: ResolvedProject | null; issues: string[]; simple?: boolean }> = ({ ctx, resolved, issues, simple }) => {
  const [advanced, setAdvanced] = useState(!simple);
  const lastGood = useRef<ResolvedProject | null>(null);
  if (resolved) lastGood.current = resolved;
  const r = resolved ?? lastGood.current;
  const playerRef = useRef<PlayerRef>(null);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sceneId, setSceneId] = useState<string | null>(r?.scenes[0]?.id ?? null);
  const [tab, setTab] = useState("direction");
  const [sel, setSel] = useState<Sel | null>(null);
  const [settings, setSettings] = useState(false);
  const { data: wave } = usePeaks(ctx.detail.audioUrl);

  const seek = useCallback((f: number) => {
    playerRef.current?.seekTo(f);
    setFrame(f);
  }, []);
  const onFrame = useCallback((f: number) => setFrame(f), []);

  // while playing, the inspector follows the scene under the playhead
  useEffect(() => {
    if (!playing || !r) return;
    const s = r.scenes.find((x) => frame >= x.startFrame && frame < x.endFrame);
    if (s && s.id !== sceneId) setSceneId(s.id);
  }, [frame, playing, r, sceneId]);

  useEffect(() => {
    if (r && sceneId && !r.scenes.some((s) => s.id === sceneId)) setSceneId(r.scenes[0]?.id ?? null);
  }, [r, sceneId]);

  if (!r) {
    return (
      <div className="page">
        <div className="card warn-card">
          <h3>The storyboard can't be previewed yet</h3>
          <ul className="small">{issues.map((i) => <li key={i}>{i}</li>)}</ul>
          <p className="small muted">The studio needs narration + aligned words and a valid storyboard. Finish the Voice stage, or ask the agent to draft the storyboard.</p>
        </div>
      </div>
    );
  }

  const onSel = (s: Sel) => {
    setSel(s);
    if ("scene" in s) setSceneId(s.scene);
    else if (s.kind === "sfx" || s.kind === "presenter" || s.kind === "phrase" || s.kind === "word") {
      // jump the inspector to the scene that contains the item
      const f = s.kind === "sfx" ? r.sfx[s.index]?.frame : s.kind === "word" ? Math.round((ctx.words.find((w) => w.id === s.id)?.start ?? 0) * r.fps) : undefined;
      const sc = f !== undefined ? r.scenes.find((x) => f >= x.startFrame && f < x.endFrame) : undefined;
      if (sc) setSceneId(sc.id);
    }
    setTab(TAB_FOR[s.kind]);
  };
  const locked = (id: string) => !!ctx.detail.sceneApprovals[id];
  const ap = ctx.detail.approvals;
  const serverErrors = ctx.detail.validation.errors;
  const serverWarnings = ctx.detail.validation.warnings;

  const pick = (id: string, f?: number) => {
    setSceneId(id);
    setSel({ kind: "scene", scene: id });
    const s = r.scenes.find((x) => x.id === id);
    seek(f ?? s?.startFrame ?? 0);
  };
  const cur = r.scenes.find((s) => s.id === sceneId);
  const preview = (
    <Preview
      resolved={r}
      draft={ctx.draft}
      playerRef={playerRef}
      onFrame={onFrame}
      onPlaying={setPlaying}
      sceneId={sceneId}
      selOverlay={sel?.kind === "overlay" ? sel.index : null}
      onSelOverlay={(i) => sceneId && onSel({ kind: "overlay", scene: sceneId, index: i })}
      locked={sceneId ? locked(sceneId) : false}
      edit={ctx.edit}
      stale={!resolved}
    />
  );

  if (simple && !advanced) {
    return (
      <div className="studio build">
        <div className="build-head">
          <h1>{cur?.intent ?? ctx.draft.title}</h1>
          <span className="spacer" />
          {issues.length ? <span className="badge err" title={issues.join("\n")}>{issues.length} issue(s)</span> : null}
          <button className="small" onClick={() => setAdvanced(true)}>
            Advanced studio
          </button>
        </div>
        <div className="build-mid">
          <SceneGrid ctx={ctx} r={r} sel={sceneId} frame={frame} onSelect={pick} />
          <div className="build-preview">{preview}</div>
          {sceneId ? <SceneCard ctx={ctx} r={r} sceneId={sceneId} seek={seek} onAdvanced={() => setAdvanced(true)} /> : <div />}
        </div>
        <Timeline draft={ctx.draft} resolved={r} words={ctx.words} peaks={wave?.peaks ?? null} frame={frame} playing={playing} onSeek={seek} sel={sel} onSel={onSel} locked={locked} edit={ctx.edit} editWords={ctx.editWords} />
      </div>
    );
  }

  return (
    <div className="studio">
      <div className="studio-bar">
        {simple ? (
          <button className="small" onClick={() => setAdvanced(false)}>
            Simple view
          </button>
        ) : null}
        <div className="row">
          <span className="ap-k">Storyboard</span> <ApprovalBadge state={ap.storyboard} />
          {ap.storyboard.state === "approved" ? (
            <button className="small" onClick={() => ctx.approve("storyboard", false)}>
              Unapprove
            </button>
          ) : (
            <button className="small primary" onClick={() => ctx.approve("storyboard", true)}>
              Approve storyboard
            </button>
          )}
          <span className="sep" />
          <span className="ap-k">Animation preview</span> <ApprovalBadge state={ap.preview} />
          {ap.preview.state === "approved" ? (
            <button className="small" onClick={() => ctx.approve("preview", false)}>
              Unapprove
            </button>
          ) : (
            <button className="small primary" onClick={() => ctx.approve("preview", true)} title="approve what the live preview shows (storyboard + scene code + words)">
              Approve preview
            </button>
          )}
        </div>
        <span className="spacer" />
        {issues.length ? <span className="badge err" title={issues.join("\n")}>{issues.length} issue(s) in the current edit</span> : null}
        {serverWarnings.length ? (
          <span className="badge warn" title={serverWarnings.join("\n")}>
            {serverWarnings.length} warning(s)
          </span>
        ) : null}
        <button className="small" onClick={() => setSettings((v) => !v)}>
          ⚙ Project settings
        </button>
      </div>
      {issues.length ? (
        <div className="banner err small">
          <b>The last edit makes the timeline invalid</b> (the preview shows the last valid version; the edit was not written):
          <ul>{issues.slice(0, 6).map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      ) : serverErrors.length ? (
        <div className="banner err small">
          <ul>{serverErrors.slice(0, 6).map((i) => <li key={i}>{i}</li>)}</ul>
        </div>
      ) : null}
      {settings ? <ProjectSettings ctx={ctx} /> : null}

      <Storyboard
        ctx={ctx}
        resolved={r}
        sel={sceneId}
        frame={frame}
        onSelect={pick}
      />

      <div className="studio-mid">
        {preview}
        {sceneId ? <Inspector ctx={ctx} resolved={r} sceneId={sceneId} tab={tab} setTab={setTab} frame={frame} sel={sel} onSel={onSel} seek={seek} /> : null}
      </div>

      <Timeline draft={ctx.draft} resolved={r} words={ctx.words} peaks={wave?.peaks ?? null} frame={frame} playing={playing} onSeek={seek} sel={sel} onSel={onSel} locked={locked} edit={ctx.edit} editWords={ctx.editWords} />
    </div>
  );
};

export const ProjectSettings: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const meta = useMeta();
  const d = ctx.draft;
  return (
    <div className="card settings">
      <div className="grid4">
        <Field label="Title">
          <TextIn value={d.title} onChange={(v) => ctx.edit((x) => void (x.title = v))} />
        </Field>
        <Field label="Style">
          <Select value={d.style ?? "reference-cinematic-technical"} options={meta?.styles ?? []} onChange={(v) => ctx.edit((x) => void (x.style = v))} />
        </Field>
        <Field label="Brand profile">
          <Select value={d.brand ?? "default"} options={meta?.brands ?? []} onChange={(v) => ctx.edit((x) => void (x.brand = v))} />
        </Field>
        <Field label="Presenter">
          <div className="row tight">
            <Toggle value={!!d.presenter?.enabled} onChange={(v) => ctx.edit((x) => void (x.presenter = { character: "nova", side: "right", keys: [], ...(x.presenter ?? {}), enabled: v }))} />
            <Select value={d.presenter?.character ?? "nova"} options={meta?.characters ?? []} onChange={(v) => ctx.edit((x) => void (x.presenter = { enabled: true, side: "right", keys: [], ...(x.presenter ?? {}), character: v }))} />
            <Select value={d.presenter?.side ?? "right"} options={["left", "right"]} onChange={(v) => ctx.edit((x) => void (x.presenter = { enabled: true, character: "nova", keys: [], ...(x.presenter ?? {}), side: v }))} />
          </div>
        </Field>
      </div>
      <p className="small muted">Changes are written to storyboard.json and re-staged; the brand's colours and caption preset apply to the preview immediately.</p>
    </div>
  );
};
