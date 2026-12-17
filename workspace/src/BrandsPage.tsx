import React, { useEffect, useMemo, useState } from "react";
import { Player } from "@remotion/player";
import { api, useFetch, useLive } from "./api";
import { ColorIn, Field, NumIn, Select, TextIn, Toggle, useMeta } from "./ui";
import { Production } from "../../src/compositions/Production";
import { BrandSchema, type Brand, type BrandBackground, type BrandLines, type KeywordStyle } from "../../src/schemas/brand";
import { CharacterSchema, type Character } from "../../src/schemas/character";
import { ProjectSchema } from "../../src/schemas/storyboard";
import { resolveProject, effectivePresenter, type ResolvedProject } from "../../src/storyboard/timeline";
import type { Word } from "../../src/schemas/words";
import { applyAccent, applyPaperInk, applyStyle, isLightHex, mixHex, type BrandStyleDef } from "../../src/components/backgrounds/brandStyles";
import { VoicePicker } from "./VoicePicker";
import { SoundPrefsCard } from "./SoundPrefs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type BrandRaw = Record<string, any>;
const COLOR_KEYS = ["accent", "accentDeep", "contrast", "warn", "danger", "info", "bg", "ink", "inkMuted"];
const CAPTION_COLOR_KEYS = ["active", "context", "keywordText", "selectionFill", "selectionStroke", "handleFill", "handleRing"];
const ProductionAny = Production as unknown as React.FC<Record<string, unknown>>;

const mix = mixHex;
const isLight = isLightHex;

/* ---------- presets (original palettes) ---------- */
type LookPreset = { id: string; label: string; paper: string; ink: string; accent: string; background: BrandBackground; lines: BrandLines; keyword: KeywordStyle };
const PRESETS: LookPreset[] = [
  { id: "paper", label: "Paper", paper: "#F7F6F0", ink: "#17171B", accent: "#2F5BEA", background: "grid", lines: "light", keyword: "marker" },
  { id: "gallery", label: "Gallery", paper: "#EDEDF1", ink: "#111114", accent: "#6D4AFF", background: "plain", lines: "light", keyword: "box" },
  { id: "butter", label: "Butter", paper: "#FFF3D2", ink: "#1F1A10", accent: "#E8456B", background: "dots", lines: "medium", keyword: "underline" },
  { id: "night", label: "Night", paper: "#0B0B0F", ink: "#F2F2F0", accent: "#C6F432", background: "grid", lines: "light", keyword: "box" },
  { id: "navy", label: "Navy", paper: "#0E1630", ink: "#EEF2FF", accent: "#F5A524", background: "dots", lines: "light", keyword: "color" },
  { id: "plum", label: "Plum", paper: "#1C1127", ink: "#F6EEFF", accent: "#35D0E0", background: "mat", lines: "light", keyword: "italic" },
];
const ACCENTS = ["#2F5BEA", "#D85BE0", "#F2452E", "#E8456B", "#F5A524", "#22A45D", "#6D4AFF", "#2A2A30", "#C6F432"];
const PAPER_INK: Array<[string, string]> = [
  ["#FFFFFF", "#111114"],
  ["#F7F6F0", "#17171B"],
  ["#FFF3D2", "#1F1A10"],
  ["#1A1A1F", "#F2F2F0"],
  ["#0E1630", "#EEF2FF"],
  ["#0D1F17", "#ECF7F0"],
];
const BACKGROUNDS: Array<{ id: BrandBackground; label: string }> = [
  { id: "stage", label: "Cinematic" },
  { id: "plain", label: "Plain" },
  { id: "grid", label: "Grid" },
  { id: "dots", label: "Dots" },
  { id: "mat", label: "Cutting mat" },
];
const KEYWORDS: KeywordStyle[] = ["italic", "color", "underline", "marker", "box"];

