/**
 * The simple 5-step production flow (Idea → Script → Voice → Build → Final). Each page shows the result of that step
 * the way a viewer would judge it; the detailed editors stay one click away ("Brief & research", "Edit script",
 * "Voice settings", "Advanced studio", "Render & QA").
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronRight, Copy, FolderOpen, Pause, Play } from "lucide-react";
import { api, ago } from "../api";
import type { Ctx } from "../ProjectView";
import { ApprovalBadge, Badge, Empty } from "../ui";
import { TextStage } from "../stages/TextStage";
import { VoiceStage } from "../stages/VoiceStage";
import { FinalStage } from "../stages/FinalStage";
import { usePeaks } from "../studio/Waveform";
import { briefFields, postParts, scriptSections } from "./parse";

export { briefFields, postParts, scriptSections };

export const FLOW = [
  { id: "idea", label: "Idea", stages: ["idea", "research"] },
  { id: "script", label: "Script", stages: ["script"] },
  { id: "voice", label: "Voice", stages: ["voice"] },
  { id: "build", label: "Build", stages: ["storyboard", "build", "review"] },
  { id: "final", label: "Final", stages: ["final"] },
] as const;
export type FlowId = (typeof FLOW)[number]["id"];
export const flowOf = (stage: string): FlowId => (FLOW.find((g) => (g.stages as readonly string[]).includes(stage))?.id ?? "idea") as FlowId;

// ---------------------------------------------------------------- helpers

const Disclosure: React.FC<{ label: string; children: React.ReactNode; defaultOpen?: boolean }> = ({ label, children, defaultOpen }) => {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <div className="flow-more">
      <button className="ghost small" onClick={() => setOpen((v) => !v)}>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />} {label}
      </button>
      {open ? <div className="flow-more-body">{children}</div> : null}
    </div>
  );
};

const firstSentence = (t: string) => (/^(.+?[.!?])(\s|$)/.exec(t)?.[1] ?? t).trim();

// ---------------------------------------------------------------- Idea

export const IdeaView: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const { detail } = ctx;
  const brief = briefFields(detail.files["brief.md"] ?? "");
  const hooks = useMemo(() => {
    try {
      return JSON.parse(detail.files["hooks.json"] || "{}") as { hooks?: Array<{ id: string; text: string }>; selected?: string };
    } catch {
      return {};
    }
  }, [detail.files]);
  const secs = scriptSections(detail.files["script.md"] ?? "");
  const hook = hooks.hooks?.find((h) => h.id === hooks.selected)?.text ?? secs[0]?.text ?? ctx.draft.title;
  const kw = (detail.storyboard.captions?.keywords ?? []) as number[];
  const hookLine = firstSentence(hook);
  const accentWord = ctx.words.find((w) => kw.includes(w.id) && hookLine.toLowerCase().includes(w.word.toLowerCase().replace(/[^a-z0-9']/gi, "")))?.word.replace(/[^A-Za-z0-9']/g, "");
  const rows: Array<[string, string | undefined]> = [
    ["Brand", ctx.draft.brand ?? "default"],
    ["Audience", brief["audience"]],
    ["Goal", brief["core message (one sentence)"] ?? brief["goal"]],
    ["Call to action", brief["call to action"]],
    ["Length", brief["format"]?.match(/(\d+\s*[–-]\s*\d+\s*s|\d+\s*s)/)?.[1]],
    ["Voice", detail.brand?.voice?.voice ?? brief["voice"]],
  ];
  return (
    <div className="flow-page">
      <div className="idea">
        <div className="idea-phone">
          <p>
            {accentWord
              ? hookLine.split(new RegExp(`(${accentWord})`, "i")).map((p, i) => (p.toLowerCase() === accentWord.toLowerCase() ? <mark key={i}>{p}</mark> : <React.Fragment key={i}>{p}</React.Fragment>))
              : hookLine}
          </p>
        </div>
        <div className="idea-meta">
          <h2>{hookLine}</h2>
          <dl>
            {rows
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </React.Fragment>
              ))}
          </dl>
          {hooks.hooks?.length ? <p className="small muted">{hooks.hooks.length} hooks scored · selected {hooks.selected ?? "—"}</p> : null}
        </div>
      </div>
      <Disclosure label="Brief & research files">
        <TextStage ctx={ctx} stage="idea" />
        <TextStage ctx={ctx} stage="research" />
      </Disclosure>
    </div>
  );
};

// ---------------------------------------------------------------- Script

export const ScriptView: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const { detail } = ctx;
  const md = detail.files["script.md"] ?? "";
  const secs = scriptSections(md);
  const words = secs.map((s) => s.text).join(" ").split(/\s+/).filter(Boolean).length;
  const runtime = detail.audioDuration ? `${Math.round(detail.audioDuration)} s` : words ? `≈ ${Math.round(words / 3)} s` : "—";
  const ap = detail.approvals.script;
  const [editing, setEditing] = useState(false);
  return (
    <div className="flow-page">
      <div className="flow-head">
        <h1>Script</h1>
        <div className="flow-stat">
          <b>{runtime}</b>
          <span>{detail.audioDuration ? "runtime" : `${words} words`}</span>
        </div>
      </div>
      {secs.length ? (
        <div className="script-card">
          {secs.map((s, i) => (
            <div key={i} className={`script-row ${i === 0 ? "hook" : ""}`}>
              <div className="script-k">{s.label || (i === 0 ? "Hook" : "Body")}</div>
              <div className="script-v">
                {s.text.split("\n\n").map((p, j) => (
                  <p key={j}>{p}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty>No script yet. The agent writes it after the intake questions and research.</Empty>
      )}
      <div className="flow-actions">
        <ApprovalBadge state={ap} />
        {ap.state === "approved" ? (
          <button onClick={() => ctx.approve("script", false)}>Unapprove</button>
        ) : (
          <button className="primary" disabled={!secs.length} onClick={() => ctx.approve("script", true)}>
            <Check size={14} /> Approve script
          </button>
        )}
        <button onClick={() => setEditing((v) => !v)}>{editing ? "Close editor" : "Edit script"}</button>
        <span className="small muted">After approval the agent voices, builds and renders without stopping; you review on Final.</span>
      </div>
      {editing ? <TextStage ctx={ctx} stage="script" /> : null}
    </div>
  );
};

// ---------------------------------------------------------------- Voice

export const VoiceView: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const { detail, words } = ctx;
  const audioRef = useRef<HTMLAudioElement>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const { data: wave } = usePeaks(detail.audioUrl);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (audioRef.current) setT(audioRef.current.currentTime);
      raf = requestAnimationFrame(tick);
    };
    if (playing) raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  const dur = detail.audioDuration ?? wave?.duration ?? 0;
  const bars = useMemo(() => {
    if (!wave) return [] as number[];
    const n = 96;
    const per = Math.floor(wave.peaks.length / n) || 1;
    return Array.from({ length: n }, (_, i) => {
      let m = 0;
      for (let k = i * per; k < (i + 1) * per && k < wave.peaks.length; k++) m = Math.max(m, wave.peaks[k]);
      return m;
    });
  }, [wave]);
  const max = Math.max(0.01, ...bars);
  const seek = (s: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = s;
    setT(s);
  };
  const voiceName = detail.brand?.voice?.voice ?? "";
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  return (
    <div className="flow-page">
      <div className="flow-head">
        <h1>Voice</h1>
        {voiceName ? (
          <div className="flow-stat">
            <b>{voiceName}</b>
            <span>voice</span>
          </div>
        ) : null}
      </div>
      {detail.audioUrl ? (
        <>
          <div className="voice-player">
            <audio ref={audioRef} src={detail.audioUrl} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} preload="auto" />
            <button className="round" onClick={() => (playing ? audioRef.current?.pause() : audioRef.current?.play())} aria-label={playing ? "Pause" : "Play"}>
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <div
              className="vp-wave"
              onClick={(e) => {
                const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
                seek(((e.clientX - r.left) / r.width) * dur);
              }}
            >
              {bars.map((b, i) => (
                <i key={i} style={{ height: `${8 + (b / max) * 92}%` }} className={dur && (i / bars.length) * dur < t ? "on" : ""} />
              ))}
              <span className="vp-head" style={{ left: `${dur ? (t / dur) * 100 : 0}%` }} />
            </div>
            <span className="mono small muted">
              {fmt(t)} / {fmt(dur)}
            </span>
          </div>
          <p className="karaoke">
            {words.map((w) => (
              <span key={w.id} className={t >= w.start && t < w.end ? "now" : t >= w.end ? "said" : ""} onClick={() => seek(w.start)}>
                {w.text}{" "}
              </span>
            ))}
          </p>
        </>
      ) : (
        <Empty>No narration yet. It is generated after the script is approved and every pronunciation question is answered.</Empty>
      )}
      <Disclosure label="Voice settings, pronunciations and word timing">
        <VoiceStage ctx={ctx} />
      </Disclosure>
    </div>
  );
};

// ---------------------------------------------------------------- Final

export const FinalView: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const { detail } = ctx;
  const final = detail.renders.find((r) => r.file === `${ctx.id}-final.mp4`) ?? detail.renders[0];
  const post = postParts(detail.files["post.md"] ?? "");
  const [copied, setCopied] = useState(false);
  const caption = [post.body, post.tags.join(" ")].filter(Boolean).join("\n\n");
  const qa = detail.qa?.summary;
  return (
    <div className="flow-page">
      <div className="final">
        <div className="final-video">
          {final ? <video src={`${final.url}?v=${Date.parse(final.mtime)}`} controls playsInline /> : <Empty>Not rendered yet.</Empty>}
        </div>
        <div className="final-side">
          <div className="small muted row">
            <span className={`dot ${final ? "" : ""}`} style={{ background: final ? "var(--ok)" : undefined }} />
            {final ? `Rendered ${ago(final.mtime)} · ${final.file}` : "Waiting for the render"}
            {qa ? <Badge kind={qa.fails ? "err" : qa.warns ? "warn" : "ok"}>QA {qa.fails} fail · {qa.warns} warn</Badge> : null}
          </div>
          <h1>{ctx.draft.title}</h1>
          <div className="row">
            <button className="primary" disabled={!final} onClick={() => api("POST", `/api/projects/${ctx.id}/reveal`).catch((e) => ctx.notify((e as Error).message, "err"))}>
              <FolderOpen size={16} /> Show in Finder
            </button>
            <button
              disabled={!caption}
              onClick={async () => {
                await navigator.clipboard.writeText(caption);
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              }}
            >
              <Copy size={16} /> {copied ? "Copied" : "Copy caption"}
            </button>
          </div>
          <div className="caption-card">
            <h3>Caption</h3>
            {post.body ? (
              post.body.split(/\n{2,}/).map((p, i) => (
                <p key={i}>
                  {p.split("\n").map((l, j) => (
                    <React.Fragment key={j}>
                      {j ? <br /> : null}
                      {l}
                    </React.Fragment>
                  ))}
                </p>
              ))
            ) : (
              <p className="muted">No caption yet. The agent writes `post.md` (caption + hashtags) with the Instagram caption skill at the end of production.</p>
            )}
            {post.tags.length ? (
              <div className="chips">
                {post.tags.map((t) => (
                  <span key={t} className="chip">
                    {t}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          <p className="small muted">Nothing is posted from here. Upload the file yourself when you are happy with it.</p>
        </div>
      </div>
      <Disclosure label="Render, QA report and jobs">
        <FinalStage ctx={ctx} />
      </Disclosure>
    </div>
  );
};
