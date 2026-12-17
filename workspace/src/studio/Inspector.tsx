import React, { useMemo } from "react";
import { Lock, RotateCw } from "lucide-react";
import type { ResolvedProject } from "../../../src/storyboard/timeline";
import { resolveScene } from "../../../src/scenes/registry";
import { PROJECT_SCENES } from "../../../src/generated/scenes";
import { GENERIC_SCENES } from "../../../src/scenes/generic";
import type { EditableField } from "../../../src/storyboard/SceneContext";
import { api, uploadAsset } from "../api";
import type { Ctx } from "../ProjectView";
import { refForTime, sceneWords, type RawStoryboard } from "../model";
import { Badge, ColorIn, Empty, Field, NumIn, Select, Tabs, TextIn, Toggle, useMeta } from "../ui";
import { JsonIn, RefIn } from "./fields";
import { RequestBox } from "./Requests";
import { CaptionEditor } from "./CaptionEditor";
import { TechniqueSuggest } from "./TechniqueSuggest";
import { SoundPanel } from "./SoundPanel";
import type { Sel } from "./Timeline";

type Props = {
  ctx: Ctx;
  resolved: ResolvedProject;
  sceneId: string;
  tab: string;
  setTab: (t: string) => void;
  frame: number;
  sel: Sel | null;
  onSel: (s: Sel) => void;
  seek: (f: number) => void;
};

const LOOK_DEFAULT = { x: 0, y: 0, scale: 1, rotate: 0, hue: 0, saturate: 1, brightness: 1, contrast: 1, opacity: 1 };

