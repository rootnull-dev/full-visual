import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { c, ffprobe, py, readJson, ROOT, run, sha256File, writeJson } from "./util";

/**
 * Persistent reference library: references/library/<slug>/
 *   analysis.md / analysis.json   our own written analysis (no reference media, no transcript text)
 *   raw/                          git-ignored extracts: frames, sheets, strips, transcript, audio envelope
 * references/library/index.json tracks every video by SHA-256 so an unchanged file is never re-extracted.
 */
export const LIB_DIR = path.join(ROOT, "references", "library");
export const LIB_INDEX = path.join(LIB_DIR, "index.json");
export const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv)$/i;

export type LibEntry = {
  slug: string;
  source: string; // absolute path at ingest time
  file: string; // basename
  sha256: string;
  bytes: number;
  duration: number;
  width?: number;
  height?: number;
  fps?: number;
  hasAudio: boolean;
  status: "extracted" | "analyzed";
  extractedAt: string;
  analyzedAt?: string;
  /** short human title, set when analysed */
  title?: string;
  extract: { cuts: number; changes: number; strips: number; frames: number; transcriptWords: number | null; extractorVersion: number };
};
export type LibIndex = { version: 1; entries: Record<string, LibEntry> };

const EXTRACTOR_VERSION = 2;

export function readIndex(): LibIndex {
  return fs.existsSync(LIB_INDEX) ? readJson<LibIndex>(LIB_INDEX) : { version: 1, entries: {} };
}
export function writeIndex(ix: LibIndex) {
  writeJson(LIB_INDEX, ix);
}

export function slugFor(file: string): string {
  const base = path.basename(file).replace(VIDEO_EXT, "");
  const ig = base.match(/instagram_([A-Za-z0-9_-]+)$/);
  return (ig ? `ig-${ig[1]}` : base).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
}

/** Per-frame ffmpeg scene score (0..1) for every frame, computed on a 180 px proxy. */
function frameScores(file: string): number[] {
  const r = run("ffmpeg", ["-hide_banner", "-i", file, "-vf", "scale=180:-2,select='gte(scene,0)',metadata=print:key=lavfi.scene_score", "-an", "-f", "null", "-"], { quiet: true }).stderr;
  return [...r.matchAll(/lavfi\.scene_score=([\d.]+)/g)].map((m) => Math.round(parseFloat(m[1]) * 10000) / 10000);
}

/**
 * Motion summary from per-frame scores. These reels mostly glide (median score ≈ 0.003), so instead of a fixed
 * cut threshold we keep: hard cuts (≥ 0.3), local peaks (≥ max(0.03, p97), local max within ±5 frames) and
 * per-second activity (sum of scores) to find the busiest seconds.
 */
function motionSummary(scores: number[], fps: number) {
  const sorted = [...scores].sort((a, b) => a - b);
  const pct = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
  const peakMin = Math.max(0.03, pct(0.97));
  const peaks: Array<{ t: number; score: number }> = [];
  scores.forEach((v, i) => {
    if (v < peakMin) return;
    for (let k = Math.max(0, i - 5); k <= Math.min(scores.length - 1, i + 5); k++) if (scores[k] > v) return;
    peaks.push({ t: Math.round((i / fps) * 1000) / 1000, score: v });
  });
  const cuts = peaks.filter((p) => p.score >= 0.3);
  const secs = Math.ceil(scores.length / fps);
  const activity = Array.from({ length: secs }, (_, s) => Math.round(scores.slice(Math.round(s * fps), Math.round((s + 1) * fps)).reduce((a, b) => a + b, 0) * 1000) / 1000);
  return { p50: pct(0.5), p90: pct(0.9), p99: pct(0.99), max: sorted.at(-1) ?? 0, peakMin, peaks, cuts, activity };
}

