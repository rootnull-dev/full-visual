import fs from "node:fs";
import path from "node:path";
import type { AssetKind } from "../../../src/schemas/asset";
import { ASSET_KINDS } from "../../../src/schemas/asset";
import { c, CACHE_DIR, ROOT, run, sha256File, writeJson } from "../util";
import { assetDir, getAsset, LIBRARY_DIR, loadAssets, mainFile, missingFiles, recordAnimation, saveAsset, searchAssets, writeIndex } from "./library";
import { licenseVerdict } from "./licenses";
import { polyhavenCatalog, polyhavenFetch, polyhavenPlan, rankPolyhaven } from "./polyhaven";
import { GENERATORS, MANUAL_PROVIDERS, PROCEDURAL_RECIPES, routeAsset, STRONG_COVERAGE, type ExternalProvider } from "./router";
import { pickEngine } from "./engine";
import { BLENDER_SCRIPT, blenderVersion, findBlender } from "../blender";

type Flags = Record<string, string | boolean>;
const kindOf = (f: Flags): AssetKind | undefined => {
  const k = f.kind as string | undefined;
  if (k && !(ASSET_KINDS as readonly string[]).includes(k)) throw new Error(`--kind must be one of ${ASSET_KINDS.join(", ")}`);
  return k as AssetKind | undefined;
};

export const polyhavenProvider = (offline = false): ExternalProvider => ({
  id: "polyhaven",
  kinds: ["model", "hdri", "texture"],
  mode: "search",
  license: "CC0-1.0",
  note: "Poly Haven: CC0, no account; credit 'Poly Haven' in the UI per the API terms",
  search: async (need) =>
    rankPolyhaven(await polyhavenCatalog(need.kind, { offline }), need.query)
      .slice(0, 8)
      .map((h) => ({ id: h.item.id, title: h.item.name, provider: "polyhaven", license: "CC0-1.0", score: h.score, coverage: +h.coverage.toFixed(2), url: `https://polyhaven.com/a/${h.item.id}`, note: h.item.polycount ? `${h.item.polycount} polys` : undefined })),
});

