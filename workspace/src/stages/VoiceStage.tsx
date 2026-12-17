import React, { useEffect, useMemo, useRef, useState } from "react";
import { api, fmtTime } from "../api";
import type { Ctx } from "../ProjectView";
import { ApprovalBadge, Badge, Empty, Field, NumIn, Select, TextIn, useMeta } from "../ui";
import { usePeaks, WaveCanvas } from "../studio/Waveform";
import { PronunciationCheck } from "./PronunciationCheck";

export const VoiceStage: React.FC<{ ctx: Ctx }> = ({ ctx }) => {
  const meta = useMeta();
  const brandVoice = ctx.detail.brand?.voice;
  const [provider, setProvider] = useState(brandVoice?.provider ?? "kokoro");
  const [voice, setVoice] = useState(brandVoice?.voice ?? "");
  const [speed, setSpeed] = useState<number | undefined>(brandVoice?.speed);
  const [file, setFile] = useState("");
  const [allowPaid, setAllowPaid] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [estimate, setEstimate] = useState<{ chars: number; estCostUsd: number | null } | null>(null);
  const [pronOpen, setPronOpen] = useState(0);
  const prov = meta?.tts.find((p) => p.id === provider);
  const paid = !!prov?.paid;

  useEffect(() => {
    setAllowPaid(false);
    setConfirm("");
    setEstimate(null);
    if (paid) api<{ chars: number; estCostUsd: number | null }>("GET", `/api/projects/${ctx.id}/voice-estimate?provider=${provider}&voice=${encodeURIComponent(voice)}`).then(setEstimate).catch(() => setEstimate(null));
  }, [provider, paid, ctx.id, voice]);

  const generate = async () => {
    const j = await ctx.runJob("voice", { provider, voice: voice || undefined, speed, file: provider === "import" ? file : undefined, allowPaid: paid ? allowPaid : undefined, confirm: paid ? confirm : undefined });
    if (j) {
      await ctx.runJob("align");
      await ctx.runJob("stage");
    }
  };

  // ---------------------------------------------------------------- waveform + words
  const { data: wave, err: waveErr } = usePeaks(ctx.detail.audioUrl);
  const dur = ctx.detail.audioDuration ?? wave?.duration ?? 0;
  const [zoom, setZoom] = useState(90); // px per second
  const [sel, setSel] = useState<number | null>(null);
  const [playT, setPlayT] = useState<number | undefined>(undefined);
  const audio = useRef<HTMLAudioElement>(null);
  const stopAt = useRef<number | null>(null);
  const play = (a: number, b?: number) => {
    const el = audio.current;
    if (!el) return;
    el.currentTime = a;
    stopAt.current = b ?? null;
    el.play();
  };
  useEffect(() => {
    const el = audio.current;
    if (!el) return;
    let raf = 0;
    const tick = () => {
      setPlayT(el.currentTime);
      if (stopAt.current !== null && el.currentTime >= stopAt.current) {
        el.pause();
        stopAt.current = null;
      }
      if (!el.paused) raf = requestAnimationFrame(tick);
    };
    const onPlay = () => (raf = requestAnimationFrame(tick));
    el.addEventListener("play", onPlay);
    return () => {
      el.removeEventListener("play", onPlay);
      cancelAnimationFrame(raf);
    };
  }, [ctx.detail.audioUrl]);

  const words = ctx.words;
  const width = Math.max(600, Math.ceil(dur * zoom));
  const selW = words.find((w) => w.id === sel);
  const issues = useMemo(() => {
    const out: string[] = [];
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (w.end <= w.start) out.push(`w${w.id} “${w.word}” ends before it starts`);
      const n = words[i + 1];
      if (n && n.start < w.end - 0.001) out.push(`w${w.id} “${w.word}” overlaps w${n.id} “${n.word}” by ${((w.end - n.start) * 1000).toFixed(0)} ms`);
    }
    return out;
  }, [words]);
  const setWord = (id: number, patch: Partial<{ start: number; end: number; text: string }>) =>
    ctx.editWords((ws) => {
      const w = ws.find((x) => x.id === id);
      if (!w) return;
      if (patch.start !== undefined) w.start = Math.max(0, Math.round(patch.start * 1000) / 1000);
      if (patch.end !== undefined) w.end = Math.max(0, Math.round(patch.end * 1000) / 1000);
      if (patch.text !== undefined) w.text = patch.text;
    });

  return (
    <div className="stage-page">
      <div className="stage-main">
        <div className="card">
          <h3>Narration</h3>
          {ctx.detail.audioUrl ? (
            <>
              <audio ref={audio} src={ctx.detail.audioUrl} preload="auto" />
              <div className="row">
                <button className="small" onClick={() => play(0)}>
                  ▶ Play all
                </button>
                <button className="small" onClick={() => audio.current?.pause()}>
                  ❚❚
                </button>
                <span className="muted small">
                  {fmtTime(playT ?? 0)} / {fmtTime(dur)} · {words.length} words aligned {ctx.detail.wordsEdited ? <Badge kind="warn">timings edited by hand</Badge> : null}
                </span>
                <span className="spacer" />
                <span className="small muted">zoom</span>
                <input type="range" min={30} max={400} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
              </div>
              <div className="wave-scroll">
                <div style={{ width, position: "relative" }}>
                  <WaveCanvas peaks={wave?.peaks ?? null} t0={0} t1={width / zoom} width={width} height={90} played={playT} />
                  <div className="word-lane" style={{ width }}>
                    {words.map((w) => (
                      <button
                        key={w.id}
                        className={`word-chip ${sel === w.id ? "sel" : ""} ${w.interpolated ? "interp" : ""} ${w.source === "manual" ? "manual" : ""}`}
                        style={{ left: w.start * zoom, width: Math.max(4, (w.end - w.start) * zoom) }}
                        title={`w${w.id} ${w.start.toFixed(3)}–${w.end.toFixed(3)}${w.interpolated ? " (interpolated)" : ""}`}
                        onClick={() => {
                          setSel(w.id);
                          play(w.start, w.end);
                        }}
                      >
                        {w.text}
                      </button>
                    ))}
                  </div>
                  {playT !== undefined ? <div className="playhead" style={{ left: playT * zoom }} /> : null}
                </div>
              </div>
              {waveErr ? <div className="err small">waveform: {waveErr}</div> : null}
            </>
          ) : (
            <Empty>No narration yet. Approve the script, then generate a voice or import a recording.</Empty>
          )}
        </div>

        {selW ? (
          <div className="card">
            <h3>
              Word w{selW.id} <span className="muted">“{selW.word}”</span>
            </h3>
            <div className="row">
              <Field label="Text">
                <TextIn value={selW.text} onChange={(v) => setWord(selW.id, { text: v })} />
              </Field>
              <Field label="Start (s)">
                <NumIn value={selW.start} step={0.01} onChange={(v) => v !== undefined && setWord(selW.id, { start: v })} />
              </Field>
              <Field label="End (s)">
                <NumIn value={selW.end} step={0.01} onChange={(v) => v !== undefined && setWord(selW.id, { end: v })} />
              </Field>
              <div className="nudges">
                {[-0.05, -0.01, 0.01, 0.05].map((d) => (
                  <button key={d} className="small" onClick={() => setWord(selW.id, { start: selW.start + d, end: selW.end + d })}>
                    {d > 0 ? "+" : ""}
                    {d * 1000} ms
                  </button>
                ))}
                <button className="small" onClick={() => play(Math.max(0, selW.start - 0.4), selW.end + 0.3)}>
                  ▶ in context
                </button>
              </div>
            </div>
            <p className="small muted">Edits are written to words.json (original kept as words.orig.json) and re-staged, so captions, word-pinned animation and the render all follow.</p>
          </div>
        ) : null}
        {issues.length ? (
          <div className="card warn-card">
            <b>Timing issues</b>
            <ul className="small">{issues.slice(0, 12).map((i) => <li key={i}>{i}</li>)}</ul>
          </div>
        ) : null}
      </div>

      <aside className="stage-side">
        {provider !== "import" ? <PronunciationCheck ctx={ctx} voice={provider === "kokoro" ? voice : ""} onUnconfirmed={setPronOpen} /> : null}
        <div className="card">
          <h3>Generate voice</h3>
          <Field label="Provider">
            <Select
              value={provider}
              onChange={setProvider}
              options={[...(meta?.tts ?? []).map((p) => ({ value: p.id, label: `${p.id}${p.paid ? " · PAID" : " · local"}${p.available.ok ? "" : " · unavailable"}` })), { value: "import", label: "import a recording" }]}
            />
          </Field>
          {prov && !prov.available.ok ? <p className="err small">Unavailable: {prov.available.reason}</p> : null}
          {provider === "import" ? (
            <Field label="Audio file path" hint="absolute or relative to the studio">
              <TextIn value={file} onChange={setFile} mono placeholder="/Users/me/Desktop/take3.wav" />
            </Field>
          ) : (
            <>
              <Field label="Voice">
                <TextIn value={voice} onChange={setVoice} placeholder={provider === "kokoro" ? "af_heart" : "provider default"} />
              </Field>
              <Field label="Speed">
                <NumIn value={speed} onChange={setSpeed} min={0.6} max={1.6} step={0.05} slider placeholder="1.0" />
              </Field>
            </>
          )}
          {paid ? (
            <div className="paid-guard">
              <b>Paid provider.</b> This call spends API credit
              {estimate ? (
                <>
                  : {estimate.chars} characters, estimated <b>{estimate.estCostUsd === null ? "unknown cost" : `$${estimate.estCostUsd.toFixed(4)}`}</b>
                </>
              ) : null}
              . Requires the key in <code>.env</code>.
              <label className="check">
                <input type="checkbox" checked={allowPaid} onChange={(e) => setAllowPaid(e.target.checked)} /> I authorize this one paid call
              </label>
              <Field label={`Type “${provider}” to confirm`}>
                <TextIn value={confirm} onChange={setConfirm} mono />
              </Field>
            </div>
          ) : null}
          <div className="row">
            <button className="primary" disabled={(paid && (!allowPaid || confirm !== provider)) || (provider === "import" && !file) || (provider !== "import" && pronOpen > 0)} title={provider !== "import" && pronOpen > 0 ? "answer the pronunciation check first" : ""} onClick={generate}>
              {provider === "import" ? "Import + align" : "Generate + align"}
            </button>
            <button onClick={() => ctx.runJob("align")} disabled={!ctx.detail.audioUrl}>
              Re-align
            </button>
          </div>
          <p className="small muted">
            Script approval: <ApprovalBadge state={ctx.detail.approvals.script} /> — required before generating.
          </p>
        </div>
        <div className="card">
          <h3>Voice approval</h3>
          <p className="small">Approve the take before storyboarding. Any re-generation or timing edit makes it stale.</p>
          <div className="row">
            <ApprovalBadge state={ctx.detail.approvals.voice} />
            {ctx.detail.approvals.voice.state === "approved" ? (
              <button className="small" onClick={() => ctx.approve("voice", false)}>
                Unapprove
              </button>
            ) : (
              <button className="primary small" disabled={!ctx.detail.audioUrl} onClick={() => ctx.approve("voice", true)}>
                Approve voice
              </button>
            )}
          </div>
          {ctx.detail.wordsEdited ? (
            <button
              className="small"
              onClick={() =>
                api("POST", `/api/projects/${ctx.id}/words/restore`)
                  .then(() => ctx.notify("Original word timings restored"))
                  .catch((e) => ctx.notify((e as Error).message, "err"))
              }
            >
              Restore aligned timings
            </button>
          ) : null}
        </div>
      </aside>
    </div>
  );
};