/** Audio envelope (RMS dBFS per 50 ms) + onset candidates, decoded with ffmpeg to 8 kHz mono s16. */
function audioEnvelope(file: string) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], { maxBuffer: 1024 * 1024 * 256 });
  if (r.status !== 0 || !r.stdout?.length) return null;
  const buf = r.stdout as Buffer;
  const n = Math.floor(buf.length / 2);
  const hop = 400; // 50 ms
  const db: number[] = [];
  for (let i = 0; i + hop <= n; i += hop) {
    let s = 0;
    for (let k = 0; k < hop; k++) {
      const v = buf.readInt16LE((i + k) * 2) / 32768;
      s += v * v;
    }
    db.push(Math.round(10 * Math.log10(s / hop + 1e-12) * 10) / 10);
  }
  // onset = frame ≥ 8 dB above the max of the previous 150 ms and above -40 dBFS
  const onsets: Array<{ t: number; db: number; jump: number }> = [];
  for (let i = 3; i < db.length; i++) {
    const prev = Math.max(db[i - 1], db[i - 2], db[i - 3]);
    if (db[i] > -40 && db[i] - prev >= 8) onsets.push({ t: Math.round(i * 5) / 100, db: db[i], jump: Math.round((db[i] - prev) * 10) / 10 });
  }
  return { hopSec: 0.05, rmsDb: db, onsets };
}

/** Speech-gap energy: median RMS inside transcript gaps ≥ 0.25 s (a music bed keeps gaps well above silence). */
function gapEnergy(env: { hopSec: number; rmsDb: number[] }, words: Array<{ start: number; end: number }>) {
  const gaps: Array<[number, number]> = [];
  for (let i = 0; i < words.length - 1; i++) if (words[i + 1].start - words[i].end >= 0.25) gaps.push([words[i].end + 0.05, words[i + 1].start - 0.05]);
  const vals: number[] = [];
  for (const [a, b] of gaps) for (let t = a; t < b; t += env.hopSec) vals.push(env.rmsDb[Math.floor(t / env.hopSec)] ?? -120);
  vals.sort((x, y) => x - y);
  const med = vals.length ? vals[Math.floor(vals.length / 2)] : null;
  const speech: number[] = [];
  for (const w of words) for (let t = w.start; t < w.end; t += env.hopSec) speech.push(env.rmsDb[Math.floor(t / env.hopSec)] ?? -120);
  speech.sort((x, y) => x - y);
  return { gaps: gaps.length, gapMedianDb: med, speechMedianDb: speech.length ? speech[Math.floor(speech.length / 2)] : null };
}

