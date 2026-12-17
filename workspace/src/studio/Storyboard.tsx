import React from "react";
import { Loader, Lock } from "lucide-react";
import type { ResolvedProject } from "../../../src/storyboard/timeline";
import type { Ctx } from "../ProjectView";
import { Badge } from "../ui";

/**
 * Visual storyboard: three keyframes per scene (beginning / middle / end) rendered by the real renderer
 * (scripts/workspace/keyframes.ts). Clicking a keyframe jumps the live preview to that frame for editing.
 */
export const Storyboard: React.FC<{
  ctx: Ctx;
  resolved: ResolvedProject;
  sel: string | null;
  onSelect: (sceneId: string, frame?: number) => void;
  frame: number;
}> = ({ ctx, resolved, sel, onSelect, frame }) => {
  const { detail } = ctx;
  const fps = resolved.fps;
  const kfJob = ctx.jobs.find((j) => j.project === ctx.id && j.kind === "keyframes" && (j.status === "running" || j.status === "queued"));
  const stale = new Set(detail.keyframesStale ?? []);
  return (
    <div className="storyboard">
      <div className="sb-head">
        <b>Storyboard</b>
        <span className="muted small">
          {resolved.scenes.length} scenes · keyframes at beginning / middle / end
        </span>
        <span className="spacer" />
        {kfJob ? (
          <span className="small">
            <Loader size={12} /> {kfJob.status === "queued" ? "keyframes queued" : `rendering keyframes ${kfJob.progress ? `${kfJob.progress.done}/${kfJob.progress.total}` : "…"}`}
          </span>
        ) : stale.size ? (
          <Badge kind="warn">{stale.size} scene(s) changed since their keyframes</Badge>
        ) : null}
        <button className="small" onClick={() => ctx.runJob("keyframes")} disabled={!!kfJob}>
          Render changed keyframes
        </button>
      </div>
      <div className="sb-strip">
        {resolved.scenes.map((s, i) => {
          const kf = detail.keyframes[s.id];
          const locked = !!detail.sceneApprovals[s.id];
          const inScene = frame >= s.startFrame && frame < s.endFrame;
          const v = kf ? Date.parse(kf.at) : 0;
          return (
            <div key={s.id} className={`sb-card ${sel === s.id ? "sel" : ""} ${locked ? "locked" : ""} ${inScene ? "playing" : ""}`} onClick={() => onSelect(s.id)}>
              <div className="sb-card-head">
                <span className="sb-n">{i + 1}</span>
                <span className="sb-id">{s.id}</span>
                {locked ? <span title="approved — locked" className="muted" style={{ display: "inline-flex" }}><Lock size={12} /></span> : null}
                {stale.has(s.id) && kf ? <span className="sb-stale" title="keyframes are older than the latest edit">●</span> : null}
                <span className="spacer" />
                <span className="muted small">{((s.endFrame - s.startFrame) / fps).toFixed(1)}s</span>
              </div>
              <div className="sb-frames">
                {[0, 1, 2].map((k) => (
                  <button
                    key={k}
                    className="sb-frame"
                    title={kf ? `${["beginning", "middle", "end"][k]} · frame ${kf.frames[k]} (${(kf.frames[k] / fps).toFixed(2)} s)` : "not rendered yet"}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelect(s.id, kf?.frames[k] ?? s.startFrame);
                    }}
                  >
                    {kf?.files[k] ? <img src={`/files/${ctx.id}/review/keyframes/${kf.files[k]}?v=${v}`} alt="" loading="lazy" /> : <span className="sb-none">{["A", "B", "C"][k]}</span>}
                  </button>
                ))}
              </div>
              <div className="sb-intent small">{s.intent ?? <span className="muted">no intent written</span>}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
