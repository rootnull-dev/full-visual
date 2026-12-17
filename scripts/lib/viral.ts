/**
 * Viral research — find short videos that already went viral on a topic, rank them, and measure the winners.
 *
 * Method copied from the "Viral Shorts Machine" research flow (pesquisa/pesquisar.py + analise.py): free yt-dlp
 * metadata search of YouTube Shorts (sorted by views and by relevance, < 4 min, query and "query #shorts"), hashtag
 * pages, channel /shorts tabs and TikTok profiles; a per-language "viral" view threshold; then download + transcribe
 * each chosen reference and compute words/s, the first-3-seconds hook and pause-separated timed blocks.
 *
 *   fv viral search "<query>" [--n 30] [--max-dur 90] [--tags a,b] [--out f.json]
 *   fv viral hashtag <tag> [--n 40] [--no-lookup] [--out f.json]   (looks up views the listing omits)
 *   fv viral channel <youtube-url> [--n 60] [--out f.json]     (also adds × channel median: the outlier multiple)
 *   fv viral tiktok <profile-url> [--n 60] [--out f.json]
 *   fv viral top <f.json> [more.json …] [--k 5] [--min-views N | --lang en] [--out f.json]
 *   fv viral ref <url> --dir <folder> [--lang en]               (downloads audio → transcribes → analysis.json)
 *   fv viral analyze <transcript.json|words.json>                (metrics only, no network)
 *
 * Results never claim views that yt-dlp did not return (views: null when unknown). Searching reads public metadata
 * only; `ref` downloads one audio track for local analysis (git-ignored folder; never redistributed or reused).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { c, py, readJson, run, writeJson } from "./util";

export type ViralItem = {
  url: string;
  title: string;
  views: number | null;
  duration: number | null;
  channel: string;
  platform: "youtube" | "tiktok" | "instagram" | "facebook";
  /** views ÷ median views of the same channel listing (channel command only) */
  outlier?: number;
};
export type ViralResult = { ok: boolean; error: string | null; items: ViralItem[]; query?: string; at?: string };

/** Minimum views to call a short "viral", by script language (the machine's thresholds). Small niche: 30K, say so. */
export const VIRAL_MIN_VIEWS: Record<string, number> = { pt: 100_000, en: 300_000, es: 150_000, fr: 100_000, nl: 30_000, pl: 50_000 };
export const viralThreshold = (lang = "en") => VIRAL_MIN_VIEWS[lang] ?? 50_000;

/** YouTube search filters: sorted by view count + under 4 minutes; relevance + under 4 minutes. */
const SP_MOST_VIEWED = "CAMSAhgB";
const SP_RELEVANCE = "EgIYAQ%3D%3D";
export const searchUrl = (q: string, sp: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q).replace(/%20/g, "+")}&sp=${sp}`;
export const hashtagUrl = (tag: string) => `https://www.youtube.com/hashtag/${encodeURIComponent(tag.replace(/^#/, "").toLowerCase())}/shorts`;

export function platformOf(url: string): ViralItem["platform"] {
  for (const p of ["tiktok", "instagram", "facebook"] as const) if (url.includes(p)) return p;
  return "youtube";
}

function toItem(d: Record<string, unknown>, platform: ViralItem["platform"]): ViralItem {
  let url = String(d.webpage_url ?? d.url ?? "");
  if (platform === "youtube" && url && !url.startsWith("http")) url = `https://www.youtube.com/shorts/${String(d.id ?? url)}`;
  const views = typeof d.view_count === "number" ? d.view_count : null;
  const duration = typeof d.duration === "number" ? d.duration : null;
  return { url, title: String(d.title ?? d.description ?? ""), views, duration, channel: String(d.channel ?? d.uploader ?? d.playlist_uploader ?? ""), platform };
}

export const byViews = (items: ViralItem[]) => [...items].sort((a, b) => (b.views ?? -1) - (a.views ?? -1));