/** Extract everything for one video into references/library/<slug>/raw (skips when the hash is unchanged). */
export function ingestVideo(file: string, opts: { force?: boolean; transcribe?: boolean } = {}): { entry: LibEntry; skipped: boolean } {
  const abs = path.resolve(file);
  const slug = slugFor(abs);
  const ix = readIndex();
  const stat = fs.statSync(abs);
  const sha = sha256File(abs);
  const prev = ix.entries[slug];
  const dir = path.join(LIB_DIR, slug);
  const raw = path.join(dir, "raw");
  if (!opts.force && prev && prev.sha256 === sha && prev.extract.extractorVersion === EXTRACTOR_VERSION && fs.existsSync(path.join(raw, "metadata.json"))) {
    return { entry: prev, skipped: true };
  }
  fs.mkdirSync(path.join(raw, "frames"), { recursive: true });
  fs.mkdirSync(path.join(raw, "strips"), { recursive: true });
  const meta = ffprobe(abs);
  writeJson(path.join(raw, "metadata.json"), meta);

  // 1 fps frames (360 px wide) + labelled 1 fps sheets of 24 (6x4) for review
  run("ffmpeg", ["-v", "error", "-y", "-i", abs, "-vf", "fps=1,scale=360:-2", "-q:v", "4", path.join(raw, "frames", "t%03d.jpg")], { quiet: true });
  const frames = fs.readdirSync(path.join(raw, "frames")).filter((f) => f.endsWith(".jpg")).length;
  const sheets = Math.ceil(frames / 24);
  for (let k = 0; k < sheets; k++) {
    run(
      "ffmpeg",
      [
        "-v", "error", "-y", "-ss", String(k * 24), "-t", "24", "-i", abs,
        "-vf", `fps=1,scale=200:-2,drawtext=text='%{eif\\:t+${k * 24}\\:d}s':x=4:y=4:fontsize=14:fontcolor=yellow:box=1:boxcolor=black@0.6,tile=6x4:padding=3:color=0x111111`,
        "-frames:v", "1", "-q:v", "3", path.join(raw, `sheet-${String(k).padStart(2, "0")}.jpg`),
      ],
      { quiet: true },
    );
  }
  writeJson(path.join(raw, "sheets.json"), Array.from({ length: sheets }, (_, k) => ({ file: `sheet-${String(k).padStart(2, "0")}.jpg`, startSec: k * 24, cols: 6, rows: 4, everySec: 1 })));

  // motion: per-frame scores → cuts, peaks, per-second activity
  const fpsV = meta.video?.fps ?? 30;
  const scores = frameScores(abs);
  const motion = motionSummary(scores, fpsV);
  writeJson(path.join(raw, "motion.json"), { method: "ffmpeg scene_score per frame on 180px proxy", fps: fpsV, ...motion, scores });
  const cuts = motion.cuts;
  const changes = motion.peaks;

  // dense strips (10 fps, 1.2 s): every motion peak (merged within 1 s) + the busiest seconds, max 40
  const cand = [...motion.peaks.map((p) => p.t), ...motion.activity.map((a, s) => ({ a, s })).sort((x, y) => y.a - x.a).slice(0, 12).map((x) => x.s + 0.5)].sort((a, b) => a - b);
  const centres: number[] = [];
  for (const t of cand) if (!centres.length || t - centres[centres.length - 1] > 1) centres.push(t);
  const picked = centres.slice(0, 40);
  for (const f of fs.readdirSync(path.join(raw, "strips"))) fs.rmSync(path.join(raw, "strips", f));
  picked.forEach((t, i) => {
    const s = Math.max(0, t - 0.4);
    run("ffmpeg", ["-v", "error", "-y", "-ss", s.toFixed(2), "-t", "1.2", "-i", abs, "-vf", "fps=10,scale=120:-2,tile=12x1:padding=2:color=0x111111", "-frames:v", "1", "-q:v", "4", path.join(raw, "strips", `s${String(i).padStart(3, "0")}-${s.toFixed(1)}.jpg`)], { quiet: true });
  });
  fs.rmSync(path.join(raw, "scene-changes.json"), { force: true });

  // audio
  let transcriptWords: number | null = null;
  const env = meta.audio ? audioEnvelope(abs) : null;
  if (env) writeJson(path.join(raw, "audio-envelope.json"), env);
  if (meta.audio) {
    const eb = run("ffmpeg", ["-hide_banner", "-nostats", "-i", abs, "-af", "ebur128=peak=true", "-f", "null", "-"], { quiet: true }).stderr;
    fs.writeFileSync(path.join(raw, "loudness.txt"), eb.slice(eb.lastIndexOf("Summary:")));
    const tj = path.join(raw, "transcript.json");
    if (opts.transcribe !== false) {
      if (opts.force || !fs.existsSync(tj) || prev?.sha256 !== sha) py("transcribe.py", [abs, tj, "--model", "small.en"], { quiet: true });
      if (fs.existsSync(tj)) {
        const t = readJson<{ words: Array<{ text: string; start: number; end: number }> }>(tj);
        transcriptWords = t.words.length;
        if (env) writeJson(path.join(raw, "audio-stats.json"), { ...gapEnergy(env, t.words), wordsPerMinute: Math.round((t.words.length / ((t.words.at(-1)?.end ?? 1) - (t.words[0]?.start ?? 0))) * 600) / 10, onsetCount: env.onsets.length });
      }
    }
  }

  const entry: LibEntry = {
    slug,
    source: abs,
    file: path.basename(abs),
    sha256: sha,
    bytes: stat.size,
    duration: Math.round(meta.duration * 1000) / 1000,
    width: meta.video?.width,
    height: meta.video?.height,
    fps: meta.video?.fps,
    hasAudio: !!meta.audio,
    status: prev?.sha256 === sha && prev.status === "analyzed" && fs.existsSync(path.join(dir, "analysis.json")) ? "analyzed" : "extracted",
    extractedAt: new Date().toISOString(),
    analyzedAt: prev?.sha256 === sha ? prev.analyzedAt : undefined,
    title: prev?.sha256 === sha ? prev.title : undefined,
    extract: { cuts: cuts.length, changes: changes.length, strips: picked.length, frames, transcriptWords, extractorVersion: EXTRACTOR_VERSION },
  };
  const ix2 = readIndex();
  ix2.entries[slug] = entry;
  writeIndex(ix2);
  return { entry, skipped: false };
}

