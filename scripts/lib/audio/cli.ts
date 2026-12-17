/** `fv audio …` — the sound design engine's command line. */
import fs from "node:fs";
import path from "node:path";
import { SOUND_CATEGORIES, type AudioPrefs, type SoundCategory } from "../../../src/schemas/audio";
import { c, PUBLIC_DIR, ROOT } from "../util";
import { analyzeFile } from "./analyze";
import { earshotBin, earshotMake } from "./earshot";
import { checkLicense } from "./licence";
import { findByRef, loadLibrary, saveLibrary, searchLibrary, upsert } from "./library";
import { fetchToLibrary, libIdFor, searchOpenverse } from "./openverse";
import { screenSound } from "./screen";
import { applyPlan, compareProject, ensureLibrary, makePlan, mixProject, printPlan, remixVideo, type AudioSource } from "./project-audio";

type Flags = Record<string, string | boolean>;
const str = (v: string | boolean | undefined) => (typeof v === "string" ? v : undefined);
const cat = (v: string | boolean | undefined): SoundCategory => {
  const s = str(v) ?? "other";
  if (!(SOUND_CATEGORIES as readonly string[]).includes(s)) throw new Error(`--category must be one of ${SOUND_CATEGORIES.join(", ")}`);
  return s as SoundCategory;
};
const from = (v: string | boolean | undefined): AudioSource => (str(v) === "storyboard" ? "storyboard" : "plan");

export const AUDIO_HELP = `fv audio — sound design engine
  library [words] [--category c] [--status any|candidate] [--json]   search the sound library (sound-library/index.json)
  seed                                  index + analyse the original set (public/sfx, public/music)
  analyze <file|ref>                    timing/level/spectrum of one sound
  openverse <words> [--max-sec 4] [--min-sec 0.1] [--source freesound] [--refresh]
                                        search Openverse (cached, cc0/pdm/by only) — metadata only, no download
  fetch <openverse-id> --category c [--tags a,b] --allow-download
                                        download (cached) → public/sfx/lib/ as a *candidate* with licence + credit
  check [id…] [--candidates] [--approve-passing]   model-free audit (clipping, chopped tail, mono, harshness, floor);
                                        --approve-passing approves candidates with no failures (note says: awaiting a listen)
  approve <id> | reject <id> [--note "…"]  library review state (the planner uses approved sounds only)
  earshot "<request>" --category c [--dur s]   generate a take with earshot (only if installed) → candidate
  plan <id> [--intensity minimal|balanced|rich] [--transitions whoosh|swish|soft|none]
                                        event-driven SFX plan → projects/<id>/audio/plan.json + review/sound-plan.md
  apply <id> [--replace-all]            write the plan into storyboard.json (keeps hand-placed events)
  mix <id> [--from plan|storyboard] [--tag t]      audio-only mix + master → out/audio/<tag>/master.wav
  remix <id> [--from plan|storyboard] [--tag t] [--video in.mp4] [--out out.mp4] [--replace]
                                        mix + put it on an existing render (-c:v copy; picture md5 verified)
  compare <id> --a a.mp4 --b b.mp4 [--a-from storyboard] [--b-from plan] [--b-tag t]
                                        A/B audio QC → review/audio-compare.md`;