export async function assetCommand(sub: string | undefined, args: string[], flags: Flags) {
  switch (sub) {
    case "list": {
      const kind = kindOf(flags);
      for (const a of loadAssets().filter((x) => !kind || x.kind === kind))
        console.log(`${c.bold(a.id.padEnd(22))} ${a.kind.padEnd(6)} ${a.license.id.padEnd(10)} ${a.source.provider.padEnd(10)} ${a.title}  ${c.dim(a.tags.slice(0, 6).join(", "))}`);
      return;
    }
    case "search": {
      const hits = searchAssets(args.join(" "), { kind: kindOf(flags) });
      if (!hits.length) console.log(c.yellow("no library matches — try `fv asset route`"));
      for (const h of hits.slice(0, 12))
        console.log(`${h.score.toFixed(1).padStart(5)} ${c.bold(h.item.id.padEnd(22))} ${h.item.kind.padEnd(6)} ${h.item.license.id.padEnd(10)} ${Math.round(h.coverage * 100)}%  ${c.dim(`matched: ${h.matched.join(", ")}`)}${h.item.animations.length ? c.green(`  anims: ${h.item.animations.map((x) => `${x.preset}(${x.status})`).join(", ")}`) : ""}`);
      return;
    }
    case "show": {
      const a = getAsset(args[0] ?? "");
      if (!a) throw new Error(`no asset "${args[0]}"`);
      console.log(JSON.stringify(a, null, 2));
      const miss = missingFiles(a, LIBRARY_DIR, sha256File);
      console.log(miss.length ? c.yellow(`missing/changed files: ${miss.join(", ")} (re-fetch)`) : c.green("all files present, checksums match"));
      const v = licenseVerdict(a.license.id);
      console.log(`licence: ${a.license.id} — commercial ${v.commercial ? "yes" : "NO"}, modify ${v.modify ? "yes" : "NO"}, attribution ${v.attribution ? "required" : "no"}${v.review ? ", REVIEW" : ""}`);
      return;
    }
    case "route": {
      const kind = kindOf(flags) ?? "model";
      const res = await routeAsset(
        { query: args.join(" "), kind, commercial: flags["non-commercial"] ? false : true, modify: Boolean(flags.modify), needsParts: Boolean(flags.parts) },
        { assets: loadAssets(), external: [polyhavenProvider(Boolean(flags.offline)), ...MANUAL_PROVIDERS], procedural: PROCEDURAL_RECIPES, generators: GENERATORS, env: process.env },
      );
      if (flags.json) return console.log(JSON.stringify(res, null, 2));
      for (const s of res.steps) {
        const mark = s === res.decision ? c.green("→") : " ";
        const col = s.status === "ready" ? c.green : s.status === "needs-download" || s.status === "needs-approval" ? c.yellow : c.dim;
        console.log(`${mark} ${s.tier.padEnd(10)} ${s.provider.padEnd(10)} ${col(s.status.padEnd(14))} ${s.action}${s.reason ? c.dim(`  (${s.reason})`) : ""}`);
        for (const k of s.candidates.slice(0, 3)) console.log(c.dim(`      ${k.id}  ${k.license}  ${Math.round(k.coverage * 100)}%  ${k.title}${k.note ? `  ${k.note}` : ""}`));
      }
      console.log(c.dim(`\n"covers" = share of query words matched (strong ≥ ${STRONG_COVERAGE * 100}%). Downloads and paid generation need the user's OK.`));
      return;
    }
    case "fetch": {
      // fv asset fetch polyhaven <id> --kind model --res 2k --confirm-download
      const [provider, id] = args;
      if (provider !== "polyhaven") throw new Error("only `polyhaven` can be fetched automatically; other providers are manual (`fv asset add`)");
      const kind = kindOf(flags) ?? "model";
      const res = (flags.res as string) ?? (kind === "hdri" ? "1k" : "2k");
      const plan = await polyhavenPlan(id, kind, res);
      console.log(`${plan.info.name} (${id}) — Poly Haven, CC0-1.0 — ${plan.files.length} files, ${(plan.bytes / 1e6).toFixed(2)} MB`);
      if (!flags["confirm-download"]) {
        console.log(c.yellow("Not downloaded. Ask the user (source, size, licence above), then re-run with --confirm-download."));
        return;
      }
      const a = await polyhavenFetch(id, kind, res);
      console.log(c.green(`saved ${a.id} → ${path.relative(ROOT, assetDir(a))}`));
      if (kind === "model" || kind === "hdri") await thumbnail(a.id);
      return;
    }
    case "add": {
      // fv asset add <file> --id x --kind model --title "…" --license CC0-1.0 --provider local --tags "a,b" [--url] [--author]
      const file = args[0];
      if (!file || !fs.existsSync(file)) throw new Error("usage: fv asset add <file> --id <id> --kind <kind> --title … --license … [--provider local|sketchfab|simready|iconify|svgrepo] [--tags a,b] [--url] [--author]");
      for (const k of ["id", "kind", "title", "license"]) if (!flags[k]) throw new Error(`--${k} is required`);
      const kind = kindOf(flags)!;
      const dir = assetDir({ kind, id: flags.id as string });
      const dest = path.join(dir, "source", path.basename(file));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(file, dest);
      const a = saveAsset({
        version: 1,
        id: flags.id,
        kind,
        title: flags.title,
        tags: String(flags.tags ?? "").split(",").map((s) => s.trim()).filter(Boolean),
        source: { provider: (flags.provider as string) ?? "local", url: flags.url as string | undefined, authors: flags.author ? [String(flags.author)] : [], retrievedAt: new Date().toISOString() },
        license: { id: flags.license, attribution: flags.attribution as string | undefined, url: flags["license-url"] as string | undefined },
        files: [{ path: path.relative(dir, dest), role: "main", format: path.extname(dest).slice(1), bytes: fs.statSync(dest).size, sha256: sha256File(dest), url: flags.url as string | undefined }],
      });
      const v = licenseVerdict(a.license.id);
      console.log(c.green(`added ${a.id}`), v.review || !v.commercial ? c.yellow(`licence: ${v.note}`) : c.dim(v.note));
      if (kind === "model" || kind === "hdri") await thumbnail(a.id);
      return;
    }
    case "thumb":
      await thumbnail(args[0]);
      return;
    case "inspect": {
      const info = await blenderInspect(args[0]);
      console.log(JSON.stringify(info, null, 1));
      return;
    }
    case "approve": {
      // fv asset approve <id> --project p --scene s [--preset explode] [--note …]
      const a = getAsset(args[0] ?? "");
      if (!a) throw new Error(`no asset "${args[0]}"`);
      const match = a.animations.filter((x) => (!flags.project || x.project === flags.project) && (!flags.scene || x.scene === flags.scene) && (!flags.preset || x.preset === flags.preset));
      if (!match.length) throw new Error("no recorded animation matches (render it with `fv blender` first)");
      for (const m of match) recordAnimation(a.id, { ...m, status: "approved", note: (flags.note as string) ?? m.note, at: new Date().toISOString() });
      console.log(c.green(`approved ${match.length} animation(s) on ${a.id}`));
      return;
    }
    case "index":
      writeIndex();
      console.log(c.green(`index: ${loadAssets().length} assets`));
      return;
    case "engine": {
      // fv asset engine --dims 3d --realism photoreal --model library --effects exploded,dof --changes 2 --seconds 6
      const r = pickEngine({
        dims: (flags.dims as "2d" | "3d") ?? "3d",
        subject: flags.subject as "physical" | "abstract" | "data" | "type" | "ui" | undefined,
        realism: flags.realism as "flat" | "stylised" | "photoreal" | undefined,
        model: flags.model as "none" | "procedural" | "library" | "library-gltf" | "library-blend" | undefined,
        effects: String(flags.effects ?? "").split(",").filter(Boolean),
        wordSyncedChanges: flags.changes ? Number(flags.changes) : undefined,
        durationSec: flags.seconds ? Number(flags.seconds) : undefined,
      });
      console.log(`${c.bold(r.engine)}\n${r.reasons.map((x) => `  - ${x}`).join("\n")}`);
      return;
    }
    default:
      console.log(`fv asset <list|search|show|route|fetch|add|thumb|inspect|approve|index|engine>
  search <words> [--kind model]        rank the local library (tags, title, parts, materials, approved animations)
  route <need> [--kind model] [--parts] [--modify] [--offline] [--json]
                                       local → external (Poly Haven) → customise → procedural → AI (paid, approval)
  fetch polyhaven <id> [--kind model|hdri] [--res 2k] --confirm-download   (ask the user first)
  add <file> --id --kind --title --license [--provider] [--tags] [--url] [--author] [--attribution]
  thumb <id> | inspect <id> | approve <id> --project --scene | index
  engine --dims 3d [--subject physical] --realism photoreal --model procedural|library-gltf|library-blend --effects exploded,dof --changes 2`);
  }
}

