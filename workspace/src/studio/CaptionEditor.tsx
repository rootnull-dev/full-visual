import React, { useMemo } from "react";
import type { ResolvedProject } from "../../../src/storyboard/timeline";
import { projectCaptionPreset } from "../../../src/components/captions/presets";
import type { Ctx } from "../ProjectView";
import { Badge, Field, NumIn, Select, TextIn, Toggle, useMeta } from "../ui";
import { usePhrases, type Sel } from "./Timeline";

/**
 * Caption editor: phrase spacing (segmentation), line breaks, keyword highlights, per-scene placement and word sync.
 * Phrases are computed by the same segmenter the caption track, QA and SRT export use.
 */
export const CaptionEditor: React.FC<{ ctx: Ctx; resolved: ResolvedProject; sceneId: string; sel: Sel | null; onSel: (s: Sel) => void; seek: (f: number) => void; playSec: number; locked: boolean }> = ({ ctx, resolved, sceneId, sel, onSel, seek, playSec, locked }) => {
  const meta = useMeta();
  const { draft, words } = ctx;
  const fps = resolved.fps;
  const phrases = usePhrases(draft, resolved, words);
  const preset = projectCaptionPreset(draft.captions ?? {}, resolved.brandProfile as Parameters<typeof projectCaptionPreset>[1]);
  const basePreset = meta?.captionPresets[resolved.brandProfile?.captions?.preset ?? draft.captions?.preset ?? "reference"];
  const keywords = new Set<number>(draft.captions?.keywords ?? []);
  const breaks = new Set<number>(draft.captions?.breaksBefore ?? []);
  const wordMap = useMemo(() => new Map(words.map((w) => [w.id, w])), [words]);
  const si = draft.scenes.findIndex((s) => s.id === sceneId);
  const rs = resolved.scenes[si];
  const scene = draft.scenes[si];
  const scenePhrases = phrases.map((p, i) => ({ p, i })).filter(({ p }) => p.start * fps >= rs.startFrame - 1 && p.start * fps < rs.endFrame);
  const selWordId = sel?.kind === "word" ? sel.id : null;
  const selWord = selWordId !== null ? wordMap.get(selWordId) : undefined;

  const toggleList = (key: "keywords" | "breaksBefore", id: number) =>
    ctx.edit((d) => {
      d.captions = { enabled: true, preset: "reference", keywords: [], breaksBefore: [], ...(d.captions ?? {}) };
      const set = new Set<number>(d.captions[key]);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      d.captions[key] = [...set].sort((a, b) => a - b);
    });
  const setSeg = (k: "maxWords" | "maxChars" | "pauseSec", v: number | undefined) =>
    ctx.edit((d) => {
      d.captions = { enabled: true, preset: "reference", keywords: [], breaksBefore: [], ...(d.captions ?? {}) };
      const seg = { ...(d.captions.segment ?? {}) };
      if (v === undefined) delete seg[k];
      else seg[k] = v;
      if (Object.keys(seg).length) d.captions.segment = seg;
      else delete d.captions.segment;
    });

  // checks: overlapping word timings, caption band vs protected regions, long phrases
  const checks = useMemo(() => {
    const out: Array<{ level: "warn" | "err"; msg: string }> = [];
    const sceneWordsList = words.filter((w) => w.start * fps >= rs.startFrame - 1 && w.start * fps < rs.endFrame);
    for (let i = 0; i < sceneWordsList.length - 1; i++) {
      const a = sceneWordsList[i];
      const b = sceneWordsList[i + 1];
      if (b.start < a.end - 0.001) out.push({ level: "err", msg: `w${a.id} “${a.word}” overlaps w${b.id} “${b.word}” by ${Math.round((a.end - b.start) * 1000)} ms` });
    }
    if (!rs.captions.hidden) {
      const base = rs.captions.baselineY ?? preset.baselineY;
      const top = base - preset.fontSize;
      const bottom = base + preset.lineHeight + preset.fontSize * 0.35; // lineHeight is in design px
      const left = (resolved.width - preset.maxWidth) / 2;
      const right = left + preset.maxWidth;
      for (const p of rs.protect) {
        if (p.y < bottom && p.y + p.h > top && p.x < right && p.x + p.w > left) out.push({ level: "warn", msg: `caption band (y ${Math.round(top)}–${Math.round(bottom)}) overlaps protected region${p.label ? ` “${p.label}”` : ""} (y ${p.y}–${p.y + p.h})` });
      }
      if (bottom > resolved.height - 300) out.push({ level: "warn", msg: `caption band reaches y ${Math.round(bottom)} — inside the bottom platform UI zone` });
    }
    for (const { p, i } of scenePhrases) {
      const chars = p.wordIds.map((id) => wordMap.get(id)?.text ?? "").join(" ").length;
      if (chars > preset.maxCharsPerLine * 2) out.push({ level: "warn", msg: `phrase ${i + 1} has ${chars} characters (> 2 lines of ${preset.maxCharsPerLine})` });
    }
    return out;
  }, [words, rs, preset, resolved.width, resolved.height, scenePhrases, wordMap, fps]);

  return (
    <div className="captions-ed">
      <div className="grid2">
        <Field label="Captions">
          <Toggle value={draft.captions?.enabled ?? true} onChange={(v) => ctx.edit((d) => void (d.captions = { ...(d.captions ?? {}), enabled: v }))} label={draft.captions?.enabled === false ? "off" : "on"} />
        </Field>
        <Field label="Preset" hint={resolved.brandProfile?.captions?.preset ? `brand forces “${resolved.brandProfile.captions.preset}”` : undefined}>
          <Select value={draft.captions?.preset ?? "reference"} options={Object.keys(meta?.captionPresets ?? {})} onChange={(v) => ctx.edit((d) => void (d.captions = { ...(d.captions ?? {}), preset: v }))} />
        </Field>
        <Field label="Max words / phrase" hint={`preset ${basePreset?.segment.maxWords ?? "?"}`}>
          <NumIn value={draft.captions?.segment?.maxWords} min={1} max={12} slider placeholder={String(basePreset?.segment.maxWords ?? "")} onChange={(v) => setSeg("maxWords", v)} />
        </Field>
        <Field label="Max characters / phrase" hint={`preset ${basePreset?.segment.maxChars ?? "?"}`}>
          <NumIn value={draft.captions?.segment?.maxChars} min={8} max={80} slider placeholder={String(basePreset?.segment.maxChars ?? "")} onChange={(v) => setSeg("maxChars", v)} />
        </Field>
        <Field label="New phrase after pause (s)" hint={`preset ${basePreset?.segment.pauseSec ?? "?"}`}>
          <NumIn value={draft.captions?.segment?.pauseSec} min={0.05} max={1.5} step={0.01} slider placeholder={String(basePreset?.segment.pauseSec ?? "")} onChange={(v) => setSeg("pauseSec", v)} />
        </Field>
        <Field label={`Scene “${sceneId}” placement`}>
          <div className="row tight">
            <Toggle value={!!scene.captions?.hidden} disabled={locked} onChange={(v) => ctx.edit((d) => void (d.scenes[si].captions = { ...(d.scenes[si].captions ?? {}), hidden: v }))} label="hide" />
            <Select value={scene.captions?.tone ?? ""} disabled={locked} options={["dark", "light"]} empty="tone: auto" onChange={(v) => ctx.edit((d) => void (d.scenes[si].captions = { ...(d.scenes[si].captions ?? {}), tone: v || undefined }))} />
          </div>
        </Field>
        <Field label="Baseline Y (px)" hint={`preset ${preset.baselineY}`}>
          <NumIn value={scene.captions?.baselineY} min={300} max={1800} slider disabled={locked} placeholder={String(preset.baselineY)} onChange={(v) => ctx.edit((d) => void (d.scenes[si].captions = { ...(d.scenes[si].captions ?? {}), baselineY: v }))} />
        </Field>
      </div>

      {checks.length ? (
        <div className="checks">
          {checks.map((c, i) => (
            <div key={i} className={`small ${c.level}`}>
              {c.level === "err" ? "✕" : "!"} {c.msg}
            </div>
          ))}
        </div>
      ) : (
        <div className="small ok-line">No timing overlaps · caption band clear of protected regions</div>
      )}

      <h4>
        Phrases in this scene <span className="muted small">click a word = keyword highlight · ⏎ = start a new phrase here · double-click = edit timing</span>
      </h4>
      <div className="phrases">
        {scenePhrases.map(({ p, i }) => (
          <div key={i} className={`phrase ${sel?.kind === "phrase" && sel.index === i ? "sel" : ""}`}>
            <button className="link mono small" onClick={() => { onSel({ kind: "phrase", index: i }); seek(Math.round(p.start * fps)); }}>
              {p.start.toFixed(2)}s
            </button>
            {p.wordIds.map((id) => {
              const w = wordMap.get(id)!;
              return (
                <span key={id} className="pw">
                  <button
                    className={`pw-break ${breaks.has(id) ? "on" : ""}`}
                    title={breaks.has(id) ? "remove forced phrase break" : "force a new phrase to start at this word"}
                    onClick={() => toggleList("breaksBefore", id)}
                  >
                    ⏎
                  </button>
                  <button
                    className={`pw-word ${keywords.has(id) ? "kw" : ""} ${selWordId === id ? "sel" : ""}`}
                    title={`w${id} ${w.start.toFixed(2)}–${w.end.toFixed(2)} · click: keyword · double-click: timing`}
                    onClick={() => toggleList("keywords", id)}
                    onDoubleClick={() => {
                      onSel({ kind: "word", id });
                      seek(Math.round(w.start * fps));
                    }}
                  >
                    {w.text}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>

      {selWord ? (
        <div className="word-edit">
          <b>
            w{selWord.id} “{selWord.word}”
          </b>{" "}
          {selWord.source === "manual" ? <Badge kind="warn">edited</Badge> : null}
          <div className="row">
            <Field label="Text">
              <TextIn value={selWord.text} onChange={(v) => ctx.editWords((ws) => void (ws.find((x) => x.id === selWord.id)!.text = v))} />
            </Field>
            <Field label="Start">
              <NumIn value={selWord.start} step={0.01} onChange={(v) => v !== undefined && ctx.editWords((ws) => void (ws.find((x) => x.id === selWord.id)!.start = Math.round(v * 1000) / 1000))} />
            </Field>
            <Field label="End">
              <NumIn value={selWord.end} step={0.01} onChange={(v) => v !== undefined && ctx.editWords((ws) => void (ws.find((x) => x.id === selWord.id)!.end = Math.round(v * 1000) / 1000))} />
            </Field>
            <button className="small" onClick={() => ctx.editWords((ws) => {
              const x = ws.find((q) => q.id === selWord.id)!;
              x.start = Math.round(playSec * 1000) / 1000;
            })}>
              start = playhead
            </button>
          </div>
          <p className="small muted">Word timing drives captions and every word-pinned animation. Edits save to words.json (original kept).</p>
        </div>
      ) : null}
    </div>
  );
};