export async function audioCommand(sub: string | undefined, args: string[], flags: Flags) {
  switch (sub) {
    case "seed": {
      const r = ensureLibrary();
      console.log(c.green(`✔ library: ${r.lib.sounds.length} sounds (${r.added.length} added, ${r.analysed.length} analysed)`));
      return;
    }
    case "library": {
      const { lib } = ensureLibrary();
      const q = args.join(" ");
      const status = (str(flags.status) as "any" | "candidate" | "approved" | undefined) ?? "any";
      const hits = searchLibrary(lib, q, { category: str(flags.category), status });
      if (flags.json) return void console.log(JSON.stringify(hits.map((h) => ({ ...h.entry, score: h.score })), null, 1));
      for (const { entry: e, score } of hits.slice(0, Number(flags.limit ?? 40)))
        console.log(
          `${e.status === "approved" ? c.green("✔") : e.status === "candidate" ? c.yellow("?") : c.red("✗")} ${e.id.padEnd(18)} ${e.category.padEnd(11)} ${(e.analysis ? `${e.analysis.durationSec.toFixed(2)}s` : "").padEnd(7)} ${e.license.code.padEnd(8)} ${e.source.kind.padEnd(9)} ${c.dim(`${e.title.slice(0, 40)}${q ? ` · ${score.toFixed(1)}` : ""}${e.usage.length ? ` · used ${e.usage.length}×` : ""}`)}`,
        );
      console.log(c.dim(`${hits.length} match(es) · preview: workspace → Audio tab, or afplay public/<file>`));
      return;
    }
    case "analyze": {
      const t = args[0];
      if (!t) throw new Error("analyze <file|ref>");
      const lib = loadLibrary();
      const e = findByRef(lib, t);
      const file = e ? path.join(PUBLIC_DIR, e.file) : path.resolve(ROOT, t);
      console.log(JSON.stringify(analyzeFile(file), null, 1));
      return;
    }
    case "openverse": {
      const q = args.join(" ");
      if (!q) throw new Error("openverse <words>");
      const r = await searchOpenverse({ q, maxSec: Number(flags["max-sec"] ?? 6), minSec: Number(flags["min-sec"] ?? 0.05), source: str(flags.source) }, { refresh: !!flags.refresh });
      const lib = loadLibrary();
      console.log(c.bold(`Openverse "${q}": ${r.candidates.length} usable of ${r.total} (${r.cached ? "cached" : "live"})`));
      for (const x of r.candidates)
        console.log(
          `  ${x.ok ? c.green("ok") : c.red("no")} ${x.id}  ${(x.durationSec ?? 0).toFixed(2)}s  ${x.license}${x.licenseVersion ? ` ${x.licenseVersion}` : ""}  ${x.filesize ? `${Math.round(x.filesize / 1024)} KB` : "?"}  ${x.provider}  ${c.dim(`${x.title.slice(0, 48)} — ${x.creator}`)}${findByRef(lib, `lib/${libIdFor(x.id)}`) ? c.bold(" [in library]") : ""}`,
        );
      return;
    }
    case "fetch": {
      const ovId = args[0];
      if (!ovId) throw new Error("fetch <openverse-id> --category c --allow-download");
      const lib = loadLibrary();
      const e = await fetchToLibrary(ovId, { category: cat(flags.category), tags: str(flags.tags)?.split(","), allowDownload: flags["allow-download"] === true, note: str(flags.note) });
      upsert(lib, e);
      saveLibrary(lib);
      console.log(c.green(`✔ ${e.id} "${e.title}" (${e.license.code}) → public/${e.file} as candidate. Listen, then: fv audio approve ${e.id}`));
      return;
    }
    case "check": {
      const lib = loadLibrary();
      const list = args.length ? lib.sounds.filter((s) => args.includes(s.id)) : lib.sounds.filter((s) => (flags.candidates ? s.status === "candidate" : true));
      let changed = false;
      for (const e of list) {
        const r = screenSound(e);
        const tag = r.verdict === "pass" ? c.green("pass") : r.verdict === "warn" ? c.yellow("warn") : c.red("FAIL");
        console.log(`${tag} ${e.id.padEnd(16)} ${e.title.slice(0, 34).padEnd(34)} ${c.dim(r.issues.join("; ") || `peak ${r.metrics.peakDb} dBFS, floor ${r.metrics.floorDb}`)}`);
        if (flags["approve-passing"] && e.status === "candidate") {
          if (r.verdict === "fail") {
            e.status = "rejected";
            e.note = `auto-screen failed: ${r.issues.join("; ")}`;
          } else {
            e.status = "approved";
            e.note = `auto-screened ${new Date().toISOString().slice(0, 10)} (${r.verdict}${r.issues.length ? `: ${r.issues.join("; ")}` : ""}); awaiting a human listen`;
          }
          changed = true;
        }
      }
      if (changed) saveLibrary(lib);
      return;
    }
    case "approve":
    case "reject": {
      const lib = loadLibrary();
      const e = lib.sounds.find((s) => s.id === args[0]);
      if (!e) throw new Error(`no library sound ${args[0]}`);
      if (sub === "approve") {
        const chk = checkLicense(e.license.code);
        if (!chk.ok) throw new Error(`cannot approve ${e.id}: ${chk.reason}`);
        if (!fs.existsSync(path.join(PUBLIC_DIR, e.file))) throw new Error(`file missing: public/${e.file}`);
      }
      e.status = sub === "approve" ? "approved" : "rejected";
      if (str(flags.note)) e.note = str(flags.note);
      saveLibrary(lib);
      console.log(c.green(`✔ ${e.id} ${e.status}`));
      return;
    }
    case "earshot": {
      const req = args.join(" ");
      if (!earshotBin()) throw new Error("earshot is not installed (needs your OK to install: github.com/Leonxlnx/earshot, MIT). The planner falls back to the local procedural set.");
      const lib = loadLibrary();
      const e = earshotMake(req, { category: cat(flags.category), durSec: flags.dur ? Number(flags.dur) : undefined });
      upsert(lib, e);
      saveLibrary(lib);
      console.log(c.green(`✔ ${e.id} generated → public/${e.file} (candidate)`));
      return;
    }
    case "plan": {
      const id = args[0];
      if (!id) throw new Error("plan <id>");
      const o: Partial<AudioPrefs> = {};
      if (str(flags.intensity)) o.intensity = str(flags.intensity) as AudioPrefs["intensity"];
      if (str(flags.transitions)) o.transitions = str(flags.transitions) as AudioPrefs["transitions"];
      const p = makePlan(id, o);
      printPlan(p);
      console.log(c.green(`✔ projects/${id}/audio/plan.json, projects/${id}/review/sound-plan.md`));
      return;
    }
    case "apply": {
      const n = applyPlan(args[0], flags["replace-all"] ? "replace-all" : "keep-manual");
      console.log(c.green(`✔ storyboard.json now has ${n} sfx events`));
      return;
    }
    case "mix": {
      const id = args[0];
      const t0 = Date.now();
      const r = mixProject(id, { from: from(flags.from), tag: str(flags.tag) ?? "mix" });
      console.log(c.green(`✔ ${r.master}  ${r.master_.I} LUFS  ${r.master_.TP} dBTP  LRA ${r.master_.LRA}  (${r.items.length} items, cached: ${r.cached.join(", ") || "none"}, ${((Date.now() - t0) / 1000).toFixed(1)} s)`));
      return;
    }
    case "remix": {
      const id = args[0];
      const t0 = Date.now();
      const r = remixVideo(id, { from: from(flags.from), tag: str(flags.tag) ?? "sound-v2", video: str(flags.video), out: str(flags.out), replace: flags.replace === true });
      console.log(c.green(`✔ ${r.remux.out}  audio ${r.mix.master_.I} LUFS / ${r.mix.master_.TP} dBTP · picture ${r.remux.identical ? "bit-identical (md5 " + r.remux.videoMd5After.slice(0, 12) + ")" : c.red("CHANGED")} · ${((Date.now() - t0) / 1000).toFixed(1)} s, no visual render`));
      if (!r.remux.identical) process.exitCode = 1;
      return;
    }
    case "compare": {
      const id = args[0];
      const a = str(flags.a);
      const b = str(flags.b);
      if (!id || !a || !b) throw new Error("compare <id> --a a.mp4 --b b.mp4");
      const r = compareProject(id, { a, b, aFrom: str(flags["a-from"]) === "plan" ? "plan" : "storyboard", bFrom: from(flags["b-from"]), bTag: str(flags["b-tag"]) });
      for (const row of r.rows) console.log(`  ${row.metric.padEnd(42)} A ${row.a.padEnd(14)} B ${row.b.padEnd(14)} ${row.better === "B" ? c.green("B") : row.better === "A" ? c.yellow("A") : row.better}  ${c.dim(row.target)}`);
      console.log(c.green(`✔ projects/${id}/review/audio-compare.md`));
      return;
    }
    default:
      console.log(AUDIO_HELP);
  }
}
