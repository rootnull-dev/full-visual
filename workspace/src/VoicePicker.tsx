import React, { useEffect, useMemo, useRef, useState } from "react";
import { api, useFetch } from "./api";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type BrandRaw = Record<string, any>;
type Voice = { provider: string; id: string; name: string; lang: string; accent: string | null; gender: "female" | "male" | null; grade: string | null; paid: boolean; note?: string; tags: string[]; measured: boolean };
type Catalogue = {
  languages: Array<{ lang: string; label: string; glyph: string; available: boolean; reason?: string }>;
  voices: Voice[];
  paid: Array<Voice & { available: { ok: boolean; reason?: string } }>;
};

/**
 * Brand voice picker: local Kokoro voices grouped by language → accent → gender, with ▶ samples synthesized locally
 * (cached by voice + speed + text). Paid voices are listed separately and never sampled.
 * Saves into the brand's `voice {provider, voice, speed}`, which `fv voice` uses by default.
 */
export const VoicePicker: React.FC<{ draft: BrandRaw; set: (fn: (b: BrandRaw) => void) => void }> = ({ draft, set }) => {
  const cat = useFetch<Catalogue>("/api/voices");
  const cur = draft.voice as { provider?: string; voice?: string; speed?: number } | undefined;
  const curVoice = cat.data?.voices.find((v) => v.provider === cur?.provider && v.id === cur?.voice);
  const [lang, setLang] = useState<string | null>(null);
  const [accent, setAccent] = useState<string | null>(null);
  const [gender, setGender] = useState<"all" | "female" | "male">("all");
  const [playing, setPlaying] = useState<{ id: string; state: "gen" | "play" } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [liveTags, setLiveTags] = useState<Record<string, string[]>>({});
  const audio = useRef<HTMLAudioElement | null>(null);
  const speed = cur?.speed ?? 1;

  useEffect(() => {
    if (!lang && cat.data) setLang(curVoice?.lang ?? "en");
  }, [cat.data, curVoice, lang]);
  const langVoices = useMemo(() => (cat.data?.voices ?? []).filter((v) => v.lang === lang), [cat.data, lang]);
  const accents = useMemo(() => [...new Set(langVoices.map((v) => v.accent).filter(Boolean))] as string[], [langVoices]);
  useEffect(() => {
    if (accents.length && (!accent || !accents.includes(accent))) setAccent(curVoice?.lang === lang && curVoice?.accent ? curVoice.accent : accents[0]);
  }, [accents, accent, curVoice, lang]);
  const shown = langVoices
    .filter((v) => accents.length < 2 || v.accent === accent)
    .filter((v) => gender === "all" || v.gender === gender)
    .sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade) || a.name.localeCompare(b.name));

  const play = async (v: Voice) => {
    setErr(null);
    audio.current?.pause();
    if (playing?.id === v.id && playing.state === "play") return setPlaying(null);
    setPlaying({ id: v.id, state: "gen" });
    try {
      const r = await api<{ url: string; cached: boolean; tags: string[] }>("POST", "/api/voices/sample", { voice: v.id, speed });
      setLiveTags((m) => ({ ...m, [v.id]: r.tags }));
      const a = new Audio(r.url);
      audio.current = a;
      a.onended = () => setPlaying(null);
      setPlaying({ id: v.id, state: "play" });
      await a.play();
    } catch (e) {
      setErr((e as Error).message);
      setPlaying(null);
    }
  };
  const choose = (v: Voice) => set((b) => void (b.voice = { provider: v.provider, voice: v.id || undefined, speed: b.voice?.speed ?? 1 }));

  const unavailable = (cat.data?.languages ?? []).filter((l) => !l.available);
  return (
    <div className="card voice-ed">
      <h4>Voice</h4>
      {cat.error ? <div className="err small">{cat.error}</div> : null}
      <div className="row wrap">
        {(cat.data?.languages ?? [])
          .filter((l) => l.available)
          .map((l) => (
            <button key={l.lang} className={`lang-chip ${lang === l.lang ? "sel" : ""}`} onClick={() => setLang(l.lang)}>
              <i>{l.glyph}</i>
              {l.label}
            </button>
          ))}
      </div>
      <div className="row wrap voice-filters">
        {accents.length > 1
          ? accents.map((a) => (
              <button key={a} className={`lang-chip ${accent === a ? "sel" : ""}`} onClick={() => setAccent(a)}>
                {a}
              </button>
            ))
          : null}
        <span style={{ flex: 1 }} />
        <div className="seg">
          {(["all", "male", "female"] as const).map((g) => (
            <button key={g} className={gender === g ? "on" : ""} onClick={() => setGender(g)}>
              {g[0].toUpperCase() + g.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div className="voice-grid">
        {shown.map((v) => {
          const sel = cur?.provider === v.provider && cur?.voice === v.id;
          const tags = liveTags[v.id] ?? v.tags;
          return (
            <div key={v.id} className={`voice-card ${sel ? "sel" : ""}`} onClick={() => choose(v)} role="button">
              <button
                className={`play ${playing?.id === v.id ? playing.state : ""}`}
                title="play a local sample (Kokoro, free)"
                onClick={(e) => {
                  e.stopPropagation();
                  void play(v);
                }}
              >
                {playing?.id === v.id ? (playing.state === "gen" ? "…" : "■") : "▶"}
              </button>
              <div>
                <b>{v.name}</b> <span className="muted small mono">{v.id}</span>
                <div className="tags">{tags.length ? tags.map((t) => <span key={t}>{t}</span>) : <span className="muted">play to measure</span>}</div>
              </div>
            </div>
          );
        })}
      </div>
      {err ? <div className="err small">{err}</div> : null}
      <p className="small muted">
        Tags are measured from each local sample (pitch, pitch movement, pace) plus Kokoro's published quality grade. Samples are generated on this machine and cached; the first sample of a voice
        downloads its ~0.5 MB voice pack from the Kokoro repository.
        {unavailable.length ? ` Not installed here: ${unavailable.map((l) => `${l.label} (${l.reason ?? "missing"})`).join(", ")}.` : ""}
      </p>
      <div className="look-rows" style={{ marginTop: 4 }}>
        <span className="look-label">Speed</span>
        <div className="row">
          <input
            type="range"
            min={0.6}
            max={1.6}
            step={0.05}
            value={speed}
            onChange={(e) => set((b) => void (b.voice = { provider: b.voice?.provider ?? "kokoro", voice: b.voice?.voice ?? "af_heart", ...(b.voice ?? {}), speed: Number(e.target.value) }))}
            style={{ width: 260 }}
          />
          <span>Brand default ({speed.toFixed(2)}×)</span>
          {cur ? (
            <button className="small" onClick={() => set((b) => void delete b.voice)}>
              clear voice
            </button>
          ) : null}
        </div>
      </div>
      <details className="paid-voices">
        <summary>
          Paid voices <span className="badge warn">paid · needs key + approval</span>
        </summary>
        <p className="small muted">Choosing one only stores it in the brand. Generating narration with it still needs the key in .env and your explicit approval (`fv voice --allow-paid`). No samples are played for paid voices.</p>
        <div className="voice-grid">
          {(cat.data?.paid ?? []).map((v) => {
            const sel = cur?.provider === v.provider && (cur?.voice ?? "") === v.id;
            return (
              <div key={`${v.provider}-${v.id}`} className={`voice-card paid ${sel ? "sel" : ""}`} onClick={() => choose(v)} role="button">
                <span className="play off">$</span>
                <div>
                  <b>{v.name}</b> <span className="muted small mono">{v.provider}</span>
                  <div className="tags">
                    <span>{v.available.ok ? "key set" : "no key"}</span>
                    {v.note ? <span>{v.note}</span> : null}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
};

const gradeRank = (g: string | null) => (g ? "ABCDF".indexOf(g[0]) * 3 + (g[1] === "+" ? 0 : g[1] === "-" ? 2 : 1) : 99);
