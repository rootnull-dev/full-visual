import fs from "node:fs";
import path from "node:path";
import { AssetSchema, type Asset, type AssetKind, type ApprovedAnimation } from "../../../src/schemas/asset";
import { ROOT, readJson, writeJson } from "../util";

/**
 * Permanent, searchable asset library.
 *   assets/library/<kind>/<id>/asset.json   metadata (committed)
 *   assets/library/<kind>/<id>/thumb.jpg    thumbnail (committed)
 *   assets/library/<kind>/<id>/source/…     downloaded binaries (git-ignored; re-fetch from files[].url, checked by sha256)
 *   assets/library/index.json               search index (regenerated)
 */
export const LIBRARY_DIR = path.join(ROOT, "assets", "library");

export const assetDir = (a: Pick<Asset, "kind" | "id">, root = LIBRARY_DIR) => path.join(root, a.kind, a.id);

export function loadAssets(root = LIBRARY_DIR): Asset[] {
  if (!fs.existsSync(root)) return [];
  const out: Asset[] = [];
  for (const kind of fs.readdirSync(root)) {
    const kd = path.join(root, kind);
    if (!fs.statSync(kd).isDirectory()) continue;
    for (const id of fs.readdirSync(kd)) {
      const f = path.join(kd, id, "asset.json");
      if (!fs.existsSync(f)) continue;
      const parsed = AssetSchema.safeParse(readJson(f));
      if (!parsed.success) throw new Error(`invalid ${path.relative(root, f)}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
      out.push(parsed.data);
    }
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export function getAsset(id: string, root = LIBRARY_DIR): Asset | undefined {
  return loadAssets(root).find((a) => a.id === id);
}

export function saveAsset(input: unknown, root = LIBRARY_DIR): Asset {
  const a = AssetSchema.parse(input);
  const dir = assetDir(a, root);
  fs.mkdirSync(dir, { recursive: true });
  writeJson(path.join(dir, "asset.json"), a);
  writeIndex(root);
  return a;
}

/** Files that are missing or whose checksum no longer matches. */
export function missingFiles(a: Asset, root = LIBRARY_DIR, hash: (p: string) => string): string[] {
  const dir = assetDir(a, root);
  return a.files.filter((f) => !fs.existsSync(path.join(dir, f.path)) || hash(path.join(dir, f.path)) !== f.sha256).map((f) => f.path);
}

export function mainFile(a: Asset, root = LIBRARY_DIR): string | undefined {
  const f = a.files.find((x) => x.role === "main");
  return f ? path.join(assetDir(a, root), f.path) : undefined;
}

export function recordAnimation(id: string, anim: Omit<ApprovedAnimation, "at"> & { at?: string }, root = LIBRARY_DIR): Asset {
  const a = getAsset(id, root);
  if (!a) throw new Error(`asset "${id}" not in library`);
  const rest = a.animations.filter((x) => !(x.project === anim.project && x.scene === anim.scene && x.preset === anim.preset));
  return saveAsset({ ...a, animations: [...rest, { ...anim, at: anim.at ?? new Date().toISOString() }] }, root);
}

/* ------------------------------------------------------------------ search */

/** small synonym table so natural words find assets tagged with the catalogue's words */
const SYNONYMS: Record<string, string[]> = {
  walkman: ["cassette", "player", "tape"],
  stereo: ["boombox", "radio", "audio"],
  phone: ["smartphone", "mobile", "device"],
  computer: ["laptop", "pc", "computer"],
  pcb: ["circuit", "board", "motherboard"],
  gadget: ["electronics", "device"],
  speaker: ["loudspeaker", "audio"],
  light: ["lamp", "lighting", "bulb"],
  studio: ["studio", "softbox", "indoor"],
  environment: ["hdri", "sky"],
};

export const tokenize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .filter((w) => w.length > 1 && !STOP.has(w));
const STOP = new Set(["a", "an", "the", "of", "with", "for", "and", "to", "in", "on", "3d", "model"]);

export type SearchHit<T> = { item: T; score: number; matched: string[]; coverage: number };

/**
 * Rank documents by query tokens. Tag hits weigh 3, title 2, category/material/part 1.5, description 1; prefix
 * matches count half. `coverage` = share of query tokens matched (synonyms count as the original word).
 */
export function rankByQuery<T>(items: T[], query: string, fields: (x: T) => { tags: string[]; title: string; categories?: string[]; extra?: string[]; description?: string }): Array<SearchHit<T>> {
  const q = tokenize(query);
  if (!q.length) return items.map((item) => ({ item, score: 0, matched: [], coverage: 0 }));
  const hits: Array<SearchHit<T>> = [];
  for (const item of items) {
    const f = fields(item);
    const bags: Array<[string[], number]> = [
      [f.tags.flatMap(tokenize), 3],
      [tokenize(f.title), 2],
      [[...(f.categories ?? []), ...(f.extra ?? [])].flatMap(tokenize), 1.5],
      [tokenize(f.description ?? ""), 1],
    ];
    let score = 0;
    const matched: string[] = [];
    for (const word of q) {
      const variants = [word, ...(SYNONYMS[word] ?? [])];
      let best = 0;
      for (const [bag, w] of bags)
        for (const v of variants) {
          if (bag.includes(v)) best = Math.max(best, v === word ? w : w * 0.8);
          else if (v.length >= 4 && bag.some((t) => t.startsWith(v) || v.startsWith(t) && t.length >= 4)) best = Math.max(best, w * 0.5);
        }
      if (best > 0) matched.push(word);
      score += best;
    }
    if (score > 0) hits.push({ item, score: +score.toFixed(3), matched, coverage: matched.length / q.length });
  }
  return hits.sort((a, b) => b.score - a.score || b.coverage - a.coverage);
}

export function searchAssets(query: string, opts: { kind?: AssetKind; root?: string; assets?: Asset[] } = {}): Array<SearchHit<Asset>> {
  const all = (opts.assets ?? loadAssets(opts.root)).filter((a) => !opts.kind || a.kind === opts.kind);
  return rankByQuery(all, query, (a) => ({
    tags: a.tags,
    title: a.title,
    categories: a.categories,
    extra: [...a.materials, ...a.parts.map((p) => p.label ?? p.name), ...a.animations.map((x) => x.preset)],
    description: a.description,
  }));
}

/** Compact index for the workspace and quick greps. */
export function writeIndex(root = LIBRARY_DIR) {
  const assets = loadAssets(root);
  writeJson(path.join(root, "index.json"), {
    generated: "fv asset index (do not edit by hand)",
    count: assets.length,
    assets: assets.map((a) => ({
      id: a.id,
      kind: a.kind,
      title: a.title,
      tags: a.tags,
      provider: a.source.provider,
      license: a.license.id,
      thumbnail: a.thumbnail ? `${a.kind}/${a.id}/${a.thumbnail}` : null,
      parts: a.parts.length,
      animations: a.animations.map((x) => `${x.preset}:${x.status}`),
    })),
  });
}
