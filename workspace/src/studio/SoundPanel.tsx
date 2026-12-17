import React, { useEffect, useRef, useState } from "react";
import { api, useFetch } from "../api";
import type { Ctx } from "../ProjectView";
import { refForTime } from "../model";
import { Field, Select, TextIn } from "../ui";

type LibItem = {
  ref: string | null;
  id: string;
  title: string;
  file: string;
  category: string;
  tags: string[];
  status: "approved" | "candidate" | "rejected";
  recorded: boolean;
  source: string;
  provider?: string;
  creator?: string;
  landingUrl?: string;
  license: string;
  attribution: string | null;
  durationSec: number | null;
  uses: number;
  projects: string[];
  note?: string;
};
type PlanResp = {
  stats: { cues: number; kept: number; perMinute: number; transitionsWithSound: string; uniqueSounds: number; firstSoundSec: number | null; longestGapSec: number };
  prefs: { intensity: string; transitions: string };
  sfx: Array<Record<string, unknown>>;
  music: { src: string; gainDb: number; duckDb: number } | null;
  needs: Array<{ query: string; category: string; cues: string[] }>;
  cues: Array<{ t: number; kind: string; source: string; text: string; kept: boolean; sound?: string; gainDb?: number; drop?: string; reason: string }>;
};
const CATS = ["", "transition", "ui", "impact", "mechanical", "movement", "foley", "data", "typing", "build", "ambience", "music", "other"];

/** one shared preview player so a new click stops the previous sound */
function usePreview() {
  const el = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => () => el.current?.pause(), []);
  return {
    playing,
    play: (file: string) => {
      if (!el.current) el.current = new Audio();
      const a = el.current;
      if (playing === file && !a.paused) {
        a.pause();
        setPlaying(null);
        return;
      }
      a.src = file;
      a.onended = () => setPlaying(null);
      void a.play();
      setPlaying(file);
    },
  };
}

