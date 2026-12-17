import fs from "node:fs";
import path from "node:path";
import { CACHE_DIR, readJson, sha256File, writeJson } from "../util";
import { assetDir, LIBRARY_DIR, rankByQuery, saveAsset, type SearchHit } from "./library";
import type { Asset, AssetKind } from "../../../src/schemas/asset";

/**
 * Poly Haven (https://polyhaven.com) — CC0 models, HDRIs and textures.
 * API terms (github.com/Poly-Haven/Public-API/blob/master/ToS.md, read 2026-12-11): free for any use including
 * commercial; calls must send a unique User-Agent; software that surfaces Poly Haven content must credit it
 * visibly ("Poly Haven" label in the workspace library). Assets are CC0 — no attribution required.
 */
export const POLYHAVEN_API = "https://api.polyhaven.com";
export const USER_AGENT = "FullVisualStudio/0.3 (local video tool)";
const TYPE: Record<string, string> = { model: "models", hdri: "hdris", texture: "textures" };
const CATALOG_TTL_MS = 7 * 24 * 3600 * 1000;

export type PolyHavenEntry = { id: string; name: string; type: number; tags: string[]; categories: string[]; authors: Record<string, string>; polycount?: number; max_resolution?: [number, number] };

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!r.ok) throw new Error(`Poly Haven ${r.status} for ${url}`);
  return (await r.json()) as T;
}

/** Catalogue metadata (no asset files), cached for a week under cache/polyhaven/. */
export async function polyhavenCatalog(kind: AssetKind, opts: { offline?: boolean } = {}): Promise<PolyHavenEntry[]> {
  const t = TYPE[kind];
  if (!t) return [];
  const file = path.join(CACHE_DIR, "polyhaven", `${t}.json`);
  const fresh = fs.existsSync(file) && Date.now() - fs.statSync(file).mtimeMs < CATALOG_TTL_MS;
  if (!fresh && !opts.offline) {
    const data = await getJson<Record<string, Omit<PolyHavenEntry, "id">>>(`${POLYHAVEN_API}/assets?t=${t}`);
    writeJson(file, data);
  }
  if (!fs.existsSync(file)) return [];
  const data = readJson<Record<string, Omit<PolyHavenEntry, "id">>>(file);
  return Object.entries(data).map(([id, v]) => ({ ...v, id }));
}

export function rankPolyhaven(entries: PolyHavenEntry[], query: string): Array<SearchHit<PolyHavenEntry>> {
  return rankByQuery(entries, query, (e) => ({ tags: e.tags ?? [], title: `${e.name} ${e.id.replace(/_/g, " ")}`, categories: e.categories ?? [] }));
}

type FileEntry = { url: string; size: number; md5?: string; include?: Record<string, { url: string; size: number }> };

/** What `fetch` would download (for the approval question): files and total bytes. */
export async function polyhavenPlan(id: string, kind: AssetKind, res = "2k"): Promise<{ files: Array<{ rel: string; url: string; size: number }>; bytes: number; info: PolyHavenEntry }> {
  const info = { ...(await getJson<Omit<PolyHavenEntry, "id">>(`${POLYHAVEN_API}/info/${id}`)), id };
  const files = await getJson<Record<string, Record<string, Record<string, FileEntry>>>>(`${POLYHAVEN_API}/files/${id}`);
  const out: Array<{ rel: string; url: string; size: number }> = [];
  if (kind === "model") {
    const e = files.gltf?.[res]?.gltf;
    if (!e) throw new Error(`no glTF ${res} for ${id} (have: ${Object.keys(files.gltf ?? {}).join(", ")})`);
    out.push({ rel: path.basename(new URL(e.url).pathname), url: e.url, size: e.size });
    for (const [rel, inc] of Object.entries(e.include ?? {})) out.push({ rel, url: inc.url, size: inc.size });
  } else if (kind === "hdri") {
    const e = files.hdri?.[res]?.hdr;
    if (!e) throw new Error(`no HDR ${res} for ${id}`);
    out.push({ rel: path.basename(new URL(e.url).pathname), url: e.url, size: e.size });
  } else throw new Error(`fetch not implemented for kind ${kind}`);
  for (const f of out) if (f.rel.includes("..") || path.isAbsolute(f.rel)) throw new Error(`unsafe path in Poly Haven file list: ${f.rel}`);
  return { files: out, bytes: out.reduce((s, f) => s + f.size, 0), info };
}

/** Download into the library (source/ is git-ignored) and write asset.json with sha256 of every file. */
export async function polyhavenFetch(id: string, kind: AssetKind, res = "2k", root = LIBRARY_DIR): Promise<Asset> {
  const plan = await polyhavenPlan(id, kind, res);
  const slug = id.toLowerCase().replace(/_/g, "-");
  const dir = assetDir({ kind, id: slug }, root);
  const files: Asset["files"] = [];
  for (const f of plan.files) {
    const dest = path.join(dir, "source", f.rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    if (!fs.existsSync(dest) || fs.statSync(dest).size !== f.size) {
      const r = await fetch(f.url, { headers: { "User-Agent": USER_AGENT } });
      if (!r.ok) throw new Error(`download failed ${r.status}: ${f.url}`);
      fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
    }
    const main = f === plan.files[0];
    files.push({ path: path.join("source", f.rel), role: main ? "main" : "texture", format: path.extname(f.rel).slice(1), bytes: fs.statSync(dest).size, sha256: sha256File(dest), url: f.url });
  }
  return saveAsset(
    {
      version: 1,
      id: slug,
      kind,
      title: plan.info.name,
      tags: plan.info.tags ?? [],
      categories: plan.info.categories ?? [],
      source: { provider: "polyhaven", url: `https://polyhaven.com/a/${id}`, providerId: id, authors: Object.keys(plan.info.authors ?? {}), retrievedAt: new Date().toISOString() },
      license: { id: "CC0-1.0", url: "https://polyhaven.com/license", notes: "Poly Haven assets are CC0. Library UI credits Poly Haven per the API terms." },
      files,
      stats: { polycount: plan.info.polycount },
      animations: [],
    },
    root,
  );
}