/** Parse yt-dlp `--flat-playlist -j` output (one JSON object per line); dedupe by URL; drop items over maxDur s. */
export function parseFlat(text: string, platform: ViralItem["platform"], maxDur?: number | null): ViralItem[] {
  const seen = new Set<string>();
  const out: ViralItem[] = [];
  for (const line of text.split("\n")) {
    const s = line.trim();
    if (!s.startsWith("{")) continue;
    let d: Record<string, unknown>;
    try {
      d = JSON.parse(s);
    } catch {
      continue;
    }
    const it = toItem(d, platform);
    if (!it.url || seen.has(it.url)) continue;
    if (maxDur && it.duration && it.duration > maxDur) continue;
    seen.add(it.url);
    out.push(it);
  }
  return byViews(out);
}

/** Merge result files, dedupe, keep items ≥ minViews, top k by views. */
export function topItems(results: ViralResult[], k = 5, minViews = 0): ViralResult {
  const seen = new Set<string>();
  const all: ViralItem[] = [];
  for (const r of results) for (const it of r.items) if (!seen.has(it.url)) (seen.add(it.url), all.push(it));
  const items = byViews(all.filter((i) => typeof i.views === "number" && i.views >= minViews)).slice(0, k);
  return { ok: items.length > 0, error: items.length ? null : `no video at or above ${minViews.toLocaleString("en")} views`, items };
}

/** views ÷ median views of the listing (how far each video beat its own channel's usual). */
export function withOutlier(items: ViralItem[]): ViralItem[] {
  const v = items.map((i) => i.views).filter((x): x is number => typeof x === "number").sort((a, b) => a - b);
  if (!v.length) return items;
  const med = v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
  return items.map((i) => (typeof i.views === "number" && med > 0 ? { ...i, outlier: Math.round((i.views / med) * 10) / 10 } : i));
}

export type Word = { w: string; s: number; e: number };
export type ViralAnalysis = { wps: number; duration: number; words: number; hook3s: string; blocks: Array<{ start: number; end: number; text: string }> };

/** Accepts FV transcribe.py output ({words:[{text,start,end}]}) or FV words.json / machine palavras.json shapes. */
export function wordsFrom(j: Record<string, unknown>): { words: Word[]; duration?: number } {
  const raw = (j.words ?? j.palavras ?? []) as Array<Record<string, unknown>>;
  const words = raw
    .map((w) => ({ w: String(w.text ?? w.word ?? w.w ?? "").trim(), s: Number(w.start ?? w.s), e: Number(w.end ?? w.e) }))
    .filter((w) => w.w && Number.isFinite(w.s) && Number.isFinite(w.e));
  const duration = typeof j.duration === "number" ? j.duration : typeof j.duracao === "number" ? j.duracao : undefined;
  return { words, duration };
}

/** Pace, first-3 s hook and blocks split at pauses ≥ pause s (0.6 s, the machine's value). */
export function analyzeWords(words: Word[], duration?: number, pause = 0.6): ViralAnalysis {
  if (!words.length) return { wps: 0, duration: duration ?? 0, words: 0, hook3s: "", blocks: [] };
  const blocks: Word[][] = [[words[0]]];
  for (let i = 1; i < words.length; i++) {
    if (words[i].s - words[i - 1].e >= pause) blocks.push([]);
    blocks[blocks.length - 1].push(words[i]);
  }
  const speech = words[words.length - 1].e - words[0].s;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  return {
    wps: speech > 0 ? r2(words.length / speech) : 0,
    duration: duration ?? words[words.length - 1].e,
    words: words.length,
    hook3s: words.filter((w) => w.s < 3).map((w) => w.w).join(" "),
    blocks: blocks.map((b) => ({ start: r2(b[0].s), end: r2(b[b.length - 1].e), text: b.map((w) => w.w).join(" ") })),
  };
}

/* ------------------------------------------------------------------ network (yt-dlp) */

export function ytDlp(): string {
  const cands = [process.env.YTDLP, path.join(os.homedir(), ".local/bin/yt-dlp"), "/opt/homebrew/bin/yt-dlp", "/usr/local/bin/yt-dlp"].filter(Boolean) as string[];
  for (const p of cands) if (fs.existsSync(p)) return p;
  const w = run("sh", ["-c", "command -v yt-dlp"], { quiet: true, allowFail: true }).stdout.trim();
  if (w) return w;
  throw new Error("yt-dlp not found — install it (https://github.com/yt-dlp/yt-dlp, Unlicense) or set YTDLP=/path/to/yt-dlp");
}
const YT_FLAGS = ["--no-warnings", "--ignore-errors", "--socket-timeout", "20"];