/** Sound engine panel in the Audio tab: event-driven auto-plan, the searchable library, audio-only remix. */
export const SoundPanel: React.FC<{ ctx: Ctx; playSec: number }> = ({ ctx, playSec }) => {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [status, setStatus] = useState("approved");
  const lib = useFetch<LibItem[]>(`/api/sound-library?q=${encodeURIComponent(q)}&category=${cat}&status=${status}`);
  const pv = usePreview();
  const [plan, setPlan] = useState<PlanResp | null>(null);
  const [busy, setBusy] = useState(false);
  const [intensity, setIntensity] = useState("");
  const [transitions, setTransitions] = useState("");
  const autoCount = (ctx.draft.sfx ?? []).filter((e: { auto?: boolean }) => e.auto).length;

  const runPlan = async () => {
    setBusy(true);
    try {
      setPlan(await api<PlanResp>("POST", `/api/projects/${ctx.id}/audio/plan`, { intensity: intensity || undefined, transitions: transitions || undefined }));
    } catch (e) {
      ctx.notify((e as Error).message, "err");
    } finally {
      setBusy(false);
    }
  };
  const applyPlan = (mode: "keep-manual" | "replace-all") => {
    if (!plan) return;
    ctx.edit((d) => {
      const manual = mode === "replace-all" ? [] : (d.sfx ?? []).filter((e: { auto?: boolean }) => !e.auto);
      d.sfx = [...manual, ...plan.sfx];
      if (plan.music) d.music = plan.music;
    });
    ctx.notify(`Applied ${plan.sfx.length} planned sounds${mode === "keep-manual" ? " (hand-placed sounds kept)" : ""}. Preview plays them; “Remix audio” puts them on the final video.`);
  };

  return (
    <div className="sound-panel">
      <h4>Sound design engine</h4>
      <div className="grid2">
        <Field label="Intensity" hint="blank = brand">
          <Select value={intensity} empty="(brand setting)" options={["off", "minimal", "balanced", "rich"]} onChange={setIntensity} />
        </Field>
        <Field label="Transitions" hint="blank = brand">
          <Select value={transitions} empty="(brand setting)" options={["whoosh", "swish", "soft", "none"]} onChange={setTransitions} />
        </Field>
      </div>
      <div className="row">
        <button className="small primary" onClick={runPlan} disabled={busy}>
          {busy ? "Planning…" : "Auto-plan sounds from the picture"}
        </button>
        <button className="small" onClick={() => void ctx.runJob("audio")} title="Mix + master the storyboard's sound and put it on the last final render. The picture is not re-rendered.">
          Remix audio only
        </button>
        <span className="small muted">{autoCount ? `${autoCount} planned sounds in this storyboard` : "no planned sounds yet"}</span>
      </div>
      {plan ? (
        <div className="card snd-plan">
          <div className="small">
            <b>{plan.stats.kept}</b> of {plan.stats.cues} visual moments get a sound ({plan.stats.perMinute}/min, {plan.stats.uniqueSounds} different sounds), transitions {plan.stats.transitionsWithSound}, first sound {plan.stats.firstSoundSec ?? "—"} s, longest gap {plan.stats.longestGapSec} s · intensity {plan.prefs.intensity}, transitions {plan.prefs.transitions}
          </div>
          <div className="snd-cues">
            {plan.cues.map((c, i) => (
              <div key={i} className={`snd-cue ${c.kept ? "kept" : "dropped"}`} title={c.kept ? c.reason : c.drop}>
                <span className="mono small">{c.t.toFixed(2)}s</span> <span className="small">{c.kind}</span> <span className="small muted">{c.text.slice(0, 40)}</span> <span className="small">{c.kept ? `→ ${c.sound} ${c.gainDb} dB` : `✗ ${c.drop}`}</span>
              </div>
            ))}
          </div>
          {plan.needs.length ? (
            <p className="small muted">
              Weak library matches (better recordings would help): {plan.needs.map((n) => `${n.category} “${n.query}”`).join(", ")} — find candidates with <span className="mono">fv audio openverse &lt;words&gt;</span> (downloads need your OK).
            </p>
          ) : null}
          <div className="row">
            <button className="small primary" onClick={() => applyPlan("keep-manual")}>
              Apply (keep hand-placed sounds)
            </button>
            <button className="small" onClick={() => applyPlan("replace-all")}>
              Apply, replacing all sounds
            </button>
          </div>
        </div>
      ) : null}

      <h4>Sound library</h4>
      <div className="row">
        <TextIn value={q} onChange={setQ} placeholder="search: whoosh, click, thud, bell…" />
        <Select value={cat} options={CATS.map((c) => ({ value: c, label: c || "all categories" }))} onChange={setCat} />
        <Select value={status} options={[{ value: "approved", label: "approved" }, { value: "candidate", label: "candidates" }, { value: "any", label: "all" }]} onChange={setStatus} />
      </div>
      <div className="snd-list">
        {(lib.data ?? []).map((s) => (
          <div key={s.id} className={`snd-row ${s.status}`}>
            <button className="link" onClick={() => pv.play(s.file)} title="preview">
              {pv.playing === s.file ? "■" : "▶"}
            </button>
            <span className="snd-title" title={s.note ?? s.title}>
              {s.title}
            </span>
            <span className="small muted">{s.category}</span>
            <span className="small mono">{s.durationSec !== null ? `${s.durationSec.toFixed(2)}s` : ""}</span>
            <span className={`chip small ${s.license === "original" || s.license === "cc0" ? "ok" : "warn"}`} title={s.attribution ?? (s.landingUrl ? `${s.creator ?? ""} — ${s.landingUrl}` : "made in this project")}>
              {s.license}
            </span>
            <span className="small muted" title={s.provider ?? ""}>
              {s.source === "openverse" ? `rec · ${s.provider ?? "openverse"}` : s.source}
            </span>
            <span className="small muted" title={s.projects.join(", ")}>
              {s.uses ? `${s.uses}×` : ""}
            </span>
            {s.status === "approved" && s.ref ? (
              <button className="small" onClick={() => ctx.edit((d) => void (d.sfx = [...(d.sfx ?? []), { at: refForTime(playSec, ctx.words), sound: s.ref!, gainDb: -14 }]))}>
                + at playhead
              </button>
            ) : (
              <span className="small muted">{s.status}</span>
            )}
          </div>
        ))}
      </div>
      <p className="small muted">
        {(lib.data ?? []).length} sounds · originals (procedural) + licensed recordings with source and licence recorded in <span className="mono">sound-library/index.json</span>. Every external sound a mix uses is written to the project's <span className="mono">assets/manifest.json</span>.
      </p>
    </div>
  );
};
