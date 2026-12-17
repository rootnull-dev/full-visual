import React, { useEffect, useRef, useState } from "react";
import { api, pending } from "../api";
import type { Ctx } from "../ProjectView";
import { ApprovalBadge, Badge } from "../ui";
import { RequestBox } from "../studio/Requests";

const FILES: Record<string, Array<{ name: string; label: string; rows: number; help: string }>> = {
  idea: [{ name: "brief.md", label: "Brief", rows: 22, help: "Topic, audience, angle, target length, must-say points. The agent's `full-visual` skill reads this first." }],
  research: [
    { name: "sources.json", label: "Sources (JSON)", rows: 14, help: "Every source the script relies on: url, title, publisher, accessed date." },
    { name: "research.md", label: "Claims table", rows: 16, help: "One row per factual claim with the source it comes from. Unsupported claims must not reach the script." },
  ],
  script: [
    { name: "script.md", label: "Narration script", rows: 20, help: "One paragraph per beat. Editing makes the script approval stale; the voice is generated only from an approved script." },
    { name: "hooks.json", label: "Hook options (JSON)", rows: 8, help: "Alternative opening lines considered for the first 2 seconds." },
  ],
};

const FileEditor: React.FC<{ ctx: Ctx; name: string; label: string; rows: number; help: string }> = ({ ctx, name, label, rows, help }) => {
  const server = ctx.detail.files[name] ?? "";
  const [text, setText] = useState(server);
  const [state, setState] = useState<"clean" | "dirty" | "saving" | "error">("clean");
  const [err, setErr] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) setText(server);
  }, [server]);
  const onChange = (v: string) => {
    setText(v);
    dirty.current = true;
    setState("dirty");
    if (timer.current) clearTimeout(timer.current);
    else pending.count++;
    timer.current = setTimeout(async () => {
      timer.current = null;
      setState("saving");
      try {
        await api("PUT", `/api/projects/${ctx.id}/file`, { name, content: v });
        dirty.current = false;
        setState("clean");
        setErr(null);
      } catch (e) {
        setState("error");
        setErr((e as Error).message);
      } finally {
        pending.count = Math.max(0, pending.count - 1);
      }
    }, 700);
  };
  const words = text.replace(/<!--[\s\S]*?-->/g, "").split(/\s+/).filter(Boolean).length;
  return (
    <div className="file-editor">
      <div className="fe-head">
        <b>{label}</b> <span className="muted mono small">{name}</span>
        <span className="spacer" />
        {name === "script.md" ? <span className="muted small">{words} words · ≈{Math.round(words / 2.6)} s at 2.6 w/s</span> : null}
        <span className={`save ${state === "clean" ? "saved" : state}`}>{state === "clean" ? "saved" : state === "dirty" ? "editing…" : state === "saving" ? "saving…" : "not saved"}</span>
      </div>
      <p className="muted small">{help}</p>
      <textarea className="mono big" rows={rows} value={text} onChange={(e) => onChange(e.target.value)} spellCheck={name.endsWith(".md")} />
      {err ? <pre className="error-box">{err}</pre> : null}
    </div>
  );
};

export const TextStage: React.FC<{ ctx: Ctx; stage: "idea" | "research" | "script" }> = ({ ctx, stage }) => {
  const st = ctx.detail.pipeline.stages.find((s) => s.stage === stage);
  return (
    <div className="stage-page">
      <div className="stage-main">
        {FILES[stage].map((f) => (
          <FileEditor key={f.name} ctx={ctx} {...f} />
        ))}
      </div>
      <aside className="stage-side">
        <div className="card">
          <h3>
            {stage[0].toUpperCase() + stage.slice(1)} {st?.done ? <Badge kind="ok">done</Badge> : <Badge>in progress</Badge>}
          </h3>
          {stage === "script" ? (
            <>
              <p className="small">
                Approval gates the voice: <b>Generate voice</b> is refused until the current script is approved.
              </p>
              <div className="row">
                <ApprovalBadge state={ctx.detail.approvals.script} />
                {ctx.detail.approvals.script.state === "approved" ? (
                  <button className="small" onClick={() => ctx.approve("script", false)}>
                    Unapprove
                  </button>
                ) : (
                  <button className="primary small" onClick={() => ctx.approve("script", true)}>
                    Approve script
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="small muted">Saved straight to the project folder as you type. The agent picks up the files on its next step.</p>
          )}
        </div>
        <RequestBox ctx={ctx} placeholder={stage === "research" ? "e.g. find a primary source for the 64→16 wire claim" : stage === "script" ? "e.g. make the hook punchier, cut to 40 seconds" : "e.g. target audience is first-year CS students"} />
      </aside>
    </div>
  );
};