function flat(target: string, n: number) {
  const r = run(ytDlp(), [...YT_FLAGS, "--flat-playlist", "-j", "--playlist-end", String(n), target], { quiet: true, allowFail: true, timeout: 240_000 });
  return { out: r.stdout, err: r.stderr };
}
function result(items: ViralItem[], err: string, query?: string): ViralResult {
  const at = new Date().toISOString();
  if (items.length) return { ok: true, error: null, items, query, at };
  const e = err.split("\n").find((l) => l.includes("ERROR")) || "no videos found";
  return { ok: false, error: e.trim().slice(0, 300), items: [], query, at };
}

export function searchTopic(query: string, n = 30, maxDur = 90, tags: string[] = []): ViralResult {
  const outs: string[] = [];
  const errs: string[] = [];
  for (const q of [query, `${query} #shorts`])
    for (const sp of [SP_MOST_VIEWED, SP_RELEVANCE]) {
      const r = flat(searchUrl(q, sp), n);
      outs.push(r.out), errs.push(r.err);
    }
  for (const t of tags.map((x) => x.trim()).filter(Boolean)) {
    const r = flat(hashtagUrl(t), n);
    outs.push(r.out), errs.push(r.err);
  }
  return result(parseFlat(outs.join("\n"), "youtube", maxDur), errs.join("\n"), query);
}
/** Hashtag/feed listings often come back without views or titles: look those items up (metadata only, no download). */
export function enrich(items: ViralItem[], limit = 25): ViralItem[] {
  const missing = items.filter((i) => i.views == null).slice(0, limit);
  if (!missing.length) return items;
  const r = run(ytDlp(), [...YT_FLAGS, "-j", "--skip-download", "--no-playlist", ...missing.map((i) => i.url)], { quiet: true, allowFail: true, timeout: 600_000 });
  const found = new Map<string, ViralItem>();
  for (const it of parseFlat(r.stdout, "youtube")) {
    const id = it.url.split(/[/=]/).pop() ?? "";
    found.set(id, it);
  }
  return byViews(items.map((i) => {
    const f = found.get(i.url.split(/[/=]/).pop() ?? "");
    return f ? { ...f, url: i.url } : i;
  }));
}

export function searchHashtag(tag: string, n = 40, lookUp = true): ViralResult {
  const r = flat(hashtagUrl(tag), n);
  const items = parseFlat(r.out, "youtube");
  return result(lookUp ? enrich(items, n) : items, r.err, `#${tag.replace(/^#/, "")}`);
}
export function searchChannel(url: string, n = 60): ViralResult {
  let u = url.replace(/\/+$/, "");
  if (u.includes("youtube.com") && !u.endsWith("/shorts")) u += "/shorts";
  const r = flat(u, n);
  return result(withOutlier(enrich(parseFlat(r.out, "youtube"), n)), r.err, u);
}
export function searchTiktok(url: string, n = 60): ViralResult {
  const r = flat(url, n);
  return result(withOutlier(enrich(parseFlat(r.out, "tiktok"), n)), r.err, url);
}

/** Download one reference's audio, transcribe it locally, write meta.json, transcript.json, analysis.json. */
export function analyzeLink(url: string, dir: string, lang = "en"): ViralResult & { analysis?: ViralAnalysis } {
  fs.mkdirSync(dir, { recursive: true });
  const r = run(ytDlp(), [...YT_FLAGS, "-x", "--audio-format", "mp3", "--write-info-json", "--no-playlist", "-o", path.join(dir, "audio.%(ext)s"), url], { quiet: true, allowFail: true, timeout: 600_000 });
  const audio = path.join(dir, "audio.mp3");
  if (!fs.existsSync(audio)) return result([], r.stderr, url);
  let info: Record<string, unknown> = {};
  const infoFile = fs.readdirSync(dir).find((f) => f.startsWith("audio") && f.endsWith(".info.json"));
  if (infoFile) {
    info = readJson(path.join(dir, infoFile));
    fs.unlinkSync(path.join(dir, infoFile));
  }
  const item = { ...toItem(info, platformOf(url)), url };
  writeJson(path.join(dir, "meta.json"), { ...item, fetched: new Date().toISOString() });
  const tj = path.join(dir, "transcript.json");
  py("transcribe.py", [audio, tj, "--model", lang === "en" ? "small.en" : "small", "--language", lang], { quiet: true });
  const { words, duration } = wordsFrom(readJson(tj));
  const analysis = analyzeWords(words, duration ?? item.duration ?? undefined);
  writeJson(path.join(dir, "analysis.json"), analysis);
  return { ok: true, error: null, items: [item], query: url, at: new Date().toISOString(), analysis };
}

