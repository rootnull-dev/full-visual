/**
 * Openverse audio client (https://api.openverse.org/v1/audio/, anonymous: 100 req/min, 1000/day, page_size ≤ 20).
 * - Searches are cached on disk (cache/openverse/search, 14 days) and throttled to ≥ 1.1 s apart.
 * - Only commercially usable, editable licences are requested and kept (cc0, pdm, by — see licence.ts).
 * - `category` is NOT sent: Freesound items carry category=null, so the filter drops nearly all SFX.
 * - Duration (milliseconds in the API) is filtered client-side.
 * - Downloading a file needs `allowDownload` (CLI: --allow-download) — the user's explicit OK per the project rules.
 *   Files are cached (cache/openverse/audio) so a sound is fetched once, ever.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { SoundCategory, SoundEntry } from "../../../src/schemas/audio";
import { CACHE_DIR, ROOT, sha256, sha256File } from "../util";
import { analyzeFile } from "./analyze";
import { checkLicense, licenseInfo } from "./licence";
import { LIB_AUDIO_DIR } from "./library";

const API = "https://api.openverse.org/v1/audio/";
const UA = "full-visual-studio-sound-engine/0.1 (local video tool)";
const OV_CACHE = path.join(CACHE_DIR, "openverse");
const SEARCH_TTL_MS = 14 * 24 * 3600 * 1000;
const MAX_BYTES = 12 * 1024 * 1024;
/** hosts we accept file URLs from (Openverse providers' CDNs) */
const FILE_HOSTS = [/(^|\.)freesound\.org$/, /(^|\.)wikimedia\.org$/, /(^|\.)jamendo\.com$/, /(^|\.)ccmixter\.org$/];

export type OvResult = {
  id: string;
  title: string;
  url: string;
  creator?: string;
  creator_url?: string;
  license: string;
  license_version?: string;
  license_url?: string;
  provider?: string;
  source?: string;
  category?: string | null;
  filetype?: string;
  filesize?: number;
  duration?: number; // ms
  tags?: Array<{ name: string }>;
  attribution?: string;
  foreign_landing_url?: string;
  mature?: boolean;
};

export type OvSearch = { q: string; licenses?: string[]; source?: string; maxSec?: number; minSec?: number; pageSize?: number; page?: number };

export type OvCandidate = {
  id: string;
  title: string;
  creator: string;
  license: string;
  licenseVersion?: string;
  durationSec: number | null;
  filesize: number | null;
  filetype: string;
  provider: string;
  url: string;
  landingUrl: string;
  tags: string[];
  attribution: string;
  ok: boolean;
  reason: string;
};

async function throttle() {
  fs.mkdirSync(OV_CACHE, { recursive: true });
  const f = path.join(OV_CACHE, ".last-request");
  const last = fs.existsSync(f) ? Number(fs.readFileSync(f, "utf8")) : 0;
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  fs.writeFileSync(f, String(Date.now()));
}

export function searchUrl(o: OvSearch): string {
  const p = new URLSearchParams();
  p.set("q", o.q.slice(0, 200));
  p.set("license", (o.licenses ?? ["cc0", "pdm", "by"]).join(","));
  if (o.source) p.set("source", o.source);
  p.set("page_size", String(Math.min(20, o.pageSize ?? 20)));
  if (o.page && o.page > 1) p.set("page", String(o.page));
  p.set("mature", "false");
  p.set("filter_dead", "true");
  return `${API}?${p.toString()}`;
}

export function toCandidate(r: OvResult): OvCandidate {
  const chk = checkLicense(r.license);
  return {
    id: r.id,
    title: r.title,
    creator: r.creator ?? "unknown",
    license: r.license,
    licenseVersion: r.license_version,
    durationSec: typeof r.duration === "number" ? r.duration / 1000 : null,
    filesize: r.filesize ?? null,
    filetype: r.filetype ?? path.extname(new URL(r.url).pathname).slice(1),
    provider: r.provider ?? r.source ?? "unknown",
    url: r.url,
    landingUrl: r.foreign_landing_url ?? "",
    tags: (r.tags ?? []).map((t) => t.name),
    attribution: r.attribution ?? "",
    ok: chk.ok,
    reason: chk.reason,
  };
}