export const Inspector: React.FC<Props> = ({ ctx, resolved, sceneId, tab, setTab, frame, sel, onSel, seek }) => {
  const meta = useMeta();
  const { draft, words, detail } = ctx;
  const si = draft.scenes.findIndex((s) => s.id === sceneId);
  const scene = draft.scenes[si];
  const rs = resolved.scenes.find((s) => s.id === sceneId);
  const locked = !!detail.sceneApprovals[sceneId];
  const fps = resolved.fps;
  const playSec = frame / fps;
  const editScene = (fn: (s: RawStoryboard["scenes"][number], d: RawStoryboard) => void) => ctx.edit((d) => fn(d.scenes[si], d));

  const Comp = useMemo(() => {
    try {
      return resolveScene(ctx.id, scene?.component ?? "");
    } catch {
      return null;
    }
  }, [ctx.id, scene?.component]);
  const fields = (Comp?.editable ?? null) as Record<string, EditableField> | null;
  const componentOptions = [...Object.keys(PROJECT_SCENES[ctx.id] ?? {}), ...Object.keys(GENERIC_SCENES)];

  if (!scene || !rs) return <Empty>Select a scene.</Empty>;
  const sceneSpeech = sceneWords(resolved, sceneId)
    .map((w) => w.text)
    .join(" ");
  const next = draft.scenes[si + 1];

  const toggleApproval = async () => {
    try {
      await api("POST", `/api/projects/${ctx.id}/scene-approve`, { scene: sceneId, approved: !locked });
      ctx.notify(locked ? `Scene ${sceneId} unlocked` : `Scene ${sceneId} approved and locked`);
    } catch (e) {
      ctx.notify((e as Error).message, "err");
    }
  };
  const regenerate = async () => {
    await ctx.runJob("keyframes", { scenes: [sceneId], force: true });
  };

  return (
    <div className="inspector">
      <div className="insp-head">
        <span className="sb-n">{si + 1}</span>
        <b>{sceneId}</b>
        <span className="muted small">
          {(rs.startFrame / fps).toFixed(2)}–{(rs.endFrame / fps).toFixed(2)} s · {((rs.endFrame - rs.startFrame) / fps).toFixed(2)} s
        </span>
        <span className="spacer" />
        {locked ? <Badge kind="ok"><Lock size={12} /> Approved</Badge> : null}
        <button className={`small ${locked ? "" : "primary"}`} onClick={toggleApproval} title={locked ? "unlock to edit" : "approve this scene; it is locked against edits and regeneration"}>
          {locked ? "Unlock" : "Approve scene"}
        </button>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "direction", label: "Direction" },
          { id: "scene", label: "Scene" },
          { id: "look", label: "Look" },
          { id: "overlays", label: `Overlays${scene.overlays?.length ? ` ${scene.overlays.length}` : ""}` },
          { id: "motion", label: "Motion" },
          { id: "captions", label: "Captions" },
          { id: "audio", label: "Audio" },
          { id: "agent", label: "Agent" },
        ]}
      />
      {locked && tab !== "agent" && tab !== "direction" ? <div className="banner info small">This scene is approved and locked. Unlock it to edit; approved scenes are never changed by regeneration.</div> : null}
      <fieldset className="insp-body" disabled={locked && tab !== "agent" && tab !== "captions"}>
        {tab === "direction" ? (
          <div className="direction">
            <Field label="Visual concept (intent)" wide>
              <TextIn multiline rows={2} value={scene.intent} onChange={(v) => editScene((s) => void (s.intent = v || undefined))} disabled={locked} />
            </Field>
            <Field label="What the viewer sees" wide>
              <TextIn multiline rows={2} value={scene.sees} onChange={(v) => editScene((s) => void (s.sees = v || undefined))} disabled={locked} />
            </Field>
            <Field label="What changes (planned animation)" wide>
              <TextIn multiline rows={2} value={scene.changes} onChange={(v) => editScene((s) => void (s.changes = v || undefined))} disabled={locked} />
            </Field>
            <Field label="Why it explains the narration" wide>
              <TextIn multiline rows={2} value={scene.why} onChange={(v) => editScene((s) => void (s.why = v || undefined))} disabled={locked} />
            </Field>
            <div className="dir-block">
              <div className="dir-k">Narration</div>
              <div className="dir-v quote">{sceneSpeech || <span className="muted">no words in this scene</span>}</div>
            </div>
            <div className="dir-block">
              <div className="dir-k">Animation beats</div>
              <div className="dir-v">
                {(scene.events ?? []).length ? (
                  <ul className="beats">
                    {(scene.events as Array<{ id: string; action?: string }>).map((e, i) => (
                      <li key={e.id} onClick={() => {
                        onSel({ kind: "event", scene: sceneId, index: i });
                        seek(rs.events[e.id]);
                      }}>
                        <span className="mono small">{(rs.events[e.id] / fps).toFixed(2)}s</span> <b>{e.id}</b> {e.action ? <span className="muted">— {e.action}</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="muted">none</span>
                )}
              </div>
            </div>
            <div className="dir-block">
              <div className="dir-k">Camera</div>
              <div className="dir-v small">{rs.camera.length ? rs.camera.map((c) => `${(c.frame / fps).toFixed(1)}s zoom ${c.zoom}${c.x !== undefined ? ` @${c.x},${c.y}` : ""} ${c.ease}`).join(" → ") : "static framing"}</div>
            </div>
            <div className="dir-block">
              <div className="dir-k">Assets</div>
              <div className="dir-v small">
                component <code>{scene.component}</code>
                {(scene.overlays ?? []).filter((o: { type: string }) => o.type === "image").map((o: { src: string }) => (
                  <span key={o.src}> · image <code>{o.src}</code></span>
                ))}
                {resolved.presenter ? <span> · presenter {resolved.presenter.character}</span> : null}
              </div>
            </div>
            <div className="dir-block">
              <div className="dir-k">Transition in</div>
              <div className="dir-v small">
                {rs.transition.type} · {rs.transition.frames} frames
              </div>
            </div>
            <TechniqueSuggest ctx={ctx} sceneId={sceneId} locked={locked} text={[scene.intent, scene.sees, scene.changes].filter(Boolean).join(" ")} />
          </div>
        ) : null}

        {tab === "scene" ? (
          <div className="grid2">
            <Field label="Component">
              <Select value={scene.component} options={componentOptions} onChange={(v) => editScene((s) => void (s.component = v))} />
            </Field>
            <Field label="Transition in">
              <div className="row tight">
                <Select value={scene.transition?.type ?? (si === 0 ? "cut" : "crossfade")} options={meta?.transitions ?? []} onChange={(v) => editScene((s) => void (s.transition = { frames: s.transition?.frames ?? 8, type: v }))} />
                <NumIn value={scene.transition?.frames ?? (si === 0 ? 0 : 8)} min={0} max={60} onChange={(v) => editScene((s) => void (s.transition = { type: s.transition?.type ?? "crossfade", frames: v ?? 8 }))} />
              </div>
            </Field>
            <Field label="Starts at" hint={si === 0 ? "first scene starts at 0" : "word-pinned"}>
              {si === 0 ? <span className="muted small">0.00 s</span> : <RefIn value={scene.from} words={words} playheadSec={playSec} onChange={(v) => editScene((s) => void (s.from = v))} allowEmpty />}
            </Field>
            <Field label="Ends at" hint={next ? `= start of “${next.id}”` : "end of narration + tail"}>
              {next ? (
                <RefIn value={next.from} words={words} playheadSec={playSec} disabled={!!detail.sceneApprovals[next.id]} onChange={(v) => ctx.edit((d) => void (d.scenes[si + 1].from = v))} allowEmpty />
              ) : (
                <div className="row tight">
                  <span className="small muted">tail</span>
                  <NumIn value={draft.tailSec ?? 0.8} min={0} max={5} step={0.1} onChange={(v) => ctx.edit((d) => void (d.tailSec = v ?? 0.8))} />
                </div>
              )}
            </Field>
            <div className="wide">
              <h4>Properties {fields ? <span className="muted small">exposed by {scene.component}</span> : null}</h4>
              {fields ? (
                <div className="grid2">
                  {Object.entries(fields).map(([k, f]) => (
                    <Field key={k} label={f.label}>
                      <PropField field={f} value={scene.props?.[k]} onChange={(v) => editScene((s) => void (s.props = { ...(s.props ?? {}), [k]: v }))} />
                    </Field>
                  ))}
                </div>
              ) : (
                <p className="small muted">This component exposes no editable fields; its props as JSON:</p>
              )}
              <details>
                <summary className="small muted">raw props JSON</summary>
                <JsonIn value={scene.props ?? {}} onChange={(v) => editScene((s) => void (s.props = v as Record<string, unknown>))} rows={6} />
              </details>
            </div>
            <div className="wide row">
              <button className="small" onClick={regenerate} disabled={locked}>
                <RotateCw size={14} /> Re-render this scene's keyframes
              </button>
              <button className="small" onClick={() => ctx.runJob("render", { scene: sceneId })} disabled={locked}>
                Render scene clip (draft MP4)
              </button>
              {scene.component === "BlenderShot" ? (
                <>
                  <button className="small" onClick={() => ctx.runJob("blender", { scene: sceneId, quality: "preview" })} disabled={locked} title="Eevee proxy: half resolution, every 2nd frame (cached by job hash); then Stage">
                    Blender preview
                  </button>
                  <button className="small" onClick={() => ctx.runJob("blender", { scene: sceneId, quality: "final" })} disabled={locked} title="full resolution Eevee with ray tracing + motion blur (minutes)">
                    Blender final
                  </button>
                </>
              ) : null}
              <button
                className="small danger"
                disabled={locked || draft.scenes.length < 2}
                onClick={() => {
                  if (confirm(`Remove scene “${sceneId}” from the storyboard? Its events move with it; the scene code stays in scenes/index.tsx.`)) ctx.edit((d) => void d.scenes.splice(si, 1));
                }}
              >
                Remove scene
              </button>
              <button
                className="small"
                onClick={() =>
                  ctx.edit((d) => {
                    let n = 2;
                    while (d.scenes.some((s) => s.id === `${sceneId}-${n}`)) n++;
                    const copy = structuredClone(d.scenes[si]);
                    copy.id = `${sceneId}-${n}`;
                    const mid = Math.round((rs.startFrame + rs.endFrame) / 2);
                    copy.from = refForTime(mid / fps, words);
                    // events after the split point move to the new scene (same component, so the ids still apply)
                    copy.events = (d.scenes[si].events ?? []).filter((e: { id: string }) => (rs.events[e.id] ?? 0) >= mid);
                    d.scenes[si].events = (d.scenes[si].events ?? []).filter((e: { id: string }) => (rs.events[e.id] ?? 0) < mid);
                    copy.camera = [];
                    d.scenes.splice(si + 1, 0, copy);
                  })
                }
              >
                Split here (duplicate)
              </button>
            </div>
          </div>
        ) : null}

        {tab === "look" ? <LookEditor scene={scene} editScene={editScene} /> : null}
        {tab === "overlays" ? <OverlayEditor ctx={ctx} scene={scene} editScene={editScene} sel={sel} onSel={onSel} sceneId={sceneId} playSec={playSec} /> : null}
        {tab === "motion" ? <MotionEditor ctx={ctx} scene={scene} si={si} resolved={resolved} editScene={editScene} sel={sel} onSel={onSel} playSec={playSec} seek={seek} /> : null}
        {tab === "captions" ? <CaptionEditor ctx={ctx} resolved={resolved} sceneId={sceneId} sel={sel} onSel={onSel} seek={seek} playSec={playSec} locked={locked} /> : null}
        {tab === "audio" ? <AudioEditor ctx={ctx} resolved={resolved} sel={sel} onSel={onSel} playSec={playSec} seek={seek} sceneId={sceneId} /> : null}
      </fieldset>
      {tab === "agent" ? (
        <div className="insp-body">
          <p className="small">
            <b>Regenerate this scene with the agent</b> — for changes that need new animation code. Approved (locked) scenes are never touched; the agent's skill checks{" "}
            <code>fv approvals {ctx.id}</code> first.
          </p>
          <RequestBox ctx={ctx} scene={sceneId} compact placeholder={`e.g. in “${sceneId}”, make the wires glow as the signal passes`} />
        </div>
      ) : null}
    </div>
  );
};

const PropField: React.FC<{ field: EditableField; value: unknown; onChange: (v: unknown) => void }> = ({ field, value, onChange }) => {
  switch (field.type) {
    case "text":
      return <TextIn value={typeof value === "string" ? value : field.default} multiline={field.multiline} onChange={onChange} />;
    case "color":
      return <ColorIn value={typeof value === "string" ? value : field.default} onChange={onChange} />;
    case "number":
      return <NumIn value={typeof value === "number" ? value : field.default} min={field.min} max={field.max} step={field.step} slider={field.min !== undefined && field.max !== undefined} onChange={(v) => onChange(v ?? field.default)} />;
    case "boolean":
      return <Toggle value={typeof value === "boolean" ? value : field.default} onChange={onChange} />;
    case "select":
      return <Select value={typeof value === "string" ? value : field.default} options={field.options} onChange={onChange} />;
  }
};

type SceneRaw = RawStoryboard["scenes"][number];
type EditScene = (fn: (s: SceneRaw, d: RawStoryboard) => void) => void;

const LookEditor: React.FC<{ scene: SceneRaw; editScene: EditScene }> = ({ scene, editScene }) => {
  const look = { ...LOOK_DEFAULT, ...(scene.look ?? {}) };
  const set = (k: keyof typeof LOOK_DEFAULT, v: number | undefined) => editScene((s) => void (s.look = { ...LOOK_DEFAULT, ...(s.look ?? {}), [k]: v ?? LOOK_DEFAULT[k] }));
  const rows: Array<[keyof typeof LOOK_DEFAULT, string, number, number, number]> = [
    ["x", "Offset X (px)", -540, 540, 1],
    ["y", "Offset Y (px)", -960, 960, 1],
    ["scale", "Scale", 0.5, 2, 0.01],
    ["rotate", "Rotate (°)", -20, 20, 0.5],
    ["hue", "Hue shift (°)", -180, 180, 1],
    ["saturate", "Saturation", 0, 3, 0.05],
    ["brightness", "Brightness", 0, 3, 0.05],
    ["contrast", "Contrast", 0, 3, 0.05],
    ["opacity", "Opacity", 0, 1, 0.01],
  ];
  return (
    <div>
      <p className="small muted">Positions and colours the whole scene without touching its code (applied inside the camera, before overlays).</p>
      <div className="grid2">
        {rows.map(([k, label, min, max, step]) => (
          <Field key={k} label={label}>
            <NumIn value={look[k]} min={min} max={max} step={step} slider onChange={(v) => set(k, v)} />
          </Field>
        ))}
      </div>
      <button className="small" onClick={() => editScene((s) => void delete s.look)}>
        Reset look
      </button>
    </div>
  );
};

const OverlayEditor: React.FC<{ ctx: Ctx; scene: SceneRaw; editScene: EditScene; sel: Sel | null; onSel: (s: Sel) => void; sceneId: string; playSec: number }> = ({ ctx, scene, editScene, sel, onSel, sceneId, playSec }) => {
  const overlays = (scene.overlays ?? []) as Array<Record<string, unknown> & { id: string; type: string }>;
  const idx = sel?.kind === "overlay" && sel.scene === sceneId ? sel.index : overlays.length ? 0 : -1;
  const o = overlays[idx];
  const add = (type: "text" | "chip" | "image" | "box") =>
    editScene((s) => {
      s.overlays = s.overlays ?? [];
      let n = 1;
      while (s.overlays.some((x: { id: string }) => x.id === `${type}-${n}`)) n++;
      const base: Record<string, unknown> = { id: `${type}-${n}`, type, x: 140, y: 420, enter: "pop" };
      if (type === "text") Object.assign(base, { text: "New text", size: 64 });
      if (type === "chip") Object.assign(base, { text: "LABEL", size: 40, bg: "#1C2333", font: "mono" });
      if (type === "image") Object.assign(base, { src: ctx.detail.assets[0] ? `assets/${ctx.detail.assets[0]}` : "", w: 400 });
      if (type === "box") Object.assign(base, { w: 400, h: 240, bg: "#FFFFFF14", radius: 24 });
      s.overlays.push(base);
      onSel({ kind: "overlay", scene: sceneId, index: s.overlays.length - 1 });
    });
  const set = (k: string, v: unknown) => editScene((s) => void (v === undefined || v === "" ? delete s.overlays[idx][k] : (s.overlays[idx][k] = v)));
  return (
    <div>
      <div className="row">
        <span className="small muted">Add</span>
        {(["text", "chip", "image", "box"] as const).map((t) => (
          <button key={t} className="small" onClick={() => add(t)}>
            + {t}
          </button>
        ))}
        <label className="btn small">
          ⇪ upload image
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const r = await uploadAsset(ctx.id, f);
                ctx.notify(`Uploaded ${r.file} (recorded in assets/manifest.json as user-supplied)`);
              } catch (x) {
                ctx.notify((x as Error).message, "err");
              }
            }}
          />
        </label>
      </div>
      <div className="ov-list">
        {overlays.map((x, i) => (
          <button key={x.id} className={`ov-item ${i === idx ? "sel" : ""}`} onClick={() => onSel({ kind: "overlay", scene: sceneId, index: i })}>
            {x.type} · {String(x.text ?? x.src ?? x.id).slice(0, 24)}
          </button>
        ))}
        {!overlays.length ? <span className="muted small">No overlays. Add text, a chip, an image or a box on top of this scene.</span> : null}
      </div>
      {o ? (
        <div className="grid2">
          <Field label="Id">
            <TextIn value={o.id} onChange={(v) => set("id", v.replace(/[^a-z0-9-]/gi, "-"))} mono />
          </Field>
          {o.type === "text" || o.type === "chip" ? (
            <Field label="Text">
              <TextIn value={o.text as string} onChange={(v) => set("text", v)} />
            </Field>
          ) : null}
          {o.type === "image" ? (
            <Field label="Image">
              <Select value={o.src as string} options={ctx.detail.assets.map((a) => ({ value: `assets/${a}`, label: a }))} empty="(choose)" onChange={(v) => set("src", v)} />
            </Field>
          ) : null}
          <Field label="X (px)">
            <NumIn value={o.x as number} onChange={(v) => set("x", v ?? 0)} />
          </Field>
          <Field label="Y (px)">
            <NumIn value={o.y as number} onChange={(v) => set("y", v ?? 0)} />
          </Field>
          <Field label="Width">
            <NumIn value={o.w as number | undefined} onChange={(v) => set("w", v)} placeholder="auto" />
          </Field>
          <Field label="Height">
            <NumIn value={o.h as number | undefined} onChange={(v) => set("h", v)} placeholder="auto" />
          </Field>
          {o.type !== "image" && o.type !== "box" ? (
            <>
              <Field label="Size">
                <NumIn value={(o.size as number) ?? 48} min={12} max={200} slider onChange={(v) => set("size", v ?? 48)} />
              </Field>
              <Field label="Weight">
                <NumIn value={(o.weight as number) ?? 700} min={100} max={900} step={100} slider onChange={(v) => set("weight", v ?? 700)} />
              </Field>
              <Field label="Colour">
                <ColorIn value={(o.color as string) ?? "#F4F5F7"} onChange={(v) => set("color", v)} />
              </Field>
              <Field label="Font">
                <Select value={(o.font as string) ?? "sans"} options={["sans", "mono"]} onChange={(v) => set("font", v)} />
              </Field>
              <Field label="Align">
                <Select value={(o.align as string) ?? "left"} options={["left", "center", "right"]} onChange={(v) => set("align", v)} />
              </Field>
            </>
          ) : null}
          <Field label="Background">
            <ColorIn value={o.bg as string | undefined} onChange={(v) => set("bg", v)} allowEmpty />
          </Field>
          <Field label="Corner radius">
            <NumIn value={(o.radius as number) ?? 14} min={0} max={120} slider onChange={(v) => set("radius", v ?? 14)} />
          </Field>
          <Field label="Enter">
            <div className="row tight">
              <Select value={(o.enter as string) ?? "fade"} options={["none", "fade", "slide-up", "pop", "type"]} onChange={(v) => set("enter", v)} />
              <NumIn value={(o.enterFrames as number) ?? 10} min={1} max={60} onChange={(v) => set("enterFrames", v ?? 10)} />
            </div>
          </Field>
          <Field label="Exit">
            <Select value={(o.exit as string) ?? "fade"} options={["none", "fade"]} onChange={(v) => set("exit", v)} />
          </Field>
          <Field label="Appears at" hint="empty = scene start">
            <RefIn value={o.from} words={ctx.words} playheadSec={playSec} allowEmpty onChange={(v) => set("from", v)} />
          </Field>
          <Field label="Leaves at" hint="empty = scene end">
            <RefIn value={o.to} words={ctx.words} playheadSec={playSec} allowEmpty onChange={(v) => set("to", v)} />
          </Field>
          <div className="wide">
            <button className="small danger" onClick={() => editScene((s) => void s.overlays.splice(idx, 1))}>
              Delete overlay
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

const MotionEditor: React.FC<{ ctx: Ctx; scene: SceneRaw; si: number; resolved: ResolvedProject; editScene: EditScene; sel: Sel | null; onSel: (s: Sel) => void; playSec: number; seek: (f: number) => void }> = ({ ctx, scene, si, resolved, editScene, sel, onSel, playSec, seek }) => {
  const meta = useMeta();
  const rs = resolved.scenes[si];
  const fps = resolved.fps;
  const words = ctx.words;
  const events = (scene.events ?? []) as Array<{ id: string; at: unknown; action?: string; duration?: number }>;
  const cams = (scene.camera ?? []) as Array<{ at: unknown; zoom?: number; x?: number; y?: number; rotate?: number; ease?: string }>;
  const pkeys = ((ctx.draft.presenter?.keys ?? []) as Array<{ at: unknown; pose: string; side?: string; expression?: string; cardText?: string }>)
    .map((k, i) => ({ k, i, f: (() => {
      try {
        return Math.round(resolveAt(k.at, ctx) * fps);
      } catch {
        return -1;
      }
    })() }))
    .filter((x) => x.f >= rs.startFrame && x.f < rs.endFrame);
  return (
    <div className="motion">
      <h4>
        Scene events <span className="muted small">— the scene code animates on these ids</span>
      </h4>
      <table className="kv">
        <tbody>
          {events.map((e, i) => (
            <tr key={i} className={sel?.kind === "event" && sel.scene === scene.id && sel.index === i ? "sel" : ""} onClick={() => onSel({ kind: "event", scene: scene.id, index: i })}>
              <td className="mono small">
                <button className="link" onClick={() => seek(rs.events[e.id] ?? rs.startFrame)}>
                  {e.id}
                </button>
              </td>
              <td>
                <RefIn value={e.at} words={words} playheadSec={playSec} onChange={(v) => editScene((s) => void (s.events[i].at = v))} />
              </td>
              <td>
                <TextIn value={e.action} placeholder="what happens" onChange={(v) => editScene((s) => void (s.events[i].action = v || undefined))} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">Event ids are read by the scene code; renaming or adding ids needs the agent (Agent tab). Re-timing is safe here.</p>

      <h4>Camera</h4>
      <table className="kv">
        <tbody>
          {cams.map((c, i) => (
            <tr key={i} className={sel?.kind === "camera" && sel.scene === scene.id && sel.index === i ? "sel" : ""} onClick={() => onSel({ kind: "camera", scene: scene.id, index: i })}>
              <td>
                <RefIn value={c.at} words={words} playheadSec={playSec} onChange={(v) => editScene((s) => void (s.camera[i].at = v))} />
              </td>
              <td>
                <span className="small muted">zoom</span>
                <NumIn value={c.zoom ?? 1} min={0.5} max={3} step={0.01} onChange={(v) => editScene((s) => void (s.camera[i].zoom = v ?? 1))} />
              </td>
              <td>
                <span className="small muted">x,y</span>
                <div className="row tight">
                  <NumIn value={c.x} onChange={(v) => editScene((s) => void (s.camera[i].x = v))} placeholder="centre" />
                  <NumIn value={c.y} onChange={(v) => editScene((s) => void (s.camera[i].y = v))} placeholder="centre" />
                </div>
              </td>
              <td>
                <Select value={c.ease ?? "inOut"} options={["inOut", "out", "in", "linear"]} onChange={(v) => editScene((s) => void (s.camera[i].ease = v))} />
              </td>
              <td>
                <button className="link small" onClick={() => editScene((s) => void s.camera.splice(i, 1))}>
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="small" onClick={() => editScene((s) => void (s.camera = [...(s.camera ?? []), { at: refForTime(Math.max(playSec, rs.startFrame / fps), words), zoom: 1.15, ease: "inOut" }]))}>
        + camera key at playhead
      </button>

      <h4>Presenter</h4>
      <table className="kv">
        <tbody>
          {pkeys.map(({ k, i }) => (
            <tr key={i} className={sel?.kind === "presenter" && sel.index === i ? "sel" : ""} onClick={() => onSel({ kind: "presenter", index: i })}>
              <td>
                <RefIn value={k.at} words={words} playheadSec={playSec} onChange={(v) => ctx.edit((d) => void (d.presenter.keys[i].at = v))} />
              </td>
              <td>
                <Select value={k.pose} options={meta?.poses ?? []} onChange={(v) => ctx.edit((d) => void (d.presenter.keys[i].pose = v))} />
              </td>
              <td>
                <Select value={k.side ?? ""} options={["left", "right"]} empty="(keep)" onChange={(v) => ctx.edit((d) => void (v ? (d.presenter.keys[i].side = v) : delete d.presenter.keys[i].side))} />
              </td>
              <td>
                <Select value={k.expression ?? ""} options={meta?.expressions ?? []} empty="(default)" onChange={(v) => ctx.edit((d) => void (v ? (d.presenter.keys[i].expression = v) : delete d.presenter.keys[i].expression))} />
              </td>
              <td>
                <button className="link small" onClick={() => ctx.edit((d) => void d.presenter.keys.splice(i, 1))}>
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {ctx.draft.presenter?.enabled ? (
        <button className="small" onClick={() => ctx.edit((d) => void d.presenter.keys.push({ at: refForTime(playSec, words), pose: "point-side" }))}>
          + presenter pose at playhead
        </button>
      ) : (
        <span className="small muted">Presenter is off for this project (Audio → project settings).</span>
      )}
    </div>
  );
};

function resolveAt(ref: unknown, ctx: Ctx): number {
  if (typeof ref === "number") return ref;
  const m = /^(?:(\d+(?:\.\d+)?)s|w(\d+)(?:\.(start|end))?([+-]\d*\.?\d+)?)$/.exec(String(ref));
  if (!m) throw new Error("bad ref");
  if (m[1]) return Number(m[1]);
  const w = ctx.words.find((x) => x.id === Number(m[2]));
  if (!w) throw new Error("no word");
  return (m[3] === "end" ? w.end : w.start) + (m[4] ? Number(m[4]) : 0);
}

const AudioEditor: React.FC<{ ctx: Ctx; resolved: ResolvedProject; sel: Sel | null; onSel: (s: Sel) => void; playSec: number; seek: (f: number) => void; sceneId: string }> = ({ ctx, resolved, sel, onSel, playSec, seek, sceneId }) => {
  const meta = useMeta();
  const sfx = (ctx.draft.sfx ?? []) as Array<{ at: unknown; sound: string; gainDb?: number; until?: unknown; fadeIn?: number; fadeOut?: number; loop?: boolean; note?: string }>;
  const rs = resolved.scenes.find((s) => s.id === sceneId)!;
  const inScene = (i: number) => resolved.sfx[i] && resolved.sfx[i].frame >= rs.startFrame && resolved.sfx[i].frame < rs.endFrame;
  const sounds = Object.keys(meta?.sfx ?? {});
  // library sounds show their title + licence; originals their id
  const soundOpts = Object.entries(meta?.sfx ?? {}).map(([k, v]) => {
    const x = v as { category: string; title?: string; license?: string };
    return { value: k, label: x.title ? `${x.title.slice(0, 28)} · ${x.category} · ${x.license}` : `${k} · ${x.category}` };
  });
  const idx = sel?.kind === "sfx" ? sel.index : -1;
  const set = (i: number, k: string, v: unknown) => ctx.edit((d) => void (v === undefined ? delete d.sfx[i][k] : (d.sfx[i][k] = v)));
  return (
    <div>
      <h4>
        Sound effects <span className="muted small">in this scene ({sfx.filter((_, i) => inScene(i)).length} of {sfx.length})</span>
      </h4>
      <table className="kv">
        <tbody>
          {sfx.map((e, i) =>
            inScene(i) || i === idx ? (
              <tr key={i} className={i === idx ? "sel" : ""} onClick={() => onSel({ kind: "sfx", index: i })}>
                <td>
                  <button className="link small" onClick={() => seek(resolved.sfx[i]?.frame ?? 0)}>
                    ▶
                  </button>
                </td>
                <td>
                  <Select value={e.sound} options={soundOpts} onChange={(v) => set(i, "sound", v)} />
                </td>
                <td>
                  <RefIn value={e.at} words={ctx.words} playheadSec={playSec} onChange={(v) => set(i, "at", v)} />
                </td>
                <td>
                  <span className="small muted">dB</span>
                  <NumIn value={e.gainDb ?? -6} min={-60} max={6} step={0.5} onChange={(v) => set(i, "gainDb", v ?? -6)} />
                </td>
                <td>
                  <button className="link small" onClick={() => ctx.edit((d) => void d.sfx.splice(i, 1))}>
                    ✕
                  </button>
                </td>
              </tr>
            ) : null,
          )}
        </tbody>
      </table>
      <div className="row">
        <button className="small" onClick={() => ctx.edit((d) => void (d.sfx = [...(d.sfx ?? []), { at: refForTime(playSec, ctx.words), sound: sounds.includes("pop") ? "pop" : sounds[0], gainDb: -10 }]))} disabled={!sounds.length}>
          + sound at playhead
        </button>
        <span className="small muted">{sounds.length} usable sounds (originals + approved licensed recordings)</span>
      </div>
      <SoundPanel ctx={ctx} playSec={playSec} />

      <h4>Narration &amp; music</h4>
      <div className="grid2">
        <Field label="Narration gain (dB)">
          <NumIn value={ctx.draft.narration?.gainDb ?? 0} min={-12} max={6} step={0.5} slider onChange={(v) => ctx.edit((d) => void (d.narration = { ...(d.narration ?? {}), gainDb: v ?? 0 }))} />
        </Field>
        <Field label="Music bed" hint="public/music">
          <Select value={ctx.draft.music?.src ?? ""} options={meta?.music ?? []} empty="none" onChange={(v) => ctx.edit((d) => void (v ? (d.music = { gainDb: -24, duckDb: -10, ...(d.music ?? {}), src: v }) : delete d.music))} />
        </Field>
        {ctx.draft.music ? (
          <>
            <Field label="Music gain (dB)">
              <NumIn value={ctx.draft.music.gainDb ?? -24} min={-48} max={0} step={0.5} slider onChange={(v) => ctx.edit((d) => void (d.music.gainDb = v ?? -24))} />
            </Field>
            <Field label="Duck under speech (dB)">
              <NumIn value={ctx.draft.music.duckDb ?? -10} min={-30} max={0} step={0.5} slider onChange={(v) => ctx.edit((d) => void (d.music.duckDb = v ?? -10))} />
            </Field>
          </>
        ) : null}
      </div>
      <p className="small muted">The sound engine masters to {ctx.draft.quality?.loudnessLufs ?? -14} LUFS / {ctx.draft.quality?.truePeakDb ?? -1} dBTP (voice clarity chain, word-timed music ducking, true-peak limiter); these gains set the balance.</p>
    </div>
  );
};
