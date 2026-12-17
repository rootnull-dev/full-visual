/**
 * Simple Build page: scene grid (one keyframe per scene) | live preview | selected scene card, with the timeline
 * below. The full editor (storyboard strip, inspector, approvals) is behind "Advanced studio".
 */
import React from "react";
import { Box, TriangleAlert } from "lucide-react";
import type { ResolvedProject } from "../../../src/storyboard/timeline";
import type { Ctx } from "../ProjectView";
import { sceneWords, type RendererReport } from "../model";

/** "3D ✓ 33.7k tris" | "2D" | "3D ✗" — what actually rendered (review/renderers.json), not what was declared */
function rendererBadge(rep: RendererReport | undefined, declared: string | undefined) {
  if (!rep) return declared ? { text: declared === "remotion-2d" ? "2D" : declared, cls: "", title: `declared ${declared}; not verified yet (render keyframes)` } : null;
  const tris = Math.max(0, ...rep.layers.map((l) => l.sceneTriangles));
  const pts = Math.max(0, ...rep.layers.map((l) => l.points));
  const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
  const text = rep.actual === "three" ? `3D ${k(tris)}${pts ? ` · ${k(pts)} pts` : ""}` : "2D";
  const title = `declared: ${rep.declared ?? "none"} · actual: ${rep.actual}${rep.issue ? ` · ${rep.issue}` : ""}${rep.gpu ? ` · ${rep.gpu}` : ""}`;
  return { text, cls: !rep.ok ? "bad" : rep.issue ? "warn" : rep.actual === "three" ? "three" : "", title };
}

export const SceneGrid: React.FC<{ ctx: Ctx; r: ResolvedProject; sel: string | null; frame: number; onSelect: (id: string, f?: number) => void }> = ({ ctx, r, sel, frame, onSelect }) => {
  const stale = new Set(ctx.detail.keyframesStale);
  return (
    <div className="scene-grid">
      {r.scenes.map((s, i) => {
        const kf = ctx.detail.keyframes[s.id];
        const file = kf?.files[1] ?? kf?.files[0];
        const v = kf ? Date.parse(kf.at) : 0;
        const warn = !kf ? "keyframes not rendered yet" : stale.has(s.id) ? "changed since its keyframes were rendered" : "";
        const playing = frame >= s.startFrame && frame < s.endFrame;
        const badge = rendererBadge(ctx.detail.renderers?.[s.id], s.render?.engine);
        return (
          <button key={s.id} className={`sg-card ${sel === s.id ? "sel" : ""} ${playing ? "playing" : ""}`} onClick={() => onSelect(s.id, kf?.frames[1] ?? s.startFrame)} title={s.intent ?? s.id}>
            <div className="sg-img">
              {file ? <img src={`/files/${ctx.id}/review/keyframes/${file}?v=${v}`} alt="" loading="lazy" /> : null}
              {badge ? (
                <span className={`sg-badge ${badge.cls}`} title={badge.title}>
                  {badge.text.startsWith("3D") ? <Box size={10} /> : null}
                  {badge.text}
                </span>
              ) : null}
            </div>
            <div className="sg-label">
              <span className="sg-n">{String(i + 1).padStart(2, "0")}</span>
              <span className="sg-t">{s.intent ?? s.id}</span>
              {warn ? (
                <span className="sg-warn" title={warn}>
                  <TriangleAlert size={12} />
                </span>
              ) : null}
            </div>
          </button>
        );
      })}
    </div>
  );
};

const STOP = new Set("the a an and or but of to in on at for with from by is are was were be been it its this that these those you your we our they their he she his her i me my so if as not no do does did have has had will would can could just than then there here what when where which who how all any some more most very".split(" "));

export const SceneCard: React.FC<{ ctx: Ctx; r: ResolvedProject; sceneId: string; seek: (f: number) => void; onAdvanced: () => void }> = ({ ctx, r, sceneId, seek, onAdvanced }) => {
  const i = r.scenes.findIndex((s) => s.id === sceneId);
  const s = r.scenes[i];
  if (!s) return null;
  const ws = sceneWords(r, sceneId);
  const kw = new Set<number>((ctx.draft.captions?.keywords ?? []) as number[]);
  const norm = (t: string) => t.replace(/[^\p{L}\p{N}'’-]/gu, "");
  let picks = ws.filter((w) => kw.has(w.id));
  if (!picks.length) picks = ws.filter((w) => norm(w.word).length > 3 && !STOP.has(norm(w.word).toLowerCase())).slice(0, 6);
  const quote = ws.map((w) => w.text).join(" ");
  const kf = ctx.detail.keyframes[sceneId];
  const rep = ctx.detail.renderers?.[sceneId];
  const badge = rendererBadge(rep, s.render?.engine);
  return (
    <div className="scene-card">
      <div className="sc-head">
        <span className="sg-n">{String(i + 1).padStart(2, "0")}</span>
        <span className="muted small">
          {(s.startFrame / r.fps).toFixed(1)}–{(s.endFrame / r.fps).toFixed(1)} s
        </span>
      </div>
      <h3>{s.intent ?? s.id}</h3>
      {kf ? (
        <div className="sc-kf">
          {kf.files.map((f, j) => (
            <button key={f} className="sc-kf-img" title={`${"Begin,Middle,End".split(",")[j]} · frame ${kf.frames[j]} — click to seek`} onClick={() => seek(kf.frames[j])}>
              <img src={`/files/${ctx.id}/review/keyframes/${f}?v=${Date.parse(kf.at)}`} alt="" loading="lazy" />
              <span>{"abc"[j]}</span>
            </button>
          ))}
        </div>
      ) : null}
      {s.render ? (
        <dl className="sc-render">
          <dt>Renderer</dt>
          <dd>
            {s.render.engine}
            {badge ? (
              <span className={`sg-badge inline ${badge.cls}`} title={badge.title}>
                {rep ? `actual: ${badge.text}` : "not verified"}
              </span>
            ) : null}
          </dd>
          <dt>Skill</dt>
          <dd>{s.render.skill}</dd>
          <dt>Shows</dt>
          <dd>{s.render.concept}</dd>
          <dt>Technique</dt>
          <dd>{s.render.technique}</dd>
          <dt>Why</dt>
          <dd>{s.render.reason}</dd>
          {s.render.assets?.length ? (
            <>
              <dt>Assets</dt>
              <dd>{s.render.assets.join(", ")}</dd>
            </>
          ) : null}
          {rep?.issue ? (
            <>
              <dt>Check</dt>
              <dd className={rep.ok ? "warn" : "bad"}>{rep.issue}</dd>
            </>
          ) : null}
        </dl>
      ) : (
        <p className="muted small">No render declaration (engine, skill, concept, technique, reason): `fv validate --strict` fails.</p>
      )}
      {quote ? <blockquote>“{quote}”</blockquote> : <p className="muted small">No narration in this scene.</p>}
      {picks.length ? (
        <ul className="sc-words">
          {picks.map((w) => (
            <li key={w.id} onClick={() => seek(Math.round(w.start * r.fps))}>
              <span>{norm(w.word)}</span>
              <span className="mono muted">{w.start.toFixed(1)} s</span>
            </li>
          ))}
        </ul>
      ) : null}
      <button className="small" onClick={onAdvanced}>
        Edit scene
      </button>
    </div>
  );
};
