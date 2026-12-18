import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Loader, Radio } from "lucide-react";
import { api, ago, pending, useLive, type Job, type Status } from "./api";
import { clone, resolveDraft, type Detail, type RawStoryboard, type Word } from "./model";
import { ApprovalBadge, Badge, Empty, Link, Progress, sentence } from "./ui";
import { Studio } from "./studio/Studio";
import { FLOW, FinalView, flowOf, IdeaView, ScriptView, VoiceView, type FlowId } from "./flow/FlowViews";
import { Editor } from "./editor/Editor";

export type Ctx = {
  id: string;
  detail: Detail;
  draft: RawStoryboard;
  words: Word[];
  /** mutate a copy of the storyboard; saved (debounced) to storyboard.json */
  edit: (fn: (d: RawStoryboard) => void) => void;
  /** change word timings/text; saved (debounced) to words.json */
  editWords: (fn: (w: Word[]) => void) => void;
  reload: () => void;
  runJob: (kind: string, extra?: Record<string, unknown>) => Promise<Job | null>;
  approve: (kind: string, approved: boolean) => Promise<void>;
  jobs: Job[];
  notify: (msg: string, kind?: "ok" | "err") => void;
};

export const ProjectView: React.FC<{ id: string; jobs: Job[]; onChanged: () => void }> = ({ id, jobs, onChanged }) => {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [draft, setDraft] = useState<RawStoryboard | null>(null);
  const [words, setWords] = useState<Word[]>([]);
  const [status, setStatus] = useState<Status | null>(null);
  const [tab, setTab] = useState<FlowId | null>(() => (new URLSearchParams(location.search).get("step") as FlowId | null) ?? null);
  const [save, setSave] = useState<{ state: "idle" | "saving" | "saved" | "error"; msg?: string; at?: number }>({ state: "idle" });
  const [toast, setToast] = useState<{ msg: string; kind: "ok" | "err" } | null>(null);
  // the Build step opens the full-window editor; "classic" keeps the earlier studio layout
  const [classic, setClassic] = useState(() => {
    try {
      return localStorage.getItem("fv-ed-classic") === "1";
    } catch {
      return false;
    }
  });
  const chooseClassic = (v: boolean) => {
    setClassic(v);
    try {
      localStorage.setItem("fv-ed-classic", v ? "1" : "0");
    } catch {
      /* not persisted */
    }
  };
  const dirtySb = useRef(false);
  const dirtyWords = useRef(false);
  const sbTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestDraft = useRef<RawStoryboard | null>(null);
  const latestWords = useRef<Word[]>([]);

  const notify = useCallback((msg: string, kind: "ok" | "err" = "ok") => {
    setToast({ msg, kind });
    setTimeout(() => setToast((t) => (t?.msg === msg ? null : t)), kind === "err" ? 8000 : 3000);
  }, []);

  const load = useCallback(async () => {
    try {
      const d = await api<Detail>("GET", `/api/projects/${id}`);
      setDetail(d);
      setStatus(d.status);
      setLoadErr(null);
      if (!dirtySb.current) {
        setDraft(d.storyboard);
        latestDraft.current = d.storyboard;
      }
      if (!dirtyWords.current) {
        setWords(d.words);
        latestWords.current = d.words;
      }
      setTab((t) => t ?? flowOf(d.pipeline.current));
    } catch (e) {
      setLoadErr((e as Error).message);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const refetchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useLive((ev) => {
    if (ev.type === "status" && ev.project === id) setStatus(ev.status);
    if (ev.type === "files" && ev.project === id) {
      if (refetchTimer.current) clearTimeout(refetchTimer.current);
      refetchTimer.current = setTimeout(load, 250);
    }
  });

  const flushStoryboard = useCallback(async () => {
    const sb = latestDraft.current;
    if (!sb) return;
    setSave({ state: "saving" });
    try {
      const r = await api<{ unchanged: boolean; warnings: string[] }>("PUT", `/api/projects/${id}/storyboard`, { storyboard: sb });
      if (latestDraft.current === sb) dirtySb.current = false;
      setSave({ state: "saved", at: Date.now(), msg: r.warnings.length ? `${r.warnings.length} warning(s)` : undefined });
      onChanged();
    } catch (e) {
      setSave({ state: "error", msg: (e as Error).message });
    } finally {
      pending.count = Math.max(0, pending.count - 1);
    }
  }, [id, onChanged]);

  const edit = useCallback(
    (fn: (d: RawStoryboard) => void) => {
      const base = latestDraft.current;
      if (!base) return;
      const next = clone(base);
      fn(next);
      latestDraft.current = next;
      dirtySb.current = true;
      setDraft(next);
      if (sbTimer.current) clearTimeout(sbTimer.current);
      else pending.count++;
      sbTimer.current = setTimeout(() => {
        sbTimer.current = null;
        flushStoryboard();
      }, 600);
    },
    [flushStoryboard],
  );

  const editWords = useCallback(
    (fn: (w: Word[]) => void) => {
      const next = clone(latestWords.current);
      fn(next);
      latestWords.current = next;
      dirtyWords.current = true;
      setWords(next);
      if (wTimer.current) clearTimeout(wTimer.current);
      else pending.count++;
      wTimer.current = setTimeout(async () => {
        wTimer.current = null;
        const orig = new Map((detail?.words ?? []).map((w) => [w.id, w]));
        const edits = latestWords.current
          .filter((w) => {
            const o = orig.get(w.id);
            return !o || o.start !== w.start || o.end !== w.end || o.text !== w.text;
          })
          .map((w) => ({ id: w.id, start: w.start, end: w.end, text: w.text }));
        setSave({ state: "saving" });
        try {
          if (edits.length) await api("PUT", `/api/projects/${id}/words`, { edits });
          dirtyWords.current = false;
          setSave({ state: "saved", at: Date.now(), msg: edits.length ? `${edits.length} word edit(s)` : undefined });
        } catch (e) {
          setSave({ state: "error", msg: (e as Error).message });
        } finally {
          pending.count = Math.max(0, pending.count - 1);
        }
      }, 700);
    },
    [id, detail],
  );

  const runJob = useCallback(
    async (kind: string, extra: Record<string, unknown> = {}) => {
      try {
        const j = await api<Job>("POST", `/api/projects/${id}/jobs`, { kind, ...extra });
        notify(`Queued: ${j.label}`);
        return j;
      } catch (e) {
        notify((e as Error).message, "err");
        return null;
      }
    },
    [id, notify],
  );

  const approve = useCallback(
    async (kind: string, approved: boolean) => {
      try {
        // make sure pending edits are on disk first, so the approval covers what is on screen
        if (sbTimer.current) {
          clearTimeout(sbTimer.current);
          sbTimer.current = null;
          await flushStoryboard();
        }
        await api("POST", `/api/projects/${id}/approve`, { kind, approved });
        notify(approved ? `${kind} approved` : `${kind} approval removed`);
        load();
      } catch (e) {
        notify((e as Error).message, "err");
      }
    },
    [id, load, notify, flushStoryboard],
  );

  const resolved = useMemo(() => (draft && detail ? resolveDraft(draft, detail, words) : null), [draft, detail, words]);

  if (loadErr && !detail) return <div className="page"><pre className="error-box">{loadErr}</pre></div>;
  if (!detail || !draft || !resolved) return <div className="page"><Empty>Loading {id}…</Empty></div>;

  const ctx: Ctx = { id, detail, draft, words, edit, editWords, reload: load, runJob, approve, jobs, notify };
  const myJobs = jobs.filter((j) => j.project === id);
  const running = myJobs.find((j) => j.status === "running");
  const queued = myJobs.filter((j) => j.status === "queued");
  const openReq = detail.requests.filter((r) => r.status === "open").length;
  const byStage = new Map(detail.pipeline.stages.map((s) => [s.stage, s]));
  const hasFinal = detail.renders.some((r) => r.file === `${id}-final.mp4`);
  const groups = FLOW.map((g) => {
    const st = g.stages.map((x) => byStage.get(x)).filter(Boolean);
    // run-to-end policy: a final render means Build and Final are finished even without storyboard/preview approvals
    const rendered = (g.id === "build" || g.id === "final") && hasFinal;
    const done = rendered || (st.length > 0 && st.every((x) => x!.done));
    return { ...g, done, current: !hasFinal && (g.stages as readonly string[]).includes(detail.pipeline.current) };
  });
  const allDone = groups.every((g) => g.done);
  const curGroup = groups.find((g) => g.current);

  if (tab === "build" && !classic) {
    return (
      <>
        <Editor ctx={ctx} resolved={resolved.resolved} issues={resolved.issues} shell={{ groups, setTab, status, save, onClassic: () => chooseClassic(true) }} />
        {toast ? <div className={`toast ed-toast ${toast.kind}`}>{toast.msg}</div> : null}
      </>
    );
  }

  return (
    <div className="project">
      <header className="proj-head">
        <div className="ph-title">
          <h1 title={draft.title}>{draft.title}</h1>
          <span className="muted mono small">{id}</span>
        </div>
        <nav className="flow-steps" aria-label="Production steps">
          {groups.map((g, i) => (
            <React.Fragment key={g.id}>
              {i ? <span className={`fs-line ${groups[i - 1].done ? "done" : ""}`} /> : null}
              <button className={`fs-step ${g.done ? "done" : ""} ${g.current ? "current" : ""} ${tab === g.id ? "open" : ""}`} onClick={() => setTab(g.id)} aria-current={tab === g.id ? "step" : undefined}>
                <span className="fs-n">{g.done ? <Check size={12} strokeWidth={2} /> : i + 1}</span>
                <span className="fs-l">{g.label}</span>
              </button>
            </React.Fragment>
          ))}
        </nav>
        <div className="ph-state small">
          <span className={`dot ${running || (status && !status.done) ? "live" : ""}`} style={allDone ? { background: "var(--ok)" } : undefined} />
          {allDone ? `Done · v${Math.max(1, detail.renders.length)} ready` : running ? running.label : curGroup ? `${curGroup.label} in progress` : "Not started"}
          <Link to={`/project/${id}/board`} className="btn small board-link" title="Watch the whole production live, station by station">
            <Radio size={13} /> Live board
          </Link>
        </div>
      </header>

      <div className="statusbar">
        <div className="sb-live">
          {status ? (
            <>
              <span className={`dot ${status.done ? "" : "live"}`} />
              <b>{status.actor}</b>
              {status.stage ? <Badge kind="info">{status.stage}</Badge> : null}
              {status.scene ? <Badge>scene {status.scene}</Badge> : null}
              <span className="sb-step">{status.step}</span>
              {status.progress && !status.done ? (
                <span className="sb-prog">
                  <Progress done={status.progress.done} total={status.progress.total} /> {status.progress.done}/{status.progress.total}
                </span>
              ) : null}
              <span className="muted small">{ago(status.updatedAt)}</span>
            </>
          ) : (
            <span className="muted">No activity reported yet. Agents report with <code>fv status {id} --step "…"</code>.</span>
          )}
        </div>
        <div className="sb-right">
          {running ? (
            <span className="sb-job">
              <Loader size={12} /> {running.label}
              {running.progress ? (
                <>
                  <Progress done={running.progress.done} total={running.progress.total} />
                  <span className="small">
                    {running.progress.what} {running.progress.done}/{running.progress.total}
                  </span>
                </>
              ) : null}
              <button className="small ghost" onClick={() => api("DELETE", `/api/jobs/${running.id}`)}>
                Cancel
              </button>
            </span>
          ) : null}
          {queued.length ? <Badge>{queued.length} queued</Badge> : null}
          {openReq ? <Badge kind="warn">{openReq} open request{openReq > 1 ? "s" : ""} for the agent</Badge> : null}
          <span className={`save ${save.state}`} title={save.msg}>
            {save.state === "saving" ? "Saving…" : save.state === "saved" ? `Saved${save.msg ? ` · ${save.msg}` : ""}` : save.state === "error" ? "Not saved" : "All changes on disk"}
          </span>
        </div>
      </div>
      {save.state === "error" ? (
        <div className="banner err">
          <b>Last edit was not saved:</b> <pre>{save.msg}</pre>
          <button className="small" onClick={() => { dirtySb.current = false; dirtyWords.current = false; setSave({ state: "idle" }); load(); }}>
            Discard local edits and reload
          </button>
        </div>
      ) : null}

      <div className="proj-body">
        {tab === "idea" ? <IdeaView ctx={ctx} /> : null}
        {tab === "script" ? <ScriptView ctx={ctx} /> : null}
        {tab === "voice" ? <VoiceView ctx={ctx} /> : null}
        {tab === "build" ? (
          <>
            <div className="classic-note small">
              Classic studio layout. <button className="link small" onClick={() => chooseClassic(false)}>Open the new editor</button>
            </div>
            <Studio ctx={ctx} resolved={resolved.resolved} issues={resolved.issues} simple />
          </>
        ) : null}
        {tab === "final" ? <FinalView ctx={ctx} /> : null}
      </div>

      <div className="approvals-bar">
        {(["script", "voice", "storyboard", "preview"] as const).map((k) => (
          <span key={k} className="ap-item">
            <span className="ap-k">{sentence(k)}</span> <ApprovalBadge state={detail.approvals[k]} />
          </span>
        ))}
      </div>
      {toast ? <div className={`toast ${toast.kind}`}>{toast.msg}</div> : null}
    </div>
  );
};
