import React, { useState } from "react";
import { api, ago } from "../api";
import type { Ctx } from "../ProjectView";
import { Badge } from "../ui";

/**
 * Change requests for the agent (Claude Code / Codex). The workspace never calls a model itself; requests are queued in
 * projects/<id>/.fv/requests.json and the agent reads them with `fv requests <id>`, does the work and resolves them.
 */
export const RequestBox: React.FC<{ ctx: Ctx; scene?: string; placeholder?: string; compact?: boolean }> = ({ ctx, scene, placeholder, compact }) => {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const list = ctx.detail.requests.filter((r) => (scene ? r.scene === scene : true)).slice().reverse();
  const add = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await api("POST", `/api/projects/${ctx.id}/requests`, { text, scene });
      setText("");
      ctx.notify("Request queued for the agent");
    } catch (e) {
      ctx.notify((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  };
  const setState = (rid: string, status: "open" | "done") => api("PATCH", `/api/projects/${ctx.id}/requests/${rid}`, { status }).catch((e) => ctx.notify((e as Error).message, "err"));
  return (
    <div className="card requests">
      <h3>Ask the agent{scene ? <span className="muted small"> · scene {scene}</span> : null}</h3>
      {!compact ? (
        <p className="small muted">
          For changes that need new code or writing. Queued in <code>.fv/requests.json</code>; tell Claude “check the workspace requests” (it runs <code>fv requests {ctx.id}</code>).
        </p>
      ) : null}
      <textarea rows={3} value={text} placeholder={placeholder ?? "Describe the change…"} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && add()} />
      <div className="row">
        <button className="primary small" disabled={busy || !text.trim()} onClick={add}>
          Queue request
        </button>
        <span className="muted small">⌘↵</span>
      </div>
      <div className="req-list">
        {list.slice(0, compact ? 4 : 12).map((r) => (
          <div key={r.id} className={`req ${r.status}`}>
            <div className="req-text">
              {r.scene && !scene ? <Badge>{r.scene}</Badge> : null} {r.text}
            </div>
            <div className="req-meta small muted">
              {r.status === "done" ? <Badge kind="ok">done</Badge> : <Badge kind="warn">open</Badge>} {ago(r.createdAt)}
              {r.note ? <span> — {r.note}</span> : null}
              <button className="link small" onClick={() => setState(r.id, r.status === "open" ? "done" : "open")}>
                {r.status === "open" ? "mark done" : "reopen"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
