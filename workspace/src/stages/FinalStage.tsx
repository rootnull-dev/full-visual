import React, { useState } from "react";
import { api, ago } from "../api";
import type { Ctx } from "../ProjectView";
import { ApprovalBadge, Badge, Empty, Progress, sentence } from "../ui";

export const FinalStage: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const { detail } = ctx;
  const ap = detail.approvals;
  const ready = ap.voice.state === "approved" && ap.storyboard.state === "approved" && ap.preview.state === "approved";
  const jobs = ctx.jobs.filter((j) => j.project === ctx.id).slice().reverse();
  const [open, setOpen] = useState<string | null>(null);
  const final = detail.renders.find((r) => r.file === `${ctx.id}-final.mp4`);
  const finalStage = detail.pipeline.stages.find((s) => s.stage === "final");

  return (
    <div className="stage-page">
      <div className="stage-main">
        <div className="card">
          <h3>
            Final render {finalStage?.done ? <Badge kind="ok">up to date · QA passed</Badge> : finalStage?.note ? <Badge kind="warn">{finalStage.note}</Badge> : null}
          </h3>
          <div className="gate-list">
            {(["voice", "storyboard", "preview"] as const).map((k) => (
              <div key={k} className="gate">
                <span className="ap-k">{sentence(k)}</span> <ApprovalBadge state={ap[k]} />
              </div>
            ))}
          </div>
          <div className="row">
            <button className="primary" disabled={!ready} onClick={() => ctx.runJob("render", { quality: "final" })} title={ready ? "" : "approve voice, storyboard and preview first"}>
              Render final (1080×1920, mastered audio, QA)
            </button>
            <button onClick={() => ctx.runJob("render", { quality: "draft" })}>Draft render</button>
            <button onClick={() => ctx.runJob("qa")} disabled={!final}>
              Re-run QA
            </button>
            <button onClick={() => ctx.runJob("srt")}>Export SRT</button>
          </div>
          {!ready ? <p className="small muted">The final render is gated behind the voice, storyboard and preview approvals (local rendering costs no credits, but it is the expensive step).</p> : null}
        </div>

        {final ? (
          <div className="card final-video">
            <video src={`${final.url}?v=${Date.parse(final.mtime)}`} controls playsInline />
            <div className="small muted">
              {final.file} · {(final.size / 1e6).toFixed(1)} MB · rendered {ago(final.mtime)}
            </div>
          </div>
        ) : null}

        {detail.qa ? (
          <div className="card">
            <h3>
              QA report {detail.qa.summary ? <Badge kind={detail.qa.summary.fails ? "err" : detail.qa.summary.warns ? "warn" : "ok"}>{detail.qa.summary.fails} fail · {detail.qa.summary.warns} warn</Badge> : null}
              <span className="muted small"> {detail.qa.video} · {ago(detail.qa.checkedAt)}</span>
            </h3>
            <table className="qa">
              <tbody>
                {(detail.qa.checks ?? []).map((c) => (
                  <tr key={c.name} className={c.status}>
                    <td>
                      <Badge kind={c.status === "pass" ? "ok" : c.status === "warn" ? "warn" : c.status === "fail" ? "err" : "muted"}>{c.status}</Badge>
                    </td>
                    <td className="mono small">{c.name}</td>
                    <td className="small">{c.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
      <aside className="stage-side">
        <div className="card">
          <h3>Renders</h3>
          {detail.renders.length ? (
            detail.renders.map((r) => (
              <div key={r.file} className="render-row">
                <a href={r.url} target="_blank" rel="noreferrer" className="mono small">
                  {r.file}
                </a>
                <span className="muted small">
                  {(r.size / 1e6).toFixed(1)} MB · {ago(r.mtime)}
                </span>
              </div>
            ))
          ) : (
            <Empty>No renders yet.</Empty>
          )}
        </div>
        <div className="card">
          <h3>Jobs</h3>
          {jobs.length ? null : <Empty>No jobs this session.</Empty>}
          {jobs.map((j) => (
            <div key={j.id} className={`job ${j.status}`}>
              <div className="row">
                <b className="small">{j.label}</b>
                <Badge kind={j.status === "done" ? "ok" : j.status === "failed" ? "err" : j.status === "running" ? "info" : "muted"}>{j.status}</Badge>
                <span className="spacer" />
                {j.status === "running" || j.status === "queued" ? (
                  <button className="link small" onClick={() => api("DELETE", `/api/jobs/${j.id}`)}>
                    cancel
                  </button>
                ) : null}
                <button className="link small" onClick={() => setOpen(open === j.id ? null : j.id)}>
                  log
                </button>
              </div>
              {j.status === "running" && j.progress ? <Progress done={j.progress.done} total={j.progress.total} /> : null}
              {open === j.id ? <pre className="log">{j.log.join("\n") || "(no output yet)"}</pre> : null}
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
};