async function runBlenderJob(job: Record<string, unknown>, dir: string) {
  const bin = findBlender();
  if (!bin) throw new Error("Blender not found (set BLENDER_BIN)");
  fs.mkdirSync(dir, { recursive: true });
  const jf = path.join(dir, "job.json");
  writeJson(jf, job);
  run(bin, ["-b", "--factory-startup", "--python-exit-code", "1", "-P", BLENDER_SCRIPT, "--", jf], { quiet: true });
}

export async function blenderInspect(id: string) {
  const a = getAsset(id);
  if (!a || a.kind !== "model") throw new Error(`no model "${id}"`);
  const dir = path.join(CACHE_DIR, "blender-inspect", id);
  await runBlenderJob({ mode: "inspect", frames: 1, model: { path: mainFile(a) }, output: { dir, width: 512, height: 512 }, parts: { split: "auto", max: 8, layers: 4 }, presets: {} }, dir);
  const info = JSON.parse(fs.readFileSync(path.join(dir, "scene-info.json"), "utf8"));
  saveAsset({ ...a, parts: info.parts.map((p: { name: string; vertices: number }) => ({ name: p.name, vertices: p.vertices })), materials: info.materials, dimensions: info.dimensions_original_m });
  return info;
}

/** Library thumbnail: models via Blender (Eevee, studio light, three-quarter view); HDRIs via ffmpeg. */
export async function thumbnail(id: string) {
  const a = getAsset(id);
  if (!a) throw new Error(`no asset "${id}"`);
  const dir = assetDir(a);
  const main = mainFile(a)!;
  if (a.kind === "model") {
    const hdri = loadAssets().find((x) => x.kind === "hdri");
    await runBlenderJob(
      {
        mode: "thumbnail",
        frames: 1,
        engine: "eevee",
        samples: 32,
        model: { path: main },
        hdri: hdri ? { path: mainFile(hdri), strength: 0.8 } : undefined,
        output: { dir, width: 512, height: 512, name: "thumb.jpg" },
        parts: { split: "objects" },
        presets: { look: "realistic", lighting: "product-softbox", camera: { move: "static", lens: 60, start_deg: -35, elevation_deg: 18, fill_w: 0.7, fill_h: 0.7, dof: false } },
        save_blend: false,
        track: false,
      },
      path.join(CACHE_DIR, "blender-thumb", id),
    );
    fs.rmSync(path.join(dir, "scene-info.json"), { force: true });
    await blenderInspect(id);
  } else if (a.kind === "hdri") {
    run("ffmpeg", ["-loglevel", "error", "-y", "-i", main, "-vf", "scale=512:-1,eq=gamma=1.4", "-frames:v", "1", path.join(dir, "thumb.jpg")], { quiet: true });
  } else return;
  const fresh = getAsset(id)!;
  saveAsset({ ...fresh, thumbnail: "thumb.jpg" });
  console.log(c.green(`thumbnail: ${path.relative(ROOT, path.join(dir, "thumb.jpg"))}`));
}

export async function blenderDoctor() {
  const bin = findBlender();
  if (!bin) return console.log(c.red("✖ Blender not found"));
  console.log(`${c.green("✔")} ${blenderVersion(bin)}  ${c.dim(bin)}`);
  console.log(`${c.green("✔")} runner ${path.relative(ROOT, BLENDER_SCRIPT)}`);
}
