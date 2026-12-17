import React, { useMemo, useState } from "react";
import { Player } from "@remotion/player";
import { api, useFetch, useLive } from "./api";
import { Badge, Empty, Field, Select, Tabs, TextIn } from "./ui";
import { DEMO_FRAMES, TECHNIQUE_DEMOS, TechniqueGallery } from "../../src/compositions/TechniqueGallery";
import type { ProjectSummary } from "./model";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Technique = {
  id: string;
  name: string;
  category: string;
  description: string;
  howItWorks: string;
  whenToUse: string;
  status: string;
  existing: string[];
  plan: string;
  usage?: string;
  refs: Array<{ slug: string; title?: string; times: number[] }>;
};
type RefEntry = { slug: string; title?: string; duration: number; status: string; extract: { cuts: number; changes: number; transcriptWords: number | null } };
type Lesson = { id: number; text: string; scope: "universal" | "project"; project?: string; source: string; tags: string[]; at: string; retired?: boolean };
type Library = { references: RefEntry[]; techniques: Technique[]; rules: string; lessons: Lesson[] };

const STATUS_KIND: Record<string, "ok" | "warn" | "err" | "info"> = { have: "ok", partial: "warn", missing: "err", "needs-tool": "info" };
export const demoFor = (techniqueId: string) => TECHNIQUE_DEMOS.find((d) => d.techniques.includes(techniqueId));

/** Live Remotion preview of a technique demo (no MP4 render). */
export const TechniqueDemo: React.FC<{ demo: string; width?: number }> = ({ demo, width = 260 }) => (
  <Player
    key={demo}
    component={TechniqueGallery as unknown as React.FC<Record<string, unknown>>}
    inputProps={{ demo }}
    durationInFrames={DEMO_FRAMES}
    fps={30}
    compositionWidth={1080}
    compositionHeight={1920}
    style={{ width, height: (width * 16) / 9, borderRadius: 12, overflow: "hidden", background: "#000" }}
    autoPlay
    loop
    controls
    acknowledgeRemotionLicense
  />
);