/** Mark analysed once analysis.json exists and parses. */
export function markAnalyzed(slug: string) {
  const ix = readIndex();
  const e = ix.entries[slug];
  if (!e) throw new Error(`no library entry "${slug}"`);
  const f = path.join(LIB_DIR, slug, "analysis.json");
  if (!fs.existsSync(f)) throw new Error(`missing ${path.relative(ROOT, f)}`);
  const a = readJson<{ title?: string }>(f);
  fs.writeFileSync(path.join(LIB_DIR, slug, "analysis.md"), renderAnalysisMd(a));
  e.status = "analyzed";
  e.analyzedAt = new Date().toISOString();
  e.title = a.title ?? e.title;
  writeIndex(ix);
}

export function libraryStatus(): string {
  const ix = readIndex();
  const rows = Object.values(ix.entries).map((e) => `${e.status === "analyzed" ? c.green("analyzed ") : c.yellow("extracted")}  ${e.slug.padEnd(18)} ${e.duration.toFixed(1).padStart(6)}s  cuts ${String(e.extract.cuts).padStart(3)}  changes ${String(e.extract.changes).padStart(3)}  words ${e.extract.transcriptWords ?? "-"}  ${e.title ?? ""}`);
  return rows.length ? rows.join("\n") : "library empty — run `fv ref-ingest <folder>`";
}

// ───────────────────────── technique index (merged across analysed references) ─────────────────────────

type Technique = {
  id: string;
  name: string;
  category: string;
  description?: string;
  howItWorks?: string;
  whenToUse?: string;
  evidence?: Array<{ t: number; source?: string; note?: string }>;
  observed?: string[];
  inferred?: string[];
  implementation?: { status?: string; existing?: string[]; plan?: string };
};
export type Analysis = { slug: string; title?: string; topic?: string; techniques?: Technique[]; lessons?: string[] };

export type IndexedTechnique = {
  id: string;
  name: string;
  category: string;
  description: string;
  howItWorks: string;
  whenToUse: string;
  /** best (most-implemented) status reported, overridden by references/library/implemented.json */
  status: string;
  existing: string[];
  plan: string;
  /** how to use the tested implementation (from implemented.json) */
  usage?: string;
  refs: Array<{ slug: string; title?: string; times: number[] }>;
};

const STATUS_RANK: Record<string, number> = { have: 3, partial: 2, "needs-tool": 1, missing: 0 };

export function loadAnalyses(): Analysis[] {
  if (!fs.existsSync(LIB_DIR)) return [];
  return fs
    .readdirSync(LIB_DIR)
    .filter((d) => fs.existsSync(path.join(LIB_DIR, d, "analysis.json")))
    .map((d) => ({ ...readJson<Analysis>(path.join(LIB_DIR, d, "analysis.json")), slug: d }));
}

/** Pure merge of analyses (+ tested-implementation overrides) into one technique list. */
export function mergeTechniques(
  analyses: Analysis[],
  implemented: Record<string, { status: string; components: string[]; tested?: string; usage?: string }> = {},
  aliases: Record<string, { name?: string; ids: string[] }> = {},
): IndexedTechnique[] {
  const canon = new Map<string, string>();
  for (const [c, v] of Object.entries(aliases)) for (const id of v.ids) canon.set(id, c);
  const map = new Map<string, IndexedTechnique>();
  for (const a of analyses) {
    for (const t of a.techniques ?? []) {
      const raw = t.id.trim().toLowerCase();
      const id = canon.get(raw) ?? raw;
      const cur = map.get(id);
      const status = t.implementation?.status ?? "missing";
      const times = (t.evidence ?? []).map((e) => e.t).filter((x) => typeof x === "number");
      if (!cur) {
        map.set(id, {
          id,
          name: aliases[id]?.name ?? t.name,
          category: t.category,
          description: t.description ?? "",
          howItWorks: t.howItWorks ?? "",
          whenToUse: t.whenToUse ?? "",
          status,
          existing: t.implementation?.existing ?? [],
          plan: t.implementation?.plan ?? "",
          refs: [{ slug: a.slug, title: a.title, times }],
        });
      } else {
        const ref = cur.refs.find((r) => r.slug === a.slug);
        if (ref) ref.times.push(...times);
        else cur.refs.push({ slug: a.slug, title: a.title, times });
        if ((STATUS_RANK[status] ?? 0) > (STATUS_RANK[cur.status] ?? 0)) cur.status = status;
        for (const e of t.implementation?.existing ?? []) if (!cur.existing.includes(e)) cur.existing.push(e);
        if ((t.howItWorks ?? "").length > cur.howItWorks.length) cur.howItWorks = t.howItWorks!;
        if ((t.whenToUse ?? "").length > cur.whenToUse.length) cur.whenToUse = t.whenToUse!;
        if ((t.implementation?.plan ?? "").length > cur.plan.length) cur.plan = t.implementation!.plan!;
      }
    }
  }
  for (const [id, imp] of Object.entries(implemented)) {
    const cur = map.get(id);
    if (cur) {
      cur.status = imp.status;
      cur.existing = [...new Set([...imp.components, ...cur.existing])];
      if (imp.usage) cur.usage = imp.usage;
    }
  }
  return [...map.values()].sort((a, b) => b.refs.length - a.refs.length || a.category.localeCompare(b.category) || a.id.localeCompare(b.id));
}