/** Search Openverse (cached). Returns licence-checked candidates within the duration window. */
export async function searchOpenverse(o: OvSearch, opts: { refresh?: boolean } = {}): Promise<{ candidates: OvCandidate[]; cached: boolean; total: number; url: string }> {
  const url = searchUrl(o);
  const file = path.join(OV_CACHE, "search", `${sha256(url).slice(0, 24)}.json`);
  let data: { result_count: number; results: OvResult[] } | null = null;
  let cached = false;
  if (!opts.refresh && fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < SEARCH_TTL_MS) {
    data = JSON.parse(fs.readFileSync(file, "utf8")).data;
    cached = true;
  } else {
    await throttle();
    const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
    if (res.status === 429) throw new Error("Openverse rate limit reached (anonymous: 100/min, 1000/day) — cached results only until it resets");
    if (!res.ok) throw new Error(`Openverse ${res.status}: ${(await res.text()).slice(0, 200)}`);
    data = (await res.json()) as { result_count: number; results: OvResult[] };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ url, fetchedAt: new Date().toISOString(), data }, null, 1));
  }
  const candidates = data!.results
    .map(toCandidate)
    .filter((c) => c.durationSec === null || ((o.maxSec === undefined || c.durationSec <= o.maxSec) && (o.minSec === undefined || c.durationSec >= o.minSec)));
  return { candidates, cached, total: data!.result_count, url };
}

/** Detail lookup for one id (cached forever: licence metadata of a published work doesn't change). */
export async function openverseDetail(id: string): Promise<OvResult> {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error(`not an Openverse id: ${id}`);
  const file = path.join(OV_CACHE, "detail", `${id}.json`);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  await throttle();
  const res = await fetch(`${API}${id}/`, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!res.ok) throw new Error(`Openverse ${res.status} for ${id}`);
  const r = (await res.json()) as OvResult;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(r, null, 1));
  return r;
}

export const libIdFor = (ovId: string) => `ov-${ovId.replace(/-/g, "").slice(0, 10)}`;

/**
 * Fetch one Openverse sound into the library as a *candidate*: download (cached), transcode to 48 kHz stereo WAV in
 * public/sfx/lib/, analyse, record source + licence + attribution. Refuses blocked licences and unknown hosts.
 */
export async function fetchToLibrary(ovId: string, o: { category: SoundCategory; tags?: string[]; allowDownload: boolean; note?: string }): Promise<SoundEntry> {
  const r = await openverseDetail(ovId);
  const chk = checkLicense(r.license);
  if (!chk.ok) throw new Error(`${r.title}: licence ${r.license} blocked — ${chk.reason}`);
  const u = new URL(r.url);
  if (u.protocol !== "https:" || !FILE_HOSTS.some((h) => h.test(u.hostname))) throw new Error(`${r.title}: file host ${u.hostname} not on the allow-list`);
  if (r.filesize && r.filesize > MAX_BYTES) throw new Error(`${r.title}: ${r.filesize} bytes exceeds ${MAX_BYTES}`);
  const ext = (r.filetype ?? path.extname(u.pathname).slice(1) ?? "mp3").replace(/[^a-z0-9]/gi, "") || "mp3";
  const raw = path.join(OV_CACHE, "audio", `${r.id}.${ext}`);
  if (!fs.existsSync(raw)) {
    if (!o.allowDownload) throw new Error(`downloading "${r.title}" (${r.filesize ?? "?"} bytes, ${r.license}) needs --allow-download (the user's OK)`);
    await throttle();
    const res = await fetch(r.url, { headers: { "User-Agent": UA } });
    if (!res.ok) throw new Error(`download ${res.status} for ${r.url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > MAX_BYTES) throw new Error(`download too large (${buf.byteLength} bytes)`);
    fs.mkdirSync(path.dirname(raw), { recursive: true });
    fs.writeFileSync(raw, buf);
  }
  const id = libIdFor(r.id);
  fs.mkdirSync(LIB_AUDIO_DIR, { recursive: true });
  const wav = path.join(LIB_AUDIO_DIR, `${id}.wav`);
  // decode only (no processing): 48 kHz stereo 24-bit; levelling/fades happen at mix time
  const t = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", raw, "-vn", "-ac", "2", "-ar", "48000", "-c:a", "pcm_s24le", wav], { cwd: ROOT, encoding: "utf8" });
  if (t.status !== 0) throw new Error(`transcode failed: ${t.stderr.slice(-300)}`);
  const lic = licenseInfo({ code: r.license, version: r.license_version, url: r.license_url, title: r.title, creator: r.creator, landingUrl: r.foreign_landing_url, providerAttribution: r.attribution });
  return {
    id,
    title: r.title,
    file: `sfx/lib/${id}.wav`,
    category: o.category,
    tags: [...new Set([...(o.tags ?? []), ...(r.tags ?? []).map((x) => x.name.toLowerCase())])].slice(0, 24),
    description: `${r.title} by ${r.creator ?? "unknown"} via ${r.provider ?? r.source} (Openverse)`,
    loopable: o.category === "ambience" || o.category === "music",
    recorded: true,
    source: { kind: "openverse", provider: r.provider ?? r.source, id: r.id, url: r.url, landingUrl: r.foreign_landing_url, title: r.title, creator: r.creator, creatorUrl: r.creator_url, fetchedAt: new Date().toISOString() },
    license: lic,
    status: "candidate",
    analysis: analyzeFile(wav),
    usage: [],
    sha256: sha256File(wav),
    addedAt: new Date().toISOString(),
    note: o.note,
  };
}