/** Brand profiles (brands/<id>.json): look (paper, ink, backdrop, keyword style), presenter, captions, handle, voice. */
export const BrandsPage: React.FC = () => {
  const list = useFetch<Array<{ id: string; raw: BrandRaw }>>("/api/brands");
  const projects = useFetch<Array<{ id: string; title: string; brand: string }>>("/api/projects");
  useLive((e) => e.type === "brands" && list.reload());
  const [sel, setSel] = useState<string | null>(null);
  const [draft, setDraft] = useState<BrandRaw | null>(null);
  const [state, setState] = useState<{ kind: "idle" | "saving" | "saved" | "error"; msg?: string }>({ kind: "idle" });
  const [newId, setNewId] = useState("");
  const saved = list.data?.find((x) => x.id === sel)?.raw;
  const dirty = !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(saved);

  useEffect(() => {
    if (!sel && list.data?.length) setSel(list.data[0].id);
  }, [list.data, sel]);
  useEffect(() => {
    if (saved) setDraft(structuredClone(saved));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, list.data]);

  const save = async (b: BrandRaw) => {
    setState({ kind: "saving" });
    try {
      // drop empty strings so optional fields fall back to the theme defaults
      const clean = JSON.parse(JSON.stringify(b, (_k, v) => (v === "" ? undefined : v)));
      await api("PUT", `/api/brands/${clean.id}`, { brand: clean });
      setState({ kind: "saved", msg: "Saved — projects using this brand were re-staged" });
      list.reload();
    } catch (e) {
      setState({ kind: "error", msg: (e as Error).message });
    }
  };
  const set = (fn: (b: BrandRaw) => void) => {
    if (!draft) return;
    const n = structuredClone(draft);
    fn(n);
    setDraft(n);
    setState({ kind: "idle" });
  };
  const usedBy = (projects.data ?? []).filter((p) => p.brand === sel);

  return (
    <div className="page brands">
      <header className="page-head">
        <div>
          <h1>Brands</h1>
          <p className="muted">A brand is a reusable look — paper, ink, backdrop pattern, accent, keyword style and presenter. Every project using it renders with it.</p>
        </div>
      </header>
      <div className="brand-layout">
        <aside className="card brand-list">
          {(list.data ?? []).map((b) => (
            <button
              key={b.id}
              className={`brand-item ${sel === b.id ? "sel" : ""}`}
              onClick={() => {
                if (dirty && !confirm("Discard unsaved brand changes?")) return;
                setSel(b.id);
              }}
            >
              <span className="swatches">
                {["bg", "accent", "ink"].map((k) => (
                  <i key={k} style={{ background: b.raw.colors?.[k] ?? "#333" }} />
                ))}
              </span>
              {b.raw.name ?? b.id}
            </button>
          ))}
          <div className="row">
            <TextIn value={newId} onChange={(v) => setNewId(v.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="new-brand-id" mono />
            <button
              className="small"
              disabled={!newId || !!list.data?.some((b) => b.id === newId)}
              onClick={async () => {
                const base = structuredClone(draft ?? { version: 1, colors: {}, captions: { colors: {} } });
                await save({ ...base, id: newId, name: newId });
                setSel(newId);
                setNewId("");
              }}
            >
              + New (copy)
            </button>
          </div>
        </aside>
        {draft ? (
          <div className="brand-main">
            <div className="brand-phone-col">
              <BrandLivePreview brand={draft} />
              <div className="small muted">
                Live render of this brand (real composition, not a mock).{" "}
                {usedBy.length ? `Used by ${usedBy.length} project${usedBy.length > 1 ? "s" : ""}: ${usedBy.map((p) => p.id).join(", ")}.` : "No project uses it yet — pick it in a project's settings."}
              </div>
            </div>
            <div className="brand-edit">
              <StylePicker draft={draft} set={set} />
              <LookEditor draft={draft} set={set} />
              <PresenterPicker draft={draft} set={set} />
              <VoicePicker draft={draft} set={set} />
              <SoundPrefsCard draft={draft} set={set} />
              <Advanced draft={draft} set={set} />
            </div>
          </div>
        ) : null}
      </div>
      {dirty || state.kind === "error" || state.kind === "saved" ? (
        <div className="savebar">
          <span>{dirty ? "Unsaved changes" : state.kind === "saved" ? state.msg : ""}</span>
          {state.kind === "error" ? <span className="err small">{state.msg}</span> : null}
          {dirty ? (
            <>
              <button onClick={() => saved && (setDraft(structuredClone(saved)), setState({ kind: "idle" }))}>Revert</button>
              <button className="primary" disabled={state.kind === "saving"} onClick={() => draft && save(draft)}>
                {state.kind === "saving" ? "Saving…" : "Save brand"}
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

/* ---------- drawing styles ---------- */
type StyleCard = BrandStyleDef & { thumb: string | null };
const StylePicker: React.FC<{ draft: BrandRaw; set: (fn: (b: BrandRaw) => void) => void }> = ({ draft, set }) => {
  const styles = useFetch<StyleCard[]>("/api/styles");
  const cur = draft.look?.style ?? "studio";
  return (
    <div className="card">
      <h4>Look — drawing style</h4>
      <div className="style-grid">
        {(styles.data ?? []).map((st) => (
          <button key={st.id} className={`style-card ${cur === st.id ? "sel" : ""}`} title={st.blurb} onClick={() => set((b) => applyStyle(b, st.id))}>
            <span className="style-thumb">{st.thumb ? <img src={st.thumb} alt={st.label} /> : <span className="small muted">no still yet</span>}</span>
            <b>{st.label}</b>
          </button>
        ))}
      </div>
      <p className="small muted">
        {(styles.data ?? []).find((s) => s.id === cur)?.blurb ?? ""} Thumbnails are real renders of the keyboard project in each style (<span className="mono">fv style-sheet</span>). Picking a style sets its palette, backdrop and keyword treatment — adjust them below.
      </p>
    </div>
  );
};

/* ---------- look editor ---------- */
const LookEditor: React.FC<{ draft: BrandRaw; set: (fn: (b: BrandRaw) => void) => void }> = ({ draft, set }) => {
  const paper = draft.colors?.bg ?? "#08080C";
  const ink = draft.colors?.ink ?? "#F4F5F7";
  const accent = draft.colors?.accent ?? "#56C98B";
  const look = { background: "stage", lines: "light", ...(draft.look ?? {}) } as { preset?: string; background: BrandBackground; lines: BrandLines; keyword?: KeywordStyle };
  const setLook = (patch: Partial<typeof look>) => set((b) => void (b.look = { background: "stage", lines: "light", ...(b.look ?? {}), ...patch }));
  return (
    <div className="card look-ed">
      <div className="grid4">
        <Field label="Name">
          <TextIn value={draft.name} onChange={(v) => set((b) => void (b.name = v))} />
        </Field>
        <Field label="Id">
          <span className="mono">{draft.id}</span>
        </Field>
      </div>
      <div className="look-label" style={{ marginTop: 14 }}>Palettes</div>
      <div className="look-presets">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            className={`look-chip ${look.preset === p.id ? "sel" : ""}`}
            onClick={() =>
              set((b) => {
                applyPaperInk(b, p.paper, p.ink);
                applyAccent(b, p.accent);
                b.look = { ...(b.look ?? {}), preset: p.id, background: p.background, lines: p.lines, keyword: p.keyword };
              })
            }
          >
            <span className="look-dot" style={{ background: p.paper, borderColor: mix(p.paper, p.ink, 0.25) }}>
              <i style={{ background: p.accent }} />
            </span>
            {p.label}
          </button>
        ))}
      </div>
      <div className="look-rows">
        <span className="look-label">Colours</span>
        <div className="row tight wrap">
          {PAPER_INK.map(([pp, ii]) => (
            <button key={pp} className={`aa ${pp === paper && ii === ink ? "sel" : ""}`} style={{ background: pp, color: ii }} onClick={() => set((b) => applyPaperInk(b, pp, ii))}>
              Aa
            </button>
          ))}
        </div>
        <span className="look-label">Paper</span>
        <ColorIn value={paper} onChange={(v) => /^#[0-9a-fA-F]{6}$/.test(v) ? set((b) => applyPaperInk(b, v.toUpperCase(), ink)) : set((b) => void ((b.colors ??= {}).bg = v))} />
        <span className="look-label">Ink</span>
        <ColorIn value={ink} onChange={(v) => /^#[0-9a-fA-F]{6}$/.test(v) ? set((b) => applyPaperInk(b, paper, v.toUpperCase())) : set((b) => void ((b.colors ??= {}).ink = v))} />
        <span className="look-label">Background</span>
        <div className="row tight wrap">
          {BACKGROUNDS.map((bg) => (
            <button key={bg.id} className={`bg-tile ${look.background === bg.id ? "sel" : ""}`} onClick={() => setLook({ background: bg.id })}>
              <span className={`bg-swatch bg-${bg.id}`} style={{ ["--p" as string]: paper, ["--i" as string]: ink }} />
              {bg.label}
            </button>
          ))}
        </div>
        <span className="look-label">Lines</span>
        <div className="seg">
          {(["light", "medium", "bold"] as BrandLines[]).map((l) => (
            <button key={l} className={look.lines === l ? "on" : ""} disabled={look.background === "stage" || look.background === "plain"} onClick={() => setLook({ lines: l })}>
              {l[0].toUpperCase() + l.slice(1)}
            </button>
          ))}
        </div>
        <span className="look-label">Accent</span>
        <div className="row tight wrap">
          {ACCENTS.map((a) => (
            <button key={a} className={`acc ${a.toUpperCase() === accent.toUpperCase() ? "sel" : ""}`} style={{ background: a }} title={a} onClick={() => set((b) => applyAccent(b, a))} />
          ))}
          <input type="color" className="acc-custom" value={/^#[0-9a-fA-F]{6}$/.test(accent) ? accent : "#000000"} title="custom accent" onChange={(e) => set((b) => applyAccent(b, e.target.value.toUpperCase()))} />
        </div>
        <span className="look-label">Key word</span>
        <div className="row tight wrap">
          {KEYWORDS.map((k) => (
            <button key={k} className={`kw-tile ${(look.keyword ?? "box") === k ? "sel" : ""}`} style={{ background: paper, color: ink }} title={k} onClick={() => setLook({ keyword: k })}>
              <KeywordSample style={k} accent={accent} paper={paper} ink={ink} />
            </button>
          ))}
        </div>
      </div>
      {look.background === "stage" ? <p className="small muted">Cinematic keeps each scene's own tinted stage; pick Plain, Grid, Dots or Cutting mat to put every scene on the brand paper.</p> : null}
    </div>
  );
};

const KeywordSample: React.FC<{ style: KeywordStyle; accent: string; paper: string; ink: string }> = ({ style, accent, paper }) => {
  if (style === "italic") return <span style={{ color: accent, fontStyle: "italic", fontWeight: 700 }}>wins</span>;
  if (style === "color") return <span style={{ color: accent, fontWeight: 800 }}>wins</span>;
  if (style === "underline") return <span style={{ fontWeight: 800, textDecoration: `underline ${accent} 4px`, textUnderlineOffset: 5 }}>wins</span>;
  if (style === "marker") return <span style={{ fontWeight: 800, background: accent, color: isLight(accent) ? "#0B0B0F" : "#FFFFFF", padding: "0 5px", borderRadius: 3 }}>wins</span>;
  return (
    <span className="kw-box" style={{ borderColor: accent, background: mix(paper, accent, 0.22), ["--a" as string]: accent }}>
      wins
    </span>
  );
};

/* ---------- presenter ---------- */
const PresenterPicker: React.FC<{ draft: BrandRaw; set: (fn: (b: BrandRaw) => void) => void }> = ({ draft, set }) => {
  const meta = useMeta();
  const [help, setHelp] = useState(false);
  const cur = draft.presenter?.enabled === false ? "__none" : draft.presenter?.character ?? "__project";
  const choose = (v: string) =>
    set((b) => {
      if (v === "__project") delete b.presenter;
      else if (v === "__none") b.presenter = { enabled: false };
      else b.presenter = { enabled: true, character: v };
    });
  const tiles = [{ id: "__project", label: "Project's choice" }, { id: "__none", label: "None" }, ...(meta?.characters ?? []).map((c) => ({ id: c, label: c }))];
  return (
    <div className="card">
      <h4>Presenter</h4>
      <div className="pres-grid">
        {tiles.map((t) => (
          <button key={t.id} className={`pres-tile ${cur === t.id ? "sel" : ""}`} onClick={() => choose(t.id)}>
            <span className="pres-img">
              {t.id === "__project" ? <span className="pres-icon">↺</span> : t.id === "__none" ? <span className="pres-icon">⊘</span> : t.id === "nova" ? <NovaIcon /> : <img src={`/characters/${t.id}/idle.png`} alt={t.label} />}
            </span>
            <span>{t.label}</span>
          </button>
        ))}
        <button className={`pres-tile add ${help ? "sel" : ""}`} onClick={() => setHelp(!help)}>
          <span className="pres-img">
            <span className="pres-icon">+</span>
          </span>
          <span>Your own</span>
        </button>
      </div>
      {help ? (
        <p className="small muted">
          A presenter is a sprite character in <span className="mono">public/characters/&lt;id&gt;/</span> (one transparent PNG per pose + <span className="mono">character.json</span>). Cut your own sheet with{" "}
          <span className="mono">tools/python/cut_sprites.py</span> (see <span className="mono">assets/characters/host/spec.json</span>), or ask Claude to import it — it appears here once the manifest validates.
        </p>
      ) : (
        <p className="small muted">“Project's choice” keeps each storyboard's presenter. Any other choice overrides it in every project using this brand.</p>
      )}
    </div>
  );
};

const NovaIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" width="100%" height="100%">
    <rect width="64" height="64" fill="#1d1d24" />
    <circle cx="32" cy="24" r="11" fill="#c9b2ff" />
    <path d="M12 64c2-14 10-21 20-21s18 7 20 21z" fill="#7b6cff" />
  </svg>
);

/* ---------- advanced ---------- */
const Advanced: React.FC<{ draft: BrandRaw; set: (fn: (b: BrandRaw) => void) => void }> = ({ draft, set }) => {
  const meta = useMeta();
  return (
    <details className="card adv">
      <summary>Advanced — every colour, caption preset, handle</summary>
      <h4>Theme colours</h4>
      <div className="grid4">
        {COLOR_KEYS.map((k) => (
          <Field key={k} label={k}>
            <ColorIn value={draft.colors?.[k]} allowEmpty onChange={(v) => set((b) => void ((b.colors ??= {})[k] = v))} />
          </Field>
        ))}
      </div>
      <h4>Captions</h4>
      <div className="grid4">
        <Field label="Preset" hint="overrides the project's preset">
          <Select value={draft.captions?.preset ?? ""} options={Object.keys(meta?.captionPresets ?? {})} empty="(project's choice)" onChange={(v) => set((b) => void ((b.captions ??= { colors: {} }).preset = v || undefined))} />
        </Field>
        {CAPTION_COLOR_KEYS.map((k) => (
          <Field key={k} label={k}>
            <ColorIn value={draft.captions?.colors?.[k]} allowEmpty onChange={(v) => set((b) => void (((b.captions ??= { colors: {} }).colors ??= {})[k] = v))} />
          </Field>
        ))}
      </div>
      <h4>Handle / watermark</h4>
      <div className="grid4">
        <Field label="Show">
          <Toggle value={!!draft.handle} onChange={(v) => set((b) => void (v ? (b.handle = { text: "@yourchannel", position: "top-left", opacity: 0.55 }) : delete b.handle))} />
        </Field>
        {draft.handle ? (
          <>
            <Field label="Text">
              <TextIn value={draft.handle.text} onChange={(v) => set((b) => void (b.handle.text = v))} />
            </Field>
            <Field label="Position">
              <Select value={draft.handle.position} options={["top-left", "top-right", "bottom-left", "bottom-right", "bottom-center"]} onChange={(v) => set((b) => void (b.handle.position = v))} />
            </Field>
            <Field label="Opacity">
              <NumIn value={draft.handle.opacity} min={0} max={1} step={0.05} slider onChange={(v) => set((b) => void (b.handle.opacity = v ?? 0.55))} />
            </Field>
          </>
        ) : null}
      </div>
    </details>
  );
};

/* ---------- live preview: the real Production composition on a small synthetic project ---------- */
const SAMPLE = ["Small", "gains", "compound", "over", "a", "whole", "year."];
const KEYWORD_IDS = [2, 6];
function sampleWords(): Word[] {
  let t = 0.35;
  return SAMPLE.map((text, id) => {
    if (id === 3) t += 0.45; // pause → second phrase
    const w = { id, text, word: text.replace(/[^\w]/g, ""), punct: text.endsWith(".") ? "." : "", sentence: 0, paragraph: 0, start: t, end: t + 0.3, confidence: 1, source: "fixture" };
    t += 0.36;
    return w;
  });
}

function previewProject(brand: Brand, character: Character | undefined): { resolved: ResolvedProject | null; error: string | null } {
  const paper = brand.colors.bg ?? "#08080C";
  const ink = brand.colors.ink ?? "#F4F5F7";
  const accent = brand.colors.accent ?? "#56C98B";
  const raw = {
    version: 1,
    id: "brand-preview",
    title: "Brand preview",
    mode: "silent-fixture",
    durationSec: 4.6,
    brand: brand.id,
    captions: { enabled: true, preset: "reference", keywords: KEYWORD_IDS, breaksBefore: [] },
    presenter: { enabled: true, character: "nova", side: "right", keys: [{ at: 0, pose: "idle" }, { at: "w2", pose: "point-up" }] },
    scenes: [
      {
        id: "look",
        component: "BrandSample",
        props: { tint: "indigo" },
        captions: { baselineY: 430 },
        overlays: [
          { id: "chip", type: "chip", text: "02 · ONE YEAR", x: 540, y: 250, align: "center", size: 30, font: "mono", color: paper, bg: ink, enter: "none" },
          { id: "big", type: "text", text: "37×", x: 110, y: 1430, align: "left", size: 150, weight: 800, color: accent, enter: "pop", from: "w2" },
          { id: "small", type: "text", text: "1× → day 365", x: 116, y: 1610, align: "left", size: 34, weight: 600, color: mix(ink, paper, 0.35), font: "mono", enter: "fade", from: "w4" },
        ],
      },
    ],
  };
  const parsed = ProjectSchema.safeParse(raw);
  if (!parsed.success) return { resolved: null, error: parsed.error.issues.map((i) => i.message).join("; ") };
  try {
    return { resolved: resolveProject(parsed.data, sampleWords(), { brand, character }), error: null };
  } catch (e) {
    return { resolved: null, error: (e as Error).message };
  }
}

const BrandLivePreview: React.FC<{ brand: BrandRaw }> = ({ brand }) => {
  const parsed = useMemo(() => BrandSchema.safeParse(JSON.parse(JSON.stringify(brand, (_k, v) => (v === "" ? undefined : v)))), [brand]);
  const eff = parsed.success ? effectivePresenter({ enabled: true, character: "nova", side: "right", keys: [] }, parsed.data) : null;
  const charId = eff?.enabled && eff.character !== "nova" ? eff.character : null;
  const [chars, setChars] = useState<Record<string, Character | "error">>({});
  useEffect(() => {
    if (!charId || chars[charId]) return;
    fetch(`/characters/${charId}/character.json`)
      .then((r) => r.json())
      .then((j) => {
        const c = CharacterSchema.safeParse(j);
        setChars((m) => ({ ...m, [charId]: c.success ? c.data : "error" }));
      })
      .catch(() => setChars((m) => ({ ...m, [charId]: "error" })));
  }, [charId, chars]);
  const character = charId && chars[charId] && chars[charId] !== "error" ? (chars[charId] as Character) : undefined;
  const waiting = !!charId && !chars[charId];
  const { resolved, error } = useMemo(() => (parsed.success && !waiting ? previewProject(parsed.data, character) : { resolved: null, error: parsed.success ? null : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }), [parsed, character, waiting]);
  const inputProps = useMemo(() => ({ project: resolved, debug: false }), [resolved]);
  return (
    <div className="brand-phone">
      {resolved ? (
        <Player
          component={ProductionAny}
          inputProps={inputProps}
          durationInFrames={resolved.durationInFrames}
          compositionWidth={resolved.width}
          compositionHeight={resolved.height}
          fps={resolved.fps}
          style={{ width: "100%", height: "100%" }}
          autoPlay
          loop
          acknowledgeRemotionLicense
        />
      ) : (
        <div className="err small" style={{ padding: 16 }}>{error ?? "loading presenter…"}</div>
      )}
    </div>
  );
};