/** Merge every analysis.json into references/library/techniques.json + TECHNIQUES.md. */
export function buildTechniqueIndex(): IndexedTechnique[] {
  const implemented = fs.existsSync(path.join(LIB_DIR, "implemented.json"))
    ? readJson<Record<string, { status: string; components: string[]; tested?: string }>>(path.join(LIB_DIR, "implemented.json"))
    : {};
  const aliasFile = path.join(LIB_DIR, "aliases.json");
  const list = mergeTechniques(loadAnalyses(), implemented, fs.existsSync(aliasFile) ? readJson(aliasFile) : {});
  writeJson(path.join(LIB_DIR, "techniques.json"), { generatedAt: new Date().toISOString(), count: list.length, techniques: list });
  const md = [
    "# Technique index",
    "",
    "Generated by `fv ref-index` from `references/library/*/analysis.json` (+ `implemented.json`). Do not edit by hand.",
    "Search: `fv ref-search <words>`. Status: **have** = engine can do it today (tested), **partial**, **missing**, **needs-tool**.",
    "",
    "| technique | category | status | seen in | engine |",
    "|---|---|---|---|---|",
    ...list.map((t) => `| \`${t.id}\` ${t.name} | ${t.category} | ${t.status} | ${t.refs.map((r) => `${r.slug}${r.times.length ? ` @${r.times.slice(0, 3).join(",")}s` : ""}`).join("; ")} | ${t.existing.join(", ")} |`),
    "",
    ...list.flatMap((t) => [`## ${t.name} (\`${t.id}\`)`, "", `*${t.category} · ${t.status} · ${t.refs.length} reference(s)*`, "", t.description, "", `**How it works.** ${t.howItWorks}`, "", `**When to use.** ${t.whenToUse}`, "", t.usage ? `**Use.** \`${t.usage}\` (${t.existing.join(", ")})` : `**Implementation.** ${t.existing.length ? `Existing: ${t.existing.join(", ")}. ` : ""}${t.plan}`, ""]),
  ].join("\n");
  fs.writeFileSync(path.join(LIB_DIR, "TECHNIQUES.md"), md);
  return list;
}

/** Keyword search over the merged index (name, id, category, description, when-to-use). */
export function searchTechniques(query: string, limit = 12): IndexedTechnique[] {
  const f = path.join(LIB_DIR, "techniques.json");
  const list = fs.existsSync(f) ? readJson<{ techniques: IndexedTechnique[] }>(f).techniques : buildTechniqueIndex();
  const STOP = new Set("the a an and or of to in on at for with from by is are was were be it its this that these those as into over under how why what when your you our we they their there here not no but so than then just very can will would could should about out up down more most less all any each one two".split(" "));
  const terms = [...new Set(query.toLowerCase().split(/[^a-z0-9-]+/).filter((x) => x.length > 2 && !STOP.has(x)))];
  const scored = list.map((t) => {
    const hay = { id: t.id, name: t.name.toLowerCase(), cat: t.category, body: `${t.description} ${t.whenToUse} ${t.howItWorks}`.toLowerCase() };
    let s = 0;
    for (const q of terms) {
      if (hay.id.includes(q)) s += 5;
      if (hay.name.includes(q)) s += 4;
      if (hay.cat.includes(q)) s += 3;
      if (hay.body.includes(q)) s += 1;
    }
    return { t, s: s + (s > 0 ? t.refs.length * 0.1 : 0) };
  });
  return scored.filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.t);
}

// ───────────────────────── analysis.md (generated from analysis.json) ─────────────────────────

