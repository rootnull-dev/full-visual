import React, { useState } from "react";
import { api, ago } from "./api";
import type { ProjectSummary } from "./model";
import { Field, Link, navigate, STAGE_LABEL, TextIn } from "./ui";

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

export const ProjectsHome: React.FC<{ projects: ProjectSummary[] | null; reload: () => void }> = ({ projects, reload }) => {
  const [title, setTitle] = useState("");
  const [id, setId] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dup, setDup] = useState<{ from: string; id: string; title: string } | null>(null);

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const p = await api<ProjectSummary>("POST", "/api/projects", { id: id || slug(title), title });
      reload();
      navigate(`/project/${p.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const duplicate = async () => {
    if (!dup) return;
    setBusy(true);
    setErr(null);
    try {
      const p = await api<ProjectSummary>("POST", `/api/projects/${dup.from}/duplicate`, { id: dup.id, title: dup.title });
      setDup(null);
      reload();
      navigate(`/project/${p.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Projects</h1>
          <p className="muted">Every project is a folder in <code>projects/</code>. Open one to resume where it left off.</p>
        </div>
      </header>
      <section className="card new-project">
        <h3>New reel</h3>
        <div className="row">
          <Field label="Title">
            <TextIn value={title} onChange={(v) => setTitle(v)} placeholder="How noise-canceling headphones work" />
          </Field>
          <Field label="Folder id" hint="lowercase, dashes">
            <TextIn value={id} onChange={(v) => setId(slug(v))} placeholder={slug(title) || "my-reel"} mono />
          </Field>
          <button className="primary" disabled={busy || !(id || slug(title))} onClick={create}>
            Create project
          </button>
        </div>
        {err ? <pre className="error-box">{err}</pre> : null}
      </section>
      {dup ? (
        <section className="card">
          <h3>Duplicate “{dup.from}”</h3>
          <p className="muted small">Copies the brief, research, script, voice, words, storyboard, scene code and assets. Renders, reviews and approvals are not copied.</p>
          <div className="row">
            <Field label="New title">
              <TextIn value={dup.title} onChange={(v) => setDup({ ...dup, title: v })} />
            </Field>
            <Field label="New folder id">
              <TextIn value={dup.id} onChange={(v) => setDup({ ...dup, id: slug(v) })} mono />
            </Field>
            <button className="primary" disabled={busy || !dup.id} onClick={duplicate}>
              Duplicate
            </button>
            <button onClick={() => setDup(null)}>Cancel</button>
          </div>
        </section>
      ) : null}
      <div className="project-grid">
        {(projects ?? []).map((p) => (
          <div key={p.id} className="project-card">
            <Link to={`/project/${p.id}`} className="pc-thumb">
              {p.thumb ? <img src={p.thumb} alt="" loading="lazy" /> : <div className="pc-noimg">{p.title.slice(0, 1)}</div>}
            </Link>
            <div className="pc-body">
              <Link to={`/project/${p.id}`} className="pc-title">
                {p.title}
              </Link>
              <div className="muted small mono">{p.id}</div>
              <div className="pc-stages">
                {p.stages.map((s) => (
                  <span key={s.stage} className={`pc-stage ${s.done ? "done" : s.stage === p.current ? "current" : ""}`} title={`${STAGE_LABEL[s.stage]}${s.done ? " ✓" : ""}`} />
                ))}
              </div>
              <div className="small muted">
                {STAGE_LABEL[p.current]} · {p.scenes} scenes{p.duration ? ` · ${p.duration.toFixed(1)} s` : ""} · {ago(p.updatedAt)}
              </div>
              {p.status && !p.status.done ? <div className="small live-line">● {p.status.step}</div> : null}
              <div className="pc-actions">
                <Link to={`/project/${p.id}`} className="btn small">
                  {p.hasFinal ? "Open" : "Resume"}
                </Link>
                <Link to={`/project/${p.id}/board`} className="btn small ghost" title="Live production board">
                  Board
                </Link>
                <button className="small" onClick={() => setDup({ from: p.id, id: `${p.id}-copy`, title: `${p.title} (copy)` })}>
                  Duplicate
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
