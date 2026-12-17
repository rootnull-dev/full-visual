import React, { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { Ctx } from "../ProjectView";
import { Badge, TextIn } from "../ui";

type Item = { word: string; count: number; reason: "unknown" | "guessed" | "saved"; phonemes: string | null; status: "confirmed" | "needs-answer"; say?: string | null; scope?: "project" | "shared" | "common" };
type Report = { voice: string; lang: string; checked: boolean; items: Item[]; unconfirmed: number };

/**
 * Pronunciation check (before every voice run): words the local voice doesn't know or would guess
 * (names, brands, codes) must be answered — respelled (ZEE-oh-er) or confirmed as fine — before Generate voice.
 * Samples are local Kokoro only.
 */
export const PronunciationCheck: React.FC<{ ctx: Ctx; voice: string; onUnconfirmed: (n: number) => void }> = ({ ctx, voice, onUnconfirmed }) => {
  const [rep, setRep] = useState<Report | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState<Record<string, string>>({});
  const [playing, setPlaying] = useState<string | null>(null);
  /** starter-pack words the user wants to answer themselves */
  const [reopened, setReopened] = useState<Set<string>>(new Set());
  const audio = useRef<HTMLAudioElement | null>(null);
  const scriptKey = JSON.stringify(ctx.detail.approvals.script);

  const load = useCallback(() => {
    setBusy(true);
    api<Report>("GET", `/api/projects/${ctx.id}/pronounce${voice ? `?voice=${encodeURIComponent(voice)}` : ""}`)
      .then((r) => {
        setRep(r);
        setErr(null);
        onUnconfirmed(r.unconfirmed);
      })
      .catch((e) => setErr((e as Error).message))
      .finally(() => setBusy(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.id, voice]);
  useEffect(load, [load, scriptKey]);

  const hear = async (word: string, value: string | null | undefined) => {
    setPlaying(word);
    try {
      const r = await api<{ url: string; using: string }>("POST", "/api/pronounce/sample", { word, say: value, voice: rep?.voice, project: ctx.id });
      audio.current?.pause();
      audio.current = new Audio(r.url);
      await audio.current.play();
    } catch (e) {
      ctx.notify((e as Error).message, "err");
    } finally {
      setPlaying(null);
    }
  };
  const save = async (word: string, value: string | null, scope: "shared" | "project") => {
    try {
      await api("POST", "/api/pronounce", { word, say: value, scope, project: ctx.id });
      ctx.notify(`${word}: ${value === null ? "voice's reading confirmed" : `say “${value}”`} (${scope === "shared" ? "all videos" : "this video"})`);
      load();
    } catch (e) {
      ctx.notify((e as Error).message, "err");
    }
  };
  const forget = async (it: Item) => {
    try {
      await api("DELETE", "/api/pronounce", { word: it.word, scope: it.scope ?? "shared", project: ctx.id });
      load();
    } catch (e) {
      ctx.notify((e as Error).message, "err");
    }
  };

  const open = rep?.items.filter((i) => i.status === "needs-answer" || (i.scope === "common" && reopened.has(i.word))) ?? [];
  const done = rep?.items.filter((i) => i.status === "confirmed" && !(i.scope === "common" && reopened.has(i.word))) ?? [];
  return (
    <div className={`card ${open.length ? "warn-card" : ""}`}>
      <h3>
        Pronunciation check {rep ? open.length ? <Badge kind="warn">{open.length} to answer</Badge> : <Badge kind="ok">ready</Badge> : null}
      </h3>
      {err ? <p className="err small">{err}</p> : null}
      {rep && !rep.checked ? <p className="small">This voice's language isn't checked automatically. Check names, brands and codes by ear before generating.</p> : null}
      {rep && rep.checked && !rep.items.length ? <p className="small muted">No unusual words in the script.</p> : null}
      {open.length ? <p className="small">The voice doesn't know these words, or would guess them. Write how each is said (capitals = stressed part, e.g. ZEE-oh-er) or confirm its own reading. Generate voice stays off until every word has an answer.</p> : null}
      {open.map((it) => (
        <div className="checks" key={it.word}>
          <div className="row">
            <b>{it.word}</b>
            {it.count > 1 ? <span className="small muted">×{it.count}</span> : null}
            {it.scope === "common" ? <Badge>starter pack: {it.say === null ? "voice's own reading" : `“${it.say}”`}</Badge> : <Badge kind={it.reason === "unknown" ? "err" : "warn"}>{it.reason === "unknown" ? "unknown to the voice" : "guessed"}</Badge>}
            <span className="spacer" />
            <button className="small" disabled={playing === it.word} onClick={() => hear(it.word, null)} title="the voice's own reading">
              ▶ as is
            </button>
          </div>
          {it.phonemes ? <span className="small muted mono">current reading /{it.phonemes}/</span> : null}
          <div className="row">
            <TextIn value={say[it.word] ?? ""} onChange={(v) => setSay((s) => ({ ...s, [it.word]: v }))} placeholder="how it's said, e.g. ZEE-oh-er" />
            <button className="small" disabled={!say[it.word]?.trim() || playing === it.word} onClick={() => hear(it.word, say[it.word].trim())}>
              ▶ hear
            </button>
          </div>
          <div className="row">
            <button className="primary small" disabled={!say[it.word]?.trim()} onClick={() => save(it.word, say[it.word].trim(), "shared")}>
              Save for all videos
            </button>
            <button className="small" disabled={!say[it.word]?.trim()} onClick={() => save(it.word, say[it.word].trim(), "project")}>
              This video only
            </button>
            <button className="small" onClick={() => save(it.word, null, "shared")} title="the voice already says it right">
              Sounds right
            </button>
          </div>
        </div>
      ))}
      {done.length ? (
        <>
          <p className="small muted">Saved answers used in this script:</p>
          {done.map((it) => (
            <div className="row" key={it.word}>
              <b className="small">{it.word}</b>
              <span className="small">{it.say === null ? "voice's own reading" : `“${it.say}”`}</span>
              <span className="small muted">{it.scope === "project" ? "this video" : it.scope === "common" ? "starter pack" : "all videos"}</span>
              <span className="spacer" />
              <button className="small" disabled={playing === it.word} onClick={() => hear(it.word, undefined)}>
                ▶
              </button>
              {it.scope === "common" ? (
                <button className="small" onClick={() => setReopened((s) => new Set(s).add(it.word))} title="the starter pack is wrong for you: give your own answer (it overrides the pack)">
                  Change
                </button>
              ) : (
                <button className="small" onClick={() => forget(it)} title="remove the saved answer (it will be asked again)">
                  ×
                </button>
              )}
            </div>
          ))}
        </>
      ) : null}
      <div className="row">
        <button className="small" disabled={busy} onClick={load}>
          {busy ? "Checking…" : "Re-check script"}
        </button>
        {rep ? <span className="small muted">voice {rep.voice}</span> : null}
      </div>
    </div>
  );
};
