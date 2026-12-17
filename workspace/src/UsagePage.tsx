import React from "react";
import { ago, fmtNum, useFetch, useLive, type Job } from "./api";
import { Badge, Empty, Progress } from "./ui";

type Tok = { input: number; output: number; cacheWrite: number; cacheRead: number; messages: number };
type Usage = {
  scan: { scanning: boolean; last: { at: string; ms: number; files: number; read: number } | null };
  sessions: Array<{ file: string; tool: string; session?: string; cwd?: string; attribution?: string; first?: string; last?: string; models: Record<string, Tok>; total: Tok }>;
  totals: Record<string, Record<string, Tok>>;
  byDay: Record<string, Tok>;
  paid: { calls: number; estCostUsd: number; unknownCostCalls: number; entries: Array<{ time: string; provider: string; chars?: number; estCostUsd?: number | null; project?: string }> };
  jobs: { count: number; renderSeconds: number; recent: Array<{ id: string; project: string; kind: string; label: string; status: string; startedAt?: string; seconds: number | null }> };
  notes: string[];
};

const sum = (t: Tok) => t.input + t.output + t.cacheWrite + t.cacheRead;

/** Resource monitor: real token usage from local transcripts, paid API ledger, render/job history and live jobs. */
export const UsagePage: React.FC = () => {
  const u = useFetch<Usage>("/api/usage");
  const jobs = useFetch<Job[]>("/api/jobs");
  useLive((e) => {
    if (e.type === "job") jobs.reload();
  });
  const d = u.data;
  const days = d ? Object.entries(d.byDay).sort(([a], [b]) => a.localeCompare(b)).slice(-14) : [];
  const maxDay = Math.max(1, ...days.map(([, t]) => t.output));
  return (
    <div className="page usage">
      <header className="page-head">
        <div>
          <h1>Resources</h1>
          <p className="muted">Actual numbers from local logs. Nothing here calls a paid API.</p>
        </div>
        <button onClick={() => fetch("/api/usage?rescan=1").then(() => setTimeout(u.reload, 1500))}>{d?.scan.scanning ? "Scanning…" : "Rescan transcripts"}</button>
      </header>
      {!d ? (
        <Empty>Reading usage…</Empty>
      ) : (
        <>
          <div className="stat-row">
            <div className="stat card">
              <div className="stat-k">Paid API spend (est.)</div>
              <div className="stat-v">${d.paid.estCostUsd.toFixed(4)}</div>
              <div className="small muted">
                {d.paid.calls} paid call(s){d.paid.unknownCostCalls ? ` · ${d.paid.unknownCostCalls} with unknown cost` : ""} · cache/usage-ledger.jsonl
              </div>
            </div>
            {Object.entries(d.totals).map(([k, models]) => {
              const t = Object.values(models).reduce((a, b) => ({ input: a.input + b.input, output: a.output + b.output, cacheWrite: a.cacheWrite + b.cacheWrite, cacheRead: a.cacheRead + b.cacheRead, messages: a.messages + b.messages }), { input: 0, output: 0, cacheWrite: 0, cacheRead: 0, messages: 0 });
              const [tool, attr] = k.split(":");
              return (
                <div key={k} className="stat card">
                  <div className="stat-k">
                    {tool === "claude" ? "Claude Code" : "Codex"} tokens <Badge kind={attr === "cwd" ? "info" : "muted"}>{attr === "cwd" ? "run in this folder" : "mentions this folder"}</Badge>
                  </div>
                  <div className="stat-v">{fmtNum(sum(t))}</div>
                  <div className="small muted">
                    in {fmtNum(t.input)} · out {fmtNum(t.output)} · cache write {fmtNum(t.cacheWrite)} · cache read {fmtNum(t.cacheRead)}
                    {t.messages ? ` · ${t.messages} responses` : ""}
                  </div>
                  <div className="small">
                    {Object.entries(models).map(([m, mt]) => (
                      <div key={m} className="mono small">
                        {m}: {fmtNum(sum(mt))}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
            <div className="stat card">
              <div className="stat-k">Render time</div>
              <div className="stat-v">{Math.round(d.jobs.renderSeconds / 60)} min</div>
              <div className="small muted">{d.jobs.count} workspace jobs logged</div>
            </div>
          </div>

          <div className="card">
            <h3>Output tokens per day (last 14 days with activity)</h3>
            <div className="bars">
              {days.map(([day, t]) => (
                <div key={day} className="bar-col" title={`${day}: ${fmtNum(t.output)} output · ${fmtNum(sum(t))} total`}>
                  <i style={{ height: `${(100 * t.output) / maxDay}%` }} />
                  <span className="small muted">{day.slice(5)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="two-col">
            <div className="card">
              <h3>Live & recent jobs</h3>
              {(jobs.data ?? []).slice().reverse().slice(0, 12).map((j) => (
                <div key={j.id} className={`job ${j.status}`}>
                  <div className="row">
                    <b className="small">{j.label}</b> <span className="muted small">{j.project}</span>
                    <Badge kind={j.status === "done" ? "ok" : j.status === "failed" ? "err" : j.status === "running" ? "info" : "muted"}>{j.status}</Badge>
                  </div>
                  {j.status === "running" && j.progress ? <Progress done={j.progress.done} total={j.progress.total} /> : null}
                </div>
              ))}
              {d.jobs.recent.length ? <h4>History</h4> : null}
              <table className="qa small">
                <tbody>
                  {d.jobs.recent.map((j) => (
                    <tr key={j.id}>
                      <td>{j.label}</td>
                      <td className="muted">{j.project}</td>
                      <td>{j.status}</td>
                      <td>{j.seconds !== null ? `${j.seconds.toFixed(1)} s` : ""}</td>
                      <td className="muted">{ago(j.startedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="card">
              <h3>Sessions</h3>
              <table className="qa small">
                <tbody>
                  {d.sessions.slice(0, 20).map((s) => (
                    <tr key={s.file}>
                      <td>{s.tool}</td>
                      <td>
                        <Badge kind={s.attribution === "cwd" ? "info" : "muted"}>{s.attribution}</Badge>
                      </td>
                      <td className="mono">{fmtNum(sum(s.total))}</td>
                      <td className="muted">{ago(s.last)}</td>
                      <td className="mono muted" title={s.file}>
                        {s.cwd}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {d.paid.entries.length ? (
                <>
                  <h4>Paid calls</h4>
                  <table className="qa small">
                    <tbody>
                      {d.paid.entries.map((e, i) => (
                        <tr key={i}>
                          <td>{e.provider}</td>
                          <td>{e.project}</td>
                          <td>{e.chars} chars</td>
                          <td>{e.estCostUsd == null ? "unknown" : `$${e.estCostUsd.toFixed(4)}`}</td>
                          <td className="muted">{ago(e.time)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : (
                <p className="small muted">No paid API calls recorded.</p>
              )}
            </div>
          </div>
          <ul className="small muted notes">
            {d.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
            {d.scan.last ? <li>Last transcript scan {ago(d.scan.last.at)}: {d.scan.last.files} files checked, {d.scan.last.read} re-read, {d.scan.last.ms} ms.</li> : <li>First scan running — numbers appear when it finishes (rescan in a few seconds).</li>}
          </ul>
        </>
      )}
    </div>
  );
};