/* ------------------------------------------------------------------ CLI */

const fmtViews = (v: number | null) => (v == null ? "?" : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}K` : String(v));

function show(res: ViralResult, limit = 15) {
  if (!res.ok) console.log(c.yellow(`no results: ${res.error}`));
  for (const it of res.items.slice(0, limit))
    console.log(`${fmtViews(it.views).padStart(7)}  ${it.outlier != null ? `×${String(it.outlier).padEnd(5)}` : ""}${it.duration != null ? `${Math.round(it.duration)}s`.padStart(5) : "    ?"}  ${it.title.slice(0, 70)}  ${c.dim(it.url)}`);
  if (res.items.length > limit) console.log(c.dim(`… ${res.items.length - limit} more`));
}
function save(res: unknown, out?: string) {
  if (!out) return;
  writeJson(path.resolve(out), res);
  console.log(c.green(`✔ saved → ${out}`));
}

export function viralCommand(argv: string[], flags: Record<string, string | boolean>) {
  const [sub, arg, ...rest] = argv;
  const n = (d: number) => Number(flags.n ?? d);
  const out = flags.out as string | undefined;
  switch (sub) {
    case "search": {
      if (!arg) throw new Error('usage: fv viral search "<query>" [--n 30] [--max-dur 90] [--tags a,b] [--out f.json]');
      const res = searchTopic(arg, n(30), Number(flags["max-dur"] ?? 90), String(flags.tags ?? "").split(","));
      show(res), save(res, out);
      return;
    }
    case "hashtag": {
      if (!arg) throw new Error("usage: fv viral hashtag <tag> [--n 40] [--no-lookup]");
      const res = searchHashtag(arg, n(40), !flags["no-lookup"]);
      show(res), save(res, out);
      return;
    }
    case "channel":
    case "tiktok": {
      if (!arg) throw new Error(`usage: fv viral ${sub} <url> [--n 60]`);
      const res = sub === "channel" ? searchChannel(arg, n(60)) : searchTiktok(arg, n(60));
      show(res), save(res, out);
      return;
    }
    case "top": {
      const files = [arg, ...rest].filter(Boolean);
      if (!files.length) throw new Error("usage: fv viral top <f.json> [more.json …] [--k 5] [--min-views N | --lang en]");
      const min = flags["min-views"] != null ? Number(flags["min-views"]) : viralThreshold(String(flags.lang ?? "en"));
      const res = topItems(files.map((f) => readJson<ViralResult>(path.resolve(f))), Number(flags.k ?? 5), min);
      console.log(c.dim(`threshold ${min.toLocaleString("en")} views`));
      show(res), save(res, out);
      return;
    }
    case "ref": {
      if (!arg || !flags.dir) throw new Error("usage: fv viral ref <url> --dir <folder> [--lang en]");
      const res = analyzeLink(arg, path.resolve(String(flags.dir)), String(flags.lang ?? "en"));
      if (!res.ok) throw new Error(`could not fetch ${arg}: ${res.error}`);
      const a = res.analysis!;
      console.log(`${fmtViews(res.items[0].views)} views · ${Math.round(a.duration)} s · ${a.words} words · ${a.wps} words/s\nhook (0–3 s): ${a.hook3s}\n${a.blocks.length} blocks → ${flags.dir}/analysis.json`);
      return;
    }
    case "analyze": {
      if (!arg) throw new Error("usage: fv viral analyze <transcript.json|words.json>");
      const { words, duration } = wordsFrom(readJson(path.resolve(arg)));
      const a = analyzeWords(words, duration);
      console.log(JSON.stringify(a, null, 2));
      save(a, out);
      return;
    }
    default:
      throw new Error("fv viral search|hashtag|channel|tiktok|top|ref|analyze — see skills/fv-viral-research/SKILL.md");
  }
}