/* eslint-disable @typescript-eslint/no-explicit-any */
const esc = (v: unknown) => String(v ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");
const list = (xs: unknown) => (Array.isArray(xs) && xs.length ? xs.map((x) => `- ${typeof x === "string" ? x : JSON.stringify(x)}`).join("\n") : "_none recorded_");

/** Readable write-up generated from analysis.json, so the two never drift apart. */
export function renderAnalysisMd(a: any): string {
  const m = a.measured ?? {};
  const section = (title: string, o: any) => {
    if (!o) return "";
    const rest = Object.entries(o).filter(([k]) => !["summary", "observed", "inferred"].includes(k));
    return [
      `## ${title}`,
      "",
      o.summary ? `${o.summary}\n` : "",
      ...rest.map(([k, v]) => `- **${k}:** ${Array.isArray(v) ? (v as unknown[]).join("; ") : typeof v === "object" ? JSON.stringify(v) : v}`),
      o.observed?.length ? `\n**Observed**\n${list(o.observed)}` : "",
      o.inferred?.length ? `\n**Inferred**\n${list(o.inferred)}` : "",
      "",
    ].join("\n");
  };
  return [
    `# ${a.title ?? a.slug}`,
    "",
    `\`${a.slug}\` · ${a.duration ?? "?"} s · ${a.topic ?? ""}`,
    "",
    "_Generated from `analysis.json` by `fv ref-done`. Reference media and transcript stay in the git-ignored `raw/`._",
    "",
    "## Measured",
    "",
    "| words/min | words | motion peaks | hard cuts | LUFS | true peak | speech median | gap median | audio onsets |",
    "|---|---|---|---|---|---|---|---|---|",
    `| ${m.wordsPerMinute ?? "-"} | ${m.words ?? "-"} | ${m.motionPeaks ?? "-"} | ${m.hardCuts ?? "-"} | ${m.integratedLufs ?? "-"} | ${m.truePeakDbfs ?? "-"} | ${m.speechMedianDb ?? "-"} | ${m.gapMedianDb ?? "-"} | ${m.audioOnsets ?? "-"} |`,
    "",
    "## Structure",
    "",
    a.structure?.hookEndsSec !== undefined ? `Hook ends at ${a.structure.hookEndsSec} s.\n` : "",
    "| start | end | role | beat |",
    "|---|---|---|---|",
    ...(a.structure?.beats ?? []).map((b: any) => `| ${b.start} | ${b.end} | ${b.role} | ${esc(b.summary)} |`),
    "",
    "## Scenes",
    "",
    "| time | visual | techniques | camera | captions | sync | transition out |",
    "|---|---|---|---|---|---|---|",
    ...(a.scenes ?? []).map((s: any) => `| ${s.start}–${s.end} | ${esc(s.visual)} | ${(s.techniques ?? []).map((t: string) => `\`${t}\``).join(" ")} | ${esc(s.camera)} | ${esc(s.captions)} | ${esc(s.sync)} | ${esc(s.transition_out)} |`),
    "",
    "## Techniques",
    "",
    ...(a.techniques ?? []).flatMap((t: any) => [
      `### ${t.name} (\`${t.id}\`)`,
      "",
      `*${t.category} · engine: **${t.implementation?.status ?? "?"}**${t.implementation?.existing?.length ? ` (${t.implementation.existing.join(", ")})` : ""}*`,
      "",
      t.description ?? "",
      "",
      `**How it works.** ${t.howItWorks ?? ""}`,
      "",
      `**When to use.** ${t.whenToUse ?? ""}`,
      "",
      `**Evidence.** ${(t.evidence ?? []).map((e: any) => `${e.t} s (${e.source ?? ""}${e.note ? `: ${e.note}` : ""})`).join("; ")}`,
      "",
      t.observed?.length ? `**Observed**\n${list(t.observed)}\n` : "",
      t.inferred?.length ? `**Inferred**\n${list(t.inferred)}\n` : "",
      `**Build plan.** ${t.implementation?.plan ?? ""}`,
      "",
    ]),
    section("Captions", a.captions),
    section("Camera", a.camera),
    section("Lighting and materials", a.lighting),
    section("Sound", a.sound),
    section("Storytelling and retention", a.storytelling),
    "## Lessons",
    "",
    list(a.lessons),
    "",
  ].join("\n");
}
/* eslint-enable @typescript-eslint/no-explicit-any */
