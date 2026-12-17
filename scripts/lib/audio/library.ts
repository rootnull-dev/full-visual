/**
 * The permanent sound library: sound-library/index.json (committed) indexes every sound the planner may use —
 * the project-original procedural set (public/sfx, public/music) plus promoted Openverse recordings and generated
 * takes stored under public/sfx/lib/. Each entry keeps source, licence, attribution, analysis and usage history.
 * Storyboard `sfx[].sound` = the entry's ref (file relative to public/sfx without .wav), e.g. "whoosh" or "lib/ov-1a2b3c4d".
 */
import fs from "node:fs";
import path from "node:path";
import { SoundLibrarySchema, type SoundCategory, type SoundEntry, type SoundLibrary } from "../../../src/schemas/audio";
import { PUBLIC_DIR, readJson, ROOT, sha256File, writeJson } from "../util";

export const LIBRARY_DIR = path.join(ROOT, "sound-library");
export const LIBRARY_INDEX = path.join(LIBRARY_DIR, "index.json");
export const LIB_AUDIO_DIR = path.join(PUBLIC_DIR, "sfx", "lib");

export function loadLibrary(file = LIBRARY_INDEX): SoundLibrary {
  if (!fs.existsSync(file)) return { version: 1, sounds: [] };
  const r = SoundLibrarySchema.safeParse(readJson(file));
  if (!r.success) throw new Error(`${path.relative(ROOT, file)} invalid:\n${r.error.issues.slice(0, 8).map((i) => ` - ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  return r.data;
}

export function saveLibrary(lib: SoundLibrary, file = LIBRARY_INDEX) {
  lib.sounds.sort((a, b) => a.category.localeCompare(b.category) || a.id.localeCompare(b.id));
  writeJson(file, lib);
}

/** storyboard sound name for an entry (only sfx/ files are addressable as sfx[].sound) */
export function soundRef(e: Pick<SoundEntry, "file">): string | null {
  const m = /^sfx\/(.+)\.wav$/.exec(e.file);
  return m ? m[1] : null;
}

export function entryPath(e: Pick<SoundEntry, "file">) {
  return path.join(PUBLIC_DIR, e.file);
}

export function findByRef(lib: SoundLibrary, ref: string): SoundEntry | undefined {
  return lib.sounds.find((s) => soundRef(s) === ref || s.id === ref || s.file === ref);
}

export function upsert(lib: SoundLibrary, e: SoundEntry) {
  const i = lib.sounds.findIndex((s) => s.id === e.id);
  if (i >= 0) lib.sounds[i] = { ...lib.sounds[i], ...e, usage: lib.sounds[i].usage.length ? lib.sounds[i].usage : e.usage };
  else lib.sounds.push(e);
}

// ------------------------------------------------------------------ search

const tokens = (s: string) => s.toLowerCase().split(/[^a-z0-9+]+/).filter(Boolean);

/** Synonyms that make words in a cue / query find the right family. */
const SYN: Record<string, string[]> = {
  whoosh: ["swoosh", "swish", "woosh", "air", "pass", "transition", "swipe"],
  click: ["tap", "press", "button", "ui", "select"],
  pop: ["bubble", "appear", "blip"],
  impact: ["hit", "thump", "boom", "punch", "slam", "land", "reveal"],
  mechanical: ["clack", "latch", "click", "servo", "gear", "machine", "snap"],
  typing: ["keyboard", "key", "type", "keystroke"],
  riser: ["build", "rise", "tension", "swell"],
  hum: ["drone", "engine", "noise", "room", "tone", "ambience"],
  chime: ["bell", "ding", "notification", "success"],
  data: ["blip", "beep", "computer", "digital", "count"],
};

export function expandQuery(q: string): string[] {
  const t = tokens(q);
  const out = new Set(t);
  for (const w of t) {
    for (const [k, v] of Object.entries(SYN)) if (k === w || v.includes(w)) [k, ...v].forEach((x) => out.add(x));
  }
  return [...out];
}

export type SearchOpts = { category?: SoundCategory | string; status?: SoundEntry["status"] | "any"; recorded?: boolean; maxDurationSec?: number; minDurationSec?: number; source?: string };

/** Ranked text search over id/title/tags/description/category (+ synonyms). Approved sounds only unless status given. */
export function searchLibrary(lib: SoundLibrary, q: string, opts: SearchOpts = {}): Array<{ entry: SoundEntry; score: number }> {
  const terms = tokens(q);
  const expanded = expandQuery(q);
  const status = opts.status ?? "approved";
  return lib.sounds
    .filter((s) => (status === "any" ? s.status !== "rejected" : s.status === status))
    .filter((s) => !opts.category || s.category === (opts.category as SoundCategory))
    .filter((s) => opts.recorded === undefined || s.recorded === opts.recorded)
    .filter((s) => !opts.source || s.source.kind === opts.source)
    .filter((s) => {
      const d = s.analysis?.durationSec;
      return d === undefined || ((opts.maxDurationSec === undefined || d <= opts.maxDurationSec) && (opts.minDurationSec === undefined || d >= opts.minDurationSec));
    })
    .map((entry) => {
      const hay = { id: tokens(entry.id), title: tokens(entry.title), tags: entry.tags.flatMap(tokens), desc: tokens(entry.description ?? ""), cat: [entry.category as string] };
      let score = 0;
      for (const t of expanded) {
        const direct = terms.includes(t) ? 1 : 0.45;
        if (hay.id.includes(t)) score += 3 * direct;
        if (hay.cat.includes(t)) score += 2.5 * direct;
        if (hay.tags.includes(t)) score += 2 * direct;
        if (hay.title.includes(t)) score += 1.5 * direct;
        if (hay.desc.includes(t)) score += 0.8 * direct;
      }
      if (!terms.length) score = 1;
      return { entry, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
}

// ------------------------------------------------------------------ usage history

export function recordUsage(lib: SoundLibrary, project: string, uses: Array<{ ref: string; at: number; role?: string }>, state: "planned" | "approved" = "planned") {
  const date = new Date().toISOString();
  for (const s of lib.sounds) s.usage = s.usage.filter((u) => !(u.project === project && u.state === state));
  for (const u of uses) {
    const e = findByRef(lib, u.ref);
    if (e) e.usage.push({ project, at: Math.round(u.at * 1000) / 1000, role: u.role, date, state });
  }
}

// ------------------------------------------------------------------ seeding from the original procedural set

type SynthManifest = { license: string; sounds: Record<string, { file: string; category: string; description: string; durationSec: number }> };

const CAT_MAP: Record<string, SoundCategory> = { transition: "transition", ui: "ui", impact: "impact", build: "build", typing: "typing", mechanical: "mechanical", ambience: "ambience", data: "data" };
/** finer categories than the synth manifest records */
const CAT_OVERRIDE: Record<string, SoundCategory> = { "data-blips": "data" };
const EXTRA_TAGS: Record<string, string[]> = {
  whoosh: ["whoosh", "air", "transition", "push"],
  "whoosh-soft": ["whoosh", "soft", "transition", "blur"],
  swish: ["swish", "whip", "fast"],
  "click-soft": ["click", "button", "ui"],
  tick: ["tick", "select", "ui"],
  pop: ["pop", "appear", "callout", "ui"],
  "data-blips": ["data", "blip", "count", "digital"],
  chime: ["chime", "bell", "success", "notification"],
  thump: ["thump", "land", "impact", "low"],
  "impact-reveal": ["impact", "reveal", "hit", "title"],
  riser: ["riser", "build", "tension"],
  "mech-clack": ["mechanical", "clack", "latch", "explode"],
  "hum-engine": ["hum", "engine", "noise", "drone", "loop"],
  "room-tone": ["room", "tone", "air", "bed", "loop"],
  "key-1": ["key", "typing", "keyboard"],
  "key-2": ["key", "typing", "keyboard"],
  "key-3": ["key", "typing", "keyboard"],
};

/** Index the original procedural sounds (public/sfx/manifest.json, public/music/manifest.json) as approved entries. */
export function seedOriginals(lib: SoundLibrary): string[] {
  const added: string[] = [];
  const now = new Date().toISOString();
  const add = (id: string, file: string, category: SoundCategory, title: string, description: string, loopable: boolean, generator: string) => {
    const abs = path.join(PUBLIC_DIR, file);
    if (!fs.existsSync(abs)) return;
    const prev = lib.sounds.find((s) => s.id === id);
    upsert(lib, {
      id,
      title,
      file,
      category,
      tags: EXTRA_TAGS[id] ?? [category],
      description,
      loopable,
      recorded: false,
      source: { kind: "original", generator },
      license: { code: "original", commercial: true, modification: true, attributionRequired: false, verified: "made in this project" },
      status: prev?.status ?? "approved",
      analysis: prev?.analysis,
      usage: prev?.usage ?? [],
      sha256: sha256File(abs),
      addedAt: prev?.addedAt ?? now,
    });
    if (!prev) added.push(id);
  };
  const sfxMan = path.join(PUBLIC_DIR, "sfx", "manifest.json");
  if (fs.existsSync(sfxMan)) {
    const m = readJson<SynthManifest>(sfxMan);
    for (const [id, s] of Object.entries(m.sounds)) {
      const loop = s.category === "ambience";
      add(id, `sfx/${s.file}`, CAT_OVERRIDE[id] ?? CAT_MAP[s.category] ?? "other", id, s.description, loop, "tools/python/sfx_synth.py (procedural, no samples)");
    }
  }
  const musMan = path.join(PUBLIC_DIR, "music", "manifest.json");
  if (fs.existsSync(musMan)) {
    // { "<file>.wav": { license, loop } }
    const m = readJson<Record<string, { license?: string; loop?: boolean }>>(musMan);
    for (const [file, s] of Object.entries(m)) {
      const base = file.replace(/\.[a-z0-9]+$/i, "");
      add(`music-${base}`, `music/${file}`, "music", base, `music bed (${s.license ?? "original"})`, s.loop ?? true, "tools/python/sfx_synth.py (procedural composition)");
    }
  }
  return added;
}
