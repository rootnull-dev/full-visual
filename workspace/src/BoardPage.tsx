/**
 * Production board — the "OS" view of one reel. An assembly line of twelve stations (brief → post), a large NOW panel
 * that follows whatever is being worked on (or the station you pin), the real artefacts of every station, and a live
 * activity feed from the status log. Read-only; updates over the workspace event stream.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Activity, ArrowLeft, Check, Clock, Code, ExternalLink, FileText, Film, Flame, Hand, Images, LayoutList, Loader, Magnet, Mic, PenLine, Pin, PinOff, Search, Send, ShieldCheck } from "lucide-react";
import { api, ago, useLive, type Status } from "./api";
import { Link } from "./ui";

type StationState = "done" | "active" | "waiting" | "next" | "todo" | "skipped";
type Station = { id: string; label: string; hint: string; state: StationState; summary: string; at?: string; data: any };
type Board = { id: string; title: string; status: Status | null; live: string | null; startedAt?: string; doneCount: number; stations: Station[]; activity: Array<Status & { station: string | null }> };

const ICON: Record<string, React.FC<{ size?: number }>> = {
  brief: FileText, viral: Flame, research: Search, hooks: Magnet, script: PenLine, voice: Mic, storyboard: LayoutList, scenes: Code, stills: Images, render: Film, qa: ShieldCheck, post: Send,
};
const STATE_LABEL: Record<StationState, string> = { done: "done", active: "working", waiting: "needs you", next: "up next", todo: "", skipped: "skipped" };

function useBoard(id: string) {
  const [b, setB] = useState<Board | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const load = useCallback(() => {
    api<Board>("GET", `/api/projects/${id}/board`).then((x) => { setB(x); setErr(null); }, (e) => setErr((e as Error).message));
  }, [id]);
  useEffect(load, [load]);
  useLive((ev) => {
    if ((ev.type === "files" || ev.type === "status" || ev.type === "stills") && ev.project === id) {
      if (t.current) clearTimeout(t.current);
      t.current = setTimeout(load, ev.type === "status" ? 60 : 250);
    }
  });
  return { b, err };
}

/** ticking clock so "elapsed" and "x ago" stay current */
function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now());
  useEffect(() => {
    const i = setInterval(() => setN(Date.now()), ms);
    return () => clearInterval(i);
  }, [ms]);
  return n;
}
const dur = (s: number) => (s < 3600 ? `${Math.floor(s / 60)}m ${String(Math.floor(s % 60)).padStart(2, "0")}s` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`);

export const BoardPage: React.FC<{ id: string }> = ({ id }) => {
  const { b, err } = useBoard(id);
  const now = useNow();
  const [pinned, setPinned] = useState<string | null>(null);
  const focusId = pinned ?? b?.live ?? b?.stations.find((s) => s.state === "waiting" || s.state === "next")?.id ?? b?.stations.filter((s) => s.state === "done").slice(-1)[0]?.id ?? "brief";
  const focus = b?.stations.find((s) => s.id === focusId) ?? null;
  const lineRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    lineRef.current?.querySelector(`[data-st="${focusId}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [focusId]);

  if (err && !b) return <div className="board"><div className="banner err">{err}</div></div>;
  if (!b) return <div className="board"><div className="muted" style={{ padding: 40 }}>Loading board…</div></div>;
  const st = b.status;
  const working = !!(st && !st.done && b.live); // the server drops statuses idle for 2 h
  const pct = st?.progress ? (100 * st.progress.done) / Math.max(1, st.progress.total) : null;
  const doneIdx = b.stations.reduce((n, s, i) => (s.state === "done" ? i : n), -1);

  return (
    <div className="board">
      {/* ── top bar */}
      <header className="bd-top">
        <Link to={`/project/${id}`} className="bd-back" title="Back to the workspace"><ArrowLeft size={16} /></Link>
        <div className={`bd-live ${working ? "on" : ""}`}><i />{working ? "LIVE" : "IDLE"}</div>
        <div className="bd-title">
          <div className="bd-name">{b.title}</div>
          <div className="bd-step">
            {st ? <>{working ? <Loader size={13} className="spin" /> : st.done ? <Check size={13} /> : <Clock size={13} />} {st.step}{st.scene ? <span className="muted"> · {st.scene}</span> : null} <span className="muted">· {ago(st.updatedAt)}</span></> : <span className="muted">no activity yet</span>}
          </div>
          {pct !== null && working ? <div className="bd-bar"><i style={{ width: `${pct}%` }} /></div> : null}
        </div>
        <div className="bd-stats">
          <div><b>{b.doneCount}</b>/{b.stations.length}<span>stations</span></div>
          {b.startedAt ? <div><Clock size={13} /> <b>{dur((now - Date.parse(b.startedAt)) / 1000)}</b><span>since start</span></div> : null}
        </div>
      </header>

      {/* ── assembly line */}
      <div className="bd-line" ref={lineRef}>
        <div className="bd-rail"><i style={{ width: `${(Math.max(0, doneIdx) / (b.stations.length - 1)) * 100}%` }} /></div>
        {b.stations.map((s, i) => {
          const Icon = ICON[s.id] ?? Activity;
          return (
            <button key={s.id} data-st={s.id} className={`bd-node ${s.state} ${s.id === focusId ? "focus" : ""}`} onClick={() => setPinned(pinned === s.id ? null : s.id)} title={s.hint}>
              <span className="bd-dot">{s.state === "done" ? <Check size={16} /> : s.state === "active" ? <Loader size={16} className="spin" /> : s.state === "waiting" ? <Hand size={15} /> : <Icon size={15} />}</span>
              <span className="bd-num">{String(i + 1).padStart(2, "0")}</span>
              <span className="bd-lbl">{s.label}</span>
              <span className="bd-sum">{STATE_LABEL[s.state] ? <em>{STATE_LABEL[s.state]}</em> : null}{s.summary}</span>
            </button>
          );
        })}
      </div>

      <div className="bd-body">
        {/* ── NOW */}
        <section className="bd-now">
          {focus ? (
            <>
              <div className="bd-now-head">
                <span className={`bd-chip ${focus.state}`}>{focus.state === "active" ? "NOW" : (STATE_LABEL[focus.state] || "station").toUpperCase()}</span>
                <h2>{focus.label}</h2>
                <span className="muted">{focus.hint}</span>
                <span className="grow" />
                {focus.at ? <span className="muted small">updated {ago(focus.at)}</span> : null}
                <button className="bd-pin" onClick={() => setPinned(pinned ? null : focus.id)} title={pinned ? "Follow the live step again" : "Keep this station open"}>
                  {pinned ? <><PinOff size={13} /> follow live</> : <><Pin size={13} /> pin</>}
                </button>
              </div>
              <div className="bd-now-body"><StationView s={focus} live={working && focus.id === b.live ? st : null} /></div>
            </>
          ) : null}
        </section>

        {/* ── activity */}
        <aside className="bd-feed">
          <div className="bd-feed-head"><Activity size={14} /> Activity</div>
          <div className="bd-feed-list">
            {b.activity.length ? b.activity.map((a, i) => {
              const Icon = (a.station && ICON[a.station]) || Activity;
              return (
                <div key={i} className={`bd-ev ${a.done ? "done" : ""} ${i === 0 && working ? "now" : ""}`} onClick={() => a.station && setPinned(a.station)}>
                  <span className="bd-ev-ic"><Icon size={13} /></span>
                  <div className="bd-ev-txt">
                    <div>{a.step}{a.progress ? <span className="muted"> · {a.progress.done}/{a.progress.total}</span> : null}</div>
                    <div className="muted small">{a.actor}{a.scene ? ` · ${a.scene}` : ""} · {ago(a.updatedAt)}</div>
                  </div>
                </div>
              );
            }) : <div className="muted small" style={{ padding: 16 }}>Nothing logged yet. Every <code>fv</code> step and agent status shows up here.</div>}
          </div>
        </aside>
      </div>

      {/* ── all stations */}
      <div className="bd-cards">
        {b.stations.map((s) => {
          const Icon = ICON[s.id] ?? Activity;
          return (
            <button key={s.id} className={`bd-card ${s.state} ${s.id === focusId ? "focus" : ""}`} onClick={() => setPinned(s.id)}>
              <div className="bd-card-h"><Icon size={14} /> {s.label}<span className="grow" />{s.state === "done" ? <Check size={14} className="ok" /> : s.state === "active" ? <Loader size={14} className="spin" /> : null}</div>
              <div className="bd-card-s">{s.summary}</div>
              <CardThumb s={s} />
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* tiny preview on each card */
const CardThumb: React.FC<{ s: Station }> = ({ s }) => {
  const d = s.data;
  if (s.id === "stills" && d.stills?.length) return <div className="bd-thumbs">{d.stills.slice(-4).map((x: any) => <img key={x.url} src={x.url} />)}</div>;
  if (s.id === "post" && d.cover) return <div className="bd-thumbs"><img src={d.cover} /></div>;
  if (s.id === "hooks" && d.hooks?.length) {
    const h = d.hooks.find((x: any) => x.id === d.selected) ?? d.hooks[0];
    return <div className="bd-card-q">“{h.text}”</div>;
  }
  if (s.id === "qa" && d.summary) return <div className={`bd-card-q ${d.summary.fails ? "err" : "ok"}`}>{d.summary.fails ? "fails to fix" : "ready to post"}</div>;
  return null;
};

/* the big NOW view, one layout per station */
const StationView: React.FC<{ s: Station; live: Status | null }> = ({ s, live }) => {
  const d = s.data;
  switch (s.id) {
    case "brief":
      return (
        <div className="bd-kv">
          {d.title ? <div className="bd-big">{d.title.replace(/^Brief\s+[—-]\s+/, "")}</div> : null}
          {Object.entries(d.fields as Record<string, string>).map(([k, v]) => (
            <div key={k} className="bd-kv-row"><span>{k}</span><div>{v}</div></div>
          ))}
          {!Object.keys(d.fields).length ? <Empty text="The brief appears here once the intake is answered." /> : null}
        </div>
      );
    case "viral":
      return d.rows.length ? (
        <table className="bd-table"><thead><tr>{d.head.map((h: string) => <th key={h}>{h}</th>)}</tr></thead><tbody>{d.rows.map((r: string[], i: number) => <tr key={i}>{r.map((c, j) => <td key={j}>{/^https?:\/\//.test(c) ? <a href={c} target="_blank" rel="noreferrer">{c.replace(/^https?:\/\/(www\.)?/, "").slice(0, 34)} <ExternalLink size={11} /></a> : c}</td>)}</tr>)}</tbody></table>
      ) : <Empty text="Viral references (fv viral) land here with their view counts." />;
    case "research":
      return (
        <div>
          <div className="bd-metrics"><Metric n={d.sources.length} l="sources" /><Metric n={d.claims} l="claims checked" /></div>
          <div className="bd-list">{d.sources.map((x: any) => <a key={x.id} href={x.url} target="_blank" rel="noreferrer" className="bd-li"><b>{x.id}</b> {x.title}<span className="muted"> · {x.publisher}</span> <ExternalLink size={11} /></a>)}</div>
        </div>
      );
    case "hooks":
      return d.hooks.length ? (
        <div className="bd-hooks">
          {[...d.hooks].sort((a: any, b: any) => (b.score ?? 0) - (a.score ?? 0)).map((h: any) => (
            <div key={h.id} className={`bd-hook ${h.id === d.selected ? "sel" : ""}`}>
              <div className="bd-hook-score"><i style={{ width: `${h.score ?? 0}%` }} /><span>{(h.score ?? 0).toFixed(0)}</span></div>
              <div className="bd-hook-t">{h.text}{h.notes ? <div className="muted small">{h.notes}</div> : null}</div>
              {h.id === d.selected ? <span className="bd-chip done">PICKED</span> : null}
            </div>
          ))}
          {d.reason ? <div className="muted small" style={{ marginTop: 8 }}>Why: {d.reason}</div> : null}
        </div>
      ) : <Empty text="Hook candidates appear here, scored and ranked." />;
    case "script":
      return d.words ? (
        <div>
          <div className="bd-metrics"><Metric n={d.words} l="words" /><Metric n={`~${Math.round(d.words / 2.7)} s`} l="spoken" /><Metric n={d.approval.state === "approved" ? "approved" : s.state === "done" ? "voiced" : d.approval.state === "stale" ? "changed" : "waiting"} l="your approval" tone={s.state === "done" ? "ok" : "warn"} /></div>
          <div className="bd-script">{d.narration.split(/\n\s*\n/).map((p: string, i: number) => <p key={i}>{p}</p>)}</div>
        </div>
      ) : <Empty text="The script is written here, then waits for your approval." />;
    case "voice":
      return d.audioUrl ? (
        <div>
          <div className="bd-metrics">
            <Metric n={`${(d.duration ?? 0).toFixed(1)} s`} l="narration" />
            <Metric n={d.voice?.voice ?? d.voice?.provider ?? "—"} l={d.voice?.provider ?? "voice"} />
            <Metric n={d.align?.words ?? "—"} l="words aligned" />
            <Metric n={d.align?.interpolated ?? 0} l="estimated" tone={(d.align?.interpolated ?? 0) === 0 ? "ok" : "warn"} />
          </div>
          <audio controls src={d.audioUrl} className="bd-audio" />
        </div>
      ) : <Empty text="Narration is generated and every word time-aligned here." />;
    case "storyboard":
      return d.scenes.length ? (
        <div>
          <div className="bd-metrics"><Metric n={d.scenes.length} l="scenes" /><Metric n={d.scenes.reduce((n: number, x: any) => n + x.events, 0)} l="word-pinned events" /><Metric n={d.sfx} l="sounds" /><Metric n={d.music ? "on" : "off"} l="music" /></div>
          {d.duration ? (
            <div className="bd-tl">
              {d.scenes.map((x: any, i: number) => x.start !== null ? (
                <div key={x.id} className="bd-tl-s" style={{ left: `${(x.start / d.duration) * 100}%`, width: `${((x.end - x.start) / d.duration) * 100}%` }} title={x.intent}>
                  <b>{i + 1}</b> {x.id}
                </div>
              ) : null)}
            </div>
          ) : null}
          <div className="bd-list">{d.scenes.map((x: any, i: number) => <div key={x.id} className="bd-li"><b>{i + 1}. {x.id}</b> <span className="muted">{x.component}</span> · {x.intent} <span className="muted">· {x.events} events{x.start !== null ? ` · ${x.start.toFixed(1)}–${x.end.toFixed(1)} s` : ""}</span></div>)}</div>
        </div>
      ) : <Empty text="Scenes, word-pinned events, sound and music are planned here." />;
    case "scenes":
      return d.components.length ? (
        <div>
          <div className="bd-metrics"><Metric n={d.components.length} l="scene components" /></div>
          <div className="bd-comps">{d.components.map((c: string) => <code key={c}>&lt;{c} /&gt;</code>)}</div>
          {live ? <LiveLine s={live} /> : null}
        </div>
      ) : <Empty text="Scene code is written here (Remotion + Three.js)." />;
    case "stills":
      return d.stills.length ? (
        <div>
          {live ? <LiveLine s={live} /> : null}
          <div className="bd-stills">{d.stills.map((x: any) => <figure key={x.url}><img src={x.url} loading="lazy" /><figcaption>{(x.frame / 30).toFixed(1)} s</figcaption></figure>)}</div>
        </div>
      ) : live ? <LiveLine s={live} /> : <Empty text="Review frames appear here one by one while they render." />;
    case "render":
      return (
        <div>
          {live ? <LiveLine s={live} big /> : null}
          {d.video && !live ? <video className="bd-video" src={d.video} controls playsInline /> : !live ? <Empty text={s.state === "done" ? `The ${s.summary}, so there is nothing to play here.` : "The final MP4 plays here when it's rendered."} /> : null}
        </div>
      );
    case "qa":
      return d.summary ? (
        <div>
          <div className="bd-metrics"><Metric n={d.summary.fails} l="fail" tone={d.summary.fails ? "err" : "ok"} /><Metric n={d.summary.warns} l="warn" tone={d.summary.warns ? "warn" : "ok"} /><Metric n={d.checks.length} l="checks" /></div>
          <div className="bd-list">{d.checks.map((c: any) => <div key={c.name} className={`bd-li qa-${c.status}`}><b>{c.status.toUpperCase()}</b> {c.name} <span className="muted">· {c.detail}</span></div>)}</div>
        </div>
      ) : live ? <LiveLine s={live} /> : <Empty text="Measured QA (loudness, sync, contrast, frames) appears here after the render." />;
    case "post":
      return d.caption ? (
        <div className="bd-post">
          {d.cover ? <img src={d.cover} className="bd-cover" /> : null}
          <div className="bd-caption">
            <div>{d.caption.replace(/\n{3,}/g, "\n\n")}</div>
            {d.hashtags ? <div className="bd-tags">{d.hashtags}</div> : null}
            <div style={{ marginTop: 12 }}><button className="bd-pin" onClick={() => navigator.clipboard.writeText(`${d.caption}\n\n${d.hashtags}`)}>Copy caption</button></div>
          </div>
        </div>
      ) : <Empty text="Caption, hashtags and the cover land here at the end." />;
  }
  return null;
};

const LiveLine: React.FC<{ s: Status; big?: boolean }> = ({ s, big }) => {
  const pct = s.progress ? (100 * s.progress.done) / Math.max(1, s.progress.total) : null;
  return (
    <div className={`bd-liveline ${big ? "big" : ""}`}>
      <div><Loader size={big ? 18 : 14} className="spin" /> {s.step}{s.progress ? <span className="muted"> · {s.progress.done}/{s.progress.total}</span> : null}</div>
      {pct !== null ? <div className="bd-bar"><i style={{ width: `${pct}%` }} /></div> : <div className="bd-bar indeterminate"><i /></div>}
      {big && pct !== null ? <div className="bd-pct">{pct.toFixed(0)}%</div> : null}
    </div>
  );
};
const Metric: React.FC<{ n: React.ReactNode; l: string; tone?: "ok" | "warn" | "err" }> = ({ n, l, tone }) => (
  <div className={`bd-metric ${tone ?? ""}`}><b>{n}</b><span>{l}</span></div>
);
const Empty: React.FC<{ text: string }> = ({ text }) => <div className="bd-empty">{text}</div>;

export default BoardPage;
