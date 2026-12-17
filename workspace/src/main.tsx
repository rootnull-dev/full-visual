import React, { useEffect, useState } from "react";
import { BookOpen, Clapperboard, FolderOpen, Gauge, Loader, Palette } from "lucide-react";
import { Link, MetaContext, STAGE_LABEL, usePath } from "./ui";
import { createRoot } from "react-dom/client";
import { api, useFetch, useLive, ago, type Job } from "./api";
import type { Meta, ProjectSummary } from "./model";
import { ProjectView } from "./ProjectView";
import { BrandsPage } from "./BrandsPage";
import { UsagePage } from "./UsagePage";
import { LibraryPage } from "./LibraryPage";
import { ProjectsHome } from "./ProjectsHome";
import { BoardPage } from "./BoardPage";


function App() {
  const path = usePath();
  const meta = useFetch<Meta>("/api/meta");
  const projects = useFetch<ProjectSummary[]>("/api/projects");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [build, setBuild] = useState<Meta["build"] | null>(null);
  useEffect(() => {
    api<Job[]>("GET", "/api/jobs").then(setJobs);
  }, []);
  useEffect(() => {
    if (meta.data) setBuild(meta.data.build);
  }, [meta.data]);
  useLive((ev) => {
    if (ev.type === "job") setJobs((js) => [...js.filter((j) => j.id !== ev.job.id), ev.job].slice(-50));
    if (ev.type === "files" || ev.type === "status") projects.reload();
    if (ev.type === "bundle") setBuild(ev);
    if (ev.type === "brands") meta.reload();
  });
  const m = /^\/project\/([a-z0-9-]+)/.exec(path);
  const running = jobs.find((j) => j.status === "running");
  const queued = jobs.filter((j) => j.status === "queued").length;

  const board = /^\/project\/([a-z0-9-]+)\/board/.exec(path);
  if (board) return <MetaContext.Provider value={meta.data}><BoardPage key={board[1]} id={board[1]} /></MetaContext.Provider>;

  return (
    <MetaContext.Provider value={meta.data}>
      <div className="app">
        <aside className="sidebar">
          <Link to="/" className="brand">
            <span className="logo"><Clapperboard size={14} strokeWidth={2} /></span>
            <span>
              Full Visual <b>Studio</b>
            </span>
          </Link>
          <nav className="nav">
            <Link to="/" className={path === "/" ? "active" : ""}>
              <FolderOpen size={16} /> Projects
            </Link>
            <Link to="/brands" className={path.startsWith("/brands") ? "active" : ""}>
              <Palette size={16} /> Brands
            </Link>
            <Link to="/library" className={path.startsWith("/library") ? "active" : ""}>
              <BookOpen size={16} /> Library
            </Link>
            <Link to="/usage" className={path.startsWith("/usage") ? "active" : ""}>
              <Gauge size={16} /> Resources
            </Link>
          </nav>
          <div className="side-title">Projects</div>
          <div className="side-projects">
            {(projects.data ?? []).map((p) => (
              <Link key={p.id} to={`/project/${p.id}`} className={`side-project ${m?.[1] === p.id ? "active" : ""}`} title={p.id}>
                <div className="sp-title">{p.title}</div>
                <div className="sp-meta">
                  <span className={`dot ${p.status && !p.status.done ? "live" : ""}`} />
                  {STAGE_LABEL[p.current] ?? p.current} · {ago(p.updatedAt)}
                </div>
              </Link>
            ))}
          </div>
          <div className="side-foot">
            {running ? (
              <div className="side-job">
                <div className="sj-label">
                  <Loader size={12} /> {running.label} <span className="muted">· {running.project}</span>
                </div>
                {running.progress ? <div className="bar"><i style={{ width: `${(100 * running.progress.done) / Math.max(1, running.progress.total)}%` }} /></div> : <div className="bar indeterminate"><i /></div>}
                {queued ? <div className="muted small">{queued} queued</div> : null}
              </div>
            ) : (
              <div className="muted small">No job running</div>
            )}
            <div className={`small ${build?.ok === false ? "err" : "muted"}`} title={build?.errors.join("\n")}>
              UI build {build ? (build.ok ? `ok · ${build.ms} ms` : "failed") : "…"}
            </div>
          </div>
        </aside>
        <main className="main">
          {meta.error ? <div className="banner err">Server unreachable: {meta.error}</div> : null}
          {m ? (
            <ProjectView key={m[1]} id={m[1]} jobs={jobs} onChanged={projects.reload} />
          ) : path.startsWith("/brands") ? (
            <BrandsPage />
          ) : path.startsWith("/library") ? (
            <LibraryPage />
          ) : path.startsWith("/usage") ? (
            <UsagePage />
          ) : (
            <ProjectsHome projects={projects.data} reload={projects.reload} />
          )}
        </main>
      </div>
    </MetaContext.Provider>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