/** Reference library: technique browser (with live demos), analysed references, design rules, lessons. */
export const LibraryPage: React.FC = () => {
  const lib = useFetch<Library>("/api/library");
  useLive((e) => e.type === "library" && lib.reload());
  const [tab, setTab] = useState("techniques");
  const [focusTech, setFocusTech] = useState<string | null>(null);
  const [focusRef, setFocusRef] = useState<string | null>(null);
  const d = lib.data;
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const t of d?.techniques ?? []) c[t.status] = (c[t.status] ?? 0) + 1;
    return c;
  }, [d]);
  return (
    <div className="page library">
      <header className="page-head">
        <div>
          <h1>Reference library</h1>
          <p className="muted">
            Techniques learned from {d?.references.length ?? "…"} analysed reference videos. Agents retrieve from here (<code>fv ref-search</code>) instead of re-analysing.{" "}
            {d ? (
              <>
                <Badge kind="ok">{counts.have ?? 0} have</Badge> <Badge kind="warn">{counts.partial ?? 0} partial</Badge> <Badge kind="err">{counts.missing ?? 0} missing</Badge> <Badge kind="info">{counts["needs-tool"] ?? 0} need a tool</Badge>
              </>
            ) : null}
          </p>
        </div>
      </header>
      <Tabs
        tabs={[
          { id: "techniques", label: `Techniques (${d?.techniques.length ?? 0})` },
          { id: "demos", label: `Live demos (${TECHNIQUE_DEMOS.length})` },
          { id: "references", label: `References (${d?.references.length ?? 0})` },
          { id: "rules", label: "Design rules" },
          { id: "lessons", label: `Lessons (${d?.lessons.filter((l) => !l.retired).length ?? 0})` },
          { id: "assets", label: "3D assets" },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === "assets" ? (
        <AssetBrowser />
      ) : !d ? (
        <Empty>{lib.error ?? "Loading…"}</Empty>
      ) : tab === "techniques" ? (
        <TechniqueBrowser list={d.techniques} focus={focusTech} setFocus={setFocusTech} openRef={(s) => { setFocusRef(s); setTab("references"); }} />
      ) : tab === "demos" ? (
        <div className="demo-grid">
          {TECHNIQUE_DEMOS.map((x) => (
            <div key={x.id} className="card demo-card">
              <TechniqueDemo demo={x.id} width={220} />
              <b>{x.title}</b>
              <div className="chips">
                {x.techniques.map((t) => (
                  <button key={t} className="chip link" onClick={() => { setFocusTech(t); setTab("techniques"); }}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : tab === "references" ? (
        <ReferenceBrowser refs={d.references} focus={focusRef} setFocus={setFocusRef} openTech={(t) => { setFocusTech(t); setTab("techniques"); }} />
      ) : tab === "rules" ? (
        <div className="card md">
          <Markdown text={d.rules} />
        </div>
      ) : (
        <LessonsPanel lessons={d.lessons} />
      )}
    </div>
  );
};

const TechniqueBrowser: React.FC<{ list: Technique[]; focus: string | null; setFocus: (id: string) => void; openRef: (slug: string) => void }> = ({ list, focus, setFocus, openRef }) => {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [status, setStatus] = useState("");
  const cats = [...new Set(list.map((t) => t.category))].sort();
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = list.filter(
    (t) =>
      (!cat || t.category === cat) &&
      (!status || t.status === status) &&
      terms.every((w) => `${t.id} ${t.name} ${t.category} ${t.description} ${t.whenToUse}`.toLowerCase().includes(w)),
  );
  const sel = list.find((t) => t.id === focus) ?? shown[0];
  const demo = sel ? demoFor(sel.id) : undefined;
  return (
    <div className="lib-layout">
      <aside className="card lib-list">
        <TextIn value={q} onChange={setQ} placeholder="search: exploded, camera, counter…" />
        <div className="row tight">
          <Select value={cat} options={cats} empty="all categories" onChange={setCat} />
          <Select value={status} options={["have", "partial", "missing", "needs-tool"]} empty="any status" onChange={setStatus} />
        </div>
        <div className="small muted">{shown.length} shown</div>
        <div className="lib-items">
          {shown.map((t) => (
            <button key={t.id} className={`lib-item ${sel?.id === t.id ? "sel" : ""}`} onClick={() => setFocus(t.id)}>
              <span className={`sdot ${t.status}`} />
              <span className="li-name">{t.name}</span>
              <span className="muted small">
                {t.category} · {t.refs.length}×{demoFor(t.id) ? " · demo" : ""}
              </span>
            </button>
          ))}
        </div>
      </aside>
      {sel ? (
        <div className="card lib-detail">
          <div className="row between">
            <div>
              <h2>{sel.name}</h2>
              <div className="row tight">
                <code>{sel.id}</code> <Badge>{sel.category}</Badge> <Badge kind={STATUS_KIND[sel.status] ?? "muted"}>{sel.status}</Badge>
              </div>
            </div>
          </div>
          <div className="lib-cols">
            <div className="lib-text">
              <p>{sel.description}</p>
              <h4>How it works</h4>
              <p>{sel.howItWorks}</p>
              <h4>When to use</h4>
              <p>{sel.whenToUse}</p>
              <h4>{sel.usage ? "Use in a scene" : "Build plan"}</h4>
              {sel.usage ? <pre className="code">{sel.usage}</pre> : <p>{sel.plan}</p>}
              {sel.existing.length ? <p className="small muted">Engine: {sel.existing.join(", ")}</p> : null}
              <h4>Seen in</h4>
              {sel.refs.map((r) => (
                <div key={r.slug} className="small">
                  <button className="link" onClick={() => openRef(r.slug)}>
                    {r.title ?? r.slug}
                  </button>{" "}
                  <span className="muted">{r.times.length ? `@ ${r.times.slice(0, 6).join(", ")} s` : ""}</span>
                </div>
              ))}
            </div>
            <div className="lib-demo">{demo ? <TechniqueDemo demo={demo.id} /> : <Empty>No live demo — {sel.status === "have" ? "covered by existing components" : "not built yet"}</Empty>}</div>
          </div>
        </div>
      ) : (
        <Empty>No techniques match.</Empty>
      )}
    </div>
  );
};

const ReferenceBrowser: React.FC<{ refs: RefEntry[]; focus: string | null; setFocus: (s: string) => void; openTech: (id: string) => void }> = ({ refs, focus, setFocus, openTech }) => {
  const sel = focus ?? refs[0]?.slug ?? null;
  const detail = useFetch<{ analysis: any; sheets: string[] }>(sel ? `/api/library/${sel}` : null, [sel]);
  const a = detail.data?.analysis;
  return (
    <div className="lib-layout">
      <aside className="card lib-list">
        {refs.map((r) => (
          <button key={r.slug} className={`lib-item ${sel === r.slug ? "sel" : ""}`} onClick={() => setFocus(r.slug)}>
            <span className={`sdot ${r.status === "analyzed" ? "have" : "partial"}`} />
            <span className="li-name">{r.title ?? r.slug}</span>
            <span className="muted small">
              {r.duration.toFixed(0)} s · {r.extract.changes} motion peaks · {r.extract.cuts} cuts
            </span>
          </button>
        ))}
        <p className="small muted">Add videos: put them in a folder and run <code>fv ref-ingest &lt;folder&gt;</code>, then follow the fv-reference-learning skill. Unchanged files are skipped.</p>
      </aside>
      <div className="card lib-detail">
        {!a ? (
          <Empty>{detail.error ?? "Loading…"}</Empty>
        ) : (
          <>
            <h2>{a.title}</h2>
            <p className="muted">
              <code>{a.slug}</code> · {a.duration} s · {a.topic}
            </p>
            <div className="stat-row">
              {Object.entries(a.measured ?? {}).map(([k, v]) => (
                <div key={k} className="stat">
                  <b>{String(v ?? "–")}</b>
                  <span>{k}</span>
                </div>
              ))}
            </div>
            <h4>Beats</h4>
            <table className="tbl">
              <tbody>
                {(a.structure?.beats ?? []).map((b: any, i: number) => (
                  <tr key={i}>
                    <td className="mono small">
                      {b.start}–{b.end}s
                    </td>
                    <td>
                      <Badge>{b.role}</Badge>
                    </td>
                    <td>{b.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h4>Scenes</h4>
            <table className="tbl">
              <tbody>
                {(a.scenes ?? []).map((s: any, i: number) => (
                  <tr key={i}>
                    <td className="mono small">
                      {s.start}–{s.end}s
                    </td>
                    <td>
                      {s.visual}
                      <div className="chips">
                        {(s.techniques ?? []).map((t: string) => (
                          <button key={t} className="chip link" onClick={() => openTech(t)}>
                            {t}
                          </button>
                        ))}
                      </div>
                    </td>
                    <td className="small muted">{s.camera}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h4>Lessons</h4>
            <ul>
              {(a.lessons ?? []).map((l: string, i: number) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
            {detail.data?.sheets.length ? (
              <>
                <h4>Frame sheets <span className="small muted">(local analysis input — never used in outputs)</span></h4>
                <div className="sheets">
                  {detail.data.sheets.map((s) => (
                    <img key={s} src={s} alt="" loading="lazy" />
                  ))}
                </div>
              </>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
};

const LessonsPanel: React.FC<{ lessons: Lesson[] }> = ({ lessons }) => {
  const projects = useFetch<ProjectSummary[]>("/api/projects");
  const [text, setText] = useState("");
  const [scope, setScope] = useState<"universal" | "project">("universal");
  const [project, setProject] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const active = lessons.filter((l) => !l.retired);
  const add = async () => {
    try {
      await api("POST", "/api/lessons", { text, scope, project: scope === "project" ? project : undefined });
      setText("");
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="lib-layout">
      <div className="card">
        <h3>Add feedback as a lesson</h3>
        <p className="small muted">Universal = a house rule for every video. Project = only for that video (kept so it is not mistaken for a house rule). Agents read these with <code>fv lesson list --project &lt;id&gt;</code>.</p>
        <Field label="Lesson">
          <TextIn value={text} onChange={setText} placeholder="e.g. keep the presenter out of the hook" />
        </Field>
        <div className="row tight">
          <Select value={scope} options={["universal", "project"]} onChange={(v) => setScope(v as "universal" | "project")} />
          {scope === "project" ? <Select value={project} options={(projects.data ?? []).map((p) => p.id)} empty="choose project" onChange={setProject} /> : null}
          <button className="primary" disabled={!text.trim() || (scope === "project" && !project)} onClick={add}>
            Save lesson
          </button>
        </div>
        {err ? <div className="err small">{err}</div> : null}
      </div>
      <div className="card">
        {active.length ? (
          ["universal", "project"].map((sc) => (
            <div key={sc}>
              <h4>{sc === "universal" ? "Universal" : "Project-specific"}</h4>
              {active
                .filter((l) => l.scope === sc)
                .map((l) => (
                  <div key={l.id} className="lesson row between">
                    <span>
                      {l.project ? <Badge>{l.project}</Badge> : null} {l.text} <span className="small muted">#{l.id} · {l.source}</span>
                    </span>
                    <button className="small" onClick={() => api("DELETE", `/api/lessons/${l.id}`)}>
                      retire
                    </button>
                  </div>
                ))}
            </div>
          ))
        ) : (
          <Empty>No lessons yet. Feedback you give on a video becomes a lesson here.</Empty>
        )}
      </div>
    </div>
  );
};

/** Minimal markdown for the design-rules document (headings, lists, tables, bold, code). */
const inline = (s: string) =>
  s.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g).map((p, i) =>
    p.startsWith("`") ? <code key={i}>{p.slice(1, -1)}</code> : p.startsWith("**") ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith("*") && p.length > 2 ? <i key={i}>{p.slice(1, -1)}</i> : <React.Fragment key={i}>{p}</React.Fragment>,
  );
export const Markdown: React.FC<{ text: string }> = ({ text }) => {
  const out: React.ReactNode[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        if (!/^\|[\s|:-]+\|$/.test(lines[i])) rows.push(lines[i].slice(1, -1).split("|").map((c) => c.trim()));
        i++;
      }
      i--;
      out.push(
        <table key={i} className="tbl">
          <thead>
            <tr>{rows[0]?.map((c, k) => <th key={k}>{inline(c)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.slice(1).map((r, k) => (
              <tr key={k}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>
            ))}
          </tbody>
        </table>,
      );
    } else if (/^#{1,4} /.test(l)) {
      const n = l.indexOf(" ");
      out.push(React.createElement(`h${Math.min(4, n + 1)}`, { key: i }, inline(l.slice(n + 1))));
    } else if (/^\s*(\d+\.|-) /.test(l)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*(\d+\.|-) /.test(lines[i])) {
        let item = lines[i].replace(/^\s*(\d+\.|-) /, "");
        while (i + 1 < lines.length && /^ {3,}\S/.test(lines[i + 1])) item += " " + lines[++i].trim();
        items.push(item);
        i++;
      }
      i--;
      out.push(<ul key={i}>{items.map((x, k) => <li key={k}>{inline(x)}</li>)}</ul>);
    } else if (l.trim()) out.push(<p key={i}>{inline(l)}</p>);
  }
  return <>{out}</>;
};

type AssetCard = {
  id: string;
  kind: string;
  title: string;
  tags: string[];
  thumbUrl: string | null;
  license: { id: string; attribution?: string };
  licenseVerdict: { commercial: boolean; modify: boolean; attribution: boolean; review: boolean; note: string };
  source: { provider: string; url?: string; authors: string[] };
  parts: Array<{ name: string }>;
  materials: string[];
  animations: Array<{ preset: string; project: string; scene: string; status: string }>;
};
const PROVIDER_LABEL: Record<string, string> = { polyhaven: "Poly Haven", sketchfab: "Sketchfab", simready: "NVIDIA SimReady", iconify: "Iconify", svgrepo: "SVG Repo", local: "Local", procedural: "Procedural", generated: "Generated (paid)" };

/** Permanent 3D/asset library (assets/library): thumbnails, licences, parts, approved animations. Read-only here; the
 *  agent adds assets with `fv asset fetch|add` and approves animations with `fv asset approve`. */
const AssetBrowser: React.FC = () => {
  const [q, setQ] = useState("");
  const res = useFetch<{ assets: AssetCard[] }>(`/api/assets${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`, [q]);
  return (
    <div>
      <p className="muted">
        Searchable asset library used by the asset router (<code>fv asset route</code>): local → licensed (Poly Haven, CC0) → customise → procedural →
        AI generation (paid, approval only). Assets from Poly Haven are credited to Poly Haven.
      </p>
      <Field label="Search">
        <TextIn value={q} onChange={setQ} placeholder="walkman, studio, speaker…" />
      </Field>
      {!res.data ? (
        <Empty>{res.error ?? "Loading…"}</Empty>
      ) : !res.data.assets.length ? (
        <Empty>No assets match.</Empty>
      ) : (
        <div className="demo-grid">
          {res.data.assets.map((a) => (
            <div key={a.id} className="card demo-card">
              {a.thumbUrl ? <img src={a.thumbUrl} alt={a.title} style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8 }} /> : <Empty>no thumbnail</Empty>}
              <b>{a.title}</b>
              <div className="chips">
                <Badge kind="info">{a.kind}</Badge>
                <Badge kind={a.licenseVerdict.commercial && !a.licenseVerdict.review ? "ok" : "warn"}>{a.license.id}</Badge>
                <span className="muted">{a.source.url ? <a href={a.source.url} target="_blank" rel="noreferrer">{PROVIDER_LABEL[a.source.provider] ?? a.source.provider}</a> : PROVIDER_LABEL[a.source.provider] ?? a.source.provider}</span>
              </div>
              <div className="muted" style={{ fontSize: 12 }}>{a.tags.slice(0, 8).join(" · ")}</div>
              {a.parts.length ? <div className="muted" style={{ fontSize: 12 }}>{a.parts.length} parts · {a.materials.length} materials</div> : null}
              {a.animations.map((x) => (
                <div key={`${x.project}-${x.scene}-${x.preset}`} style={{ fontSize: 12 }}>
                  <Badge kind={x.status === "approved" ? "ok" : "info"}>{x.status}</Badge> {x.preset} · {x.project}/{x.scene}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
