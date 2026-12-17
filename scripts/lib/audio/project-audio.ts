/**
 * Project-level glue for the sound engine: load a project's audio context, plan, mix, remux onto an existing render,
 * compare, and record licences/credits. Shared by `fv audio`, `fv render` and the workspace server.
 */
import fs from "node:fs";
import path from "node:path";
import { mergeAudioPrefs, type AudioPrefs, type SoundEntry } from "../../../src/schemas/audio";
import type { SfxEvent } from "../../../src/schemas/storyboard";
import type { Word } from "../../../src/schemas/words";
import { resolveProject, type ResolvedProject } from "../../../src/storyboard/timeline";
import { loadBrand, loadProject, projectDir, validate } from "../project";
import { c, PUBLIC_DIR, readJson, ROOT, writeJson } from "../util";
import { analyzeFile, loudness } from "./analyze";
import { compareMarkdown, compareRows, measureSide, type Expect } from "./compare";
import { findByRef, loadLibrary, recordUsage, saveLibrary, seedOriginals, soundRef } from "./library";
import { mixAudio, refSeconds, remux, type MixResult } from "./mix";
import { mergeSfx, planAudio, speechIntervals, type AudioPlan } from "./planner";

export type AudioSource = "storyboard" | "plan";

export const planPath = (id: string) => path.join(projectDir(id), "audio", "plan.json");

export function audioContext(id: string) {
  const { project, words, audioPath, audioDuration } = loadProject(id);
  const rep = validate(id);
  if (!rep.ok || !rep.resolved) throw new Error(`project "${id}" does not validate:\n - ${rep.errors.join("\n - ")}`);
  let brandAudio;
  try {
    brandAudio = loadBrand(project.brand).audio;
  } catch {
    brandAudio = undefined;
  }
  const prefs = mergeAudioPrefs(brandAudio, project.audio);
  return { project, words: words?.words ?? ([] as Word[]), audioPath, audioDuration, resolved: rep.resolved as ResolvedProject, prefs };
}

/** Make sure every library sound has an analysis (cheap; cached in the index). */
export function ensureLibrary(): { lib: ReturnType<typeof loadLibrary>; added: string[]; analysed: string[] } {
  const lib = loadLibrary();
  const added = seedOriginals(lib);
  const analysed: string[] = [];
  for (const s of lib.sounds) {
    const f = path.join(PUBLIC_DIR, s.file);
    if (!s.analysis && fs.existsSync(f)) {
      s.analysis = analyzeFile(f);
      analysed.push(s.id);
    }
  }
  if (added.length || analysed.length) saveLibrary(lib);
  return { lib, added, analysed };
}

export function makePlan(id: string, overrides: Partial<AudioPrefs> = {}): AudioPlan {
  const ctx = audioContext(id);
  const { lib } = ensureLibrary();
  const prefs = { ...ctx.prefs, ...overrides };
  const voiceLufs = ctx.audioPath ? (loudness(ctx.audioPath).I ?? -20) + (ctx.project.narration?.gainDb ?? 0) : -20;
  const plan = planAudio({ project: ctx.project, resolved: ctx.resolved, words: ctx.words, library: lib.sounds, prefs, voiceLufs });
  fs.mkdirSync(path.dirname(planPath(id)), { recursive: true });
  writeJson(planPath(id), plan);
  fs.mkdirSync(path.join(projectDir(id), "review"), { recursive: true });
  fs.writeFileSync(path.join(projectDir(id), "review", "sound-plan.md"), planMarkdown(plan, lib.sounds));
  recordUsage(lib, id, plan.sfx.map((e) => ({ ref: e.sound, at: refSecondsSafe(e.at, ctx.words), role: e.role })), "planned");
  saveLibrary(lib);
  return plan;
}

const refSecondsSafe = (r: SfxEvent["at"], words: Word[]) => {
  try {
    return refSeconds(r, new Map(words.map((w) => [w.id, w])));
  } catch {
    return 0;
  }
};

/** Write the plan's events into storyboard.json (hand-placed events kept unless replace-all). */
export function applyPlan(id: string, mode: "keep-manual" | "replace-all" = "keep-manual") {
  const plan = readJson<AudioPlan>(planPath(id));
  const sbPath = path.join(projectDir(id), "storyboard.json");
  const sb = readJson<Record<string, unknown> & { sfx?: SfxEvent[] }>(sbPath);
  sb.sfx = mergeSfx((sb.sfx ?? []) as SfxEvent[], plan, mode);
  if (plan.music) sb.music = plan.music;
  writeJson(sbPath, sb);
  return sb.sfx.length;
}

function sourceSfx(id: string, from: AudioSource, ctx: ReturnType<typeof audioContext>): { sfx: SfxEvent[]; music: AudioPlan["music"]; hits: number[] } {
  if (from === "plan") {
    if (!fs.existsSync(planPath(id))) throw new Error(`no plan at ${path.relative(ROOT, planPath(id))} — run \`fv audio plan ${id}\``);
    // the plan alone (a proposal); `fv audio apply` merges it with hand-placed storyboard events
    const plan = readJson<AudioPlan>(planPath(id));
    return { sfx: plan.sfx, music: plan.music, hits: plan.cues.filter((c) => c.kept && (c.kind === "reveal" || c.kind === "impact")).map((c) => c.t) };
  }
  return { sfx: ctx.project.sfx, music: ctx.project.music ?? null, hits: [] };
}

export function mixProject(id: string, o: { from: AudioSource; tag: string; clarity?: boolean; credits?: boolean }): MixResult {
  const ctx = audioContext(id);
  const src = sourceSfx(id, o.from, ctx);
  const out = path.join(projectDir(id), "out", "audio", o.tag);
  const res = mixAudio(
    {
      id,
      durationSec: ctx.resolved.durationInFrames / ctx.resolved.fps,
      narration: ctx.audioPath && ctx.project.narration ? { file: ctx.audioPath, gainDb: ctx.prefs.narration.gainDb + ctx.project.narration.gainDb } : null,
      sfx: src.sfx,
      music: src.music,
      words: ctx.words,
      clarity: o.clarity ?? ctx.prefs.narration.clarity,
      target: { lufs: ctx.project.quality.loudnessLufs ?? ctx.prefs.loudnessLufs, truePeakDb: ctx.project.quality.truePeakDb ?? ctx.prefs.truePeakDb },
      hits: src.hits,
    },
    out,
  );
  if (o.credits !== false) recordCredits(id, src.sfx.map((e) => e.sound).concat(src.music ? [src.music.src] : []));
  return res;
}

/** Mix and put the new audio on an existing render without touching its picture. */
export function remixVideo(id: string, o: { from: AudioSource; tag: string; video?: string; out?: string; replace?: boolean }) {
  const outDir = path.join(projectDir(id), "out");
  const finalMp4 = path.join(outDir, `${id}-final.mp4`);
  // picture source: an explicit file, else the muted picture an engine render keeps, else the last final render
  const picture = path.join(outDir, `${id}-final.video.mp4`);
  const video = o.video ? path.resolve(ROOT, o.video) : fs.existsSync(picture) ? picture : finalMp4;
  if (!fs.existsSync(video)) throw new Error(`no video at ${path.relative(ROOT, video)} — render once with \`fv render ${id}\``);
  const mix = mixProject(id, o);
  const out = o.out ? path.resolve(ROOT, o.out) : o.replace ? finalMp4 : path.join(outDir, `${id}-final.${o.tag}.mp4`);
  // never write over the input while reading it; keep the previous version once
  const tmp = out === video ? `${out}.tmp.mp4` : out;
  if (o.replace && fs.existsSync(finalMp4)) fs.copyFileSync(finalMp4, path.join(outDir, `${id}-final.prev.mp4`));
  const rm = remux(video, path.join(ROOT, mix.master), tmp);
  if (tmp !== out) fs.renameSync(tmp, out);
  rm.out = path.relative(ROOT, out);
  writeJson(path.join(projectDir(id), "out", "audio", o.tag, "remux.json"), { video: path.relative(ROOT, video), ...rm, at: new Date().toISOString() });
  return { mix, remux: rm };
}

/** expected anchor times + design data for a sfx list (for QC) */
function expectations(sfx: SfxEvent[], words: Word[], lib: SoundEntry[], planCues?: AudioPlan["cues"]) {
  const wm = new Map(words.map((w) => [w.id, w]));
  const expects: Expect[] = [];
  const sounds: Array<{ sound: string; anchorT: number; gainDb: number; ambience: boolean }> = [];
  for (const e of sfx) {
    const ent = findByRef({ version: 1, sounds: lib }, e.sound);
    const start = refSeconds(e.at, wm);
    const amb = e.loop || e.role === "ambience" || ent?.category === "ambience";
    const cue = planCues?.find((c) => c.kept && c.sound === e.sound && c.start !== undefined && Math.abs(c.start - Math.max(0, start)) < 0.002);
    const cat = ent?.category ?? "ui";
    const anchor: "onset" | "peak" = cue?.anchor ?? (["transition", "impact", "build", "movement"].includes(cat) ? "peak" : "onset");
    const a = ent?.analysis;
    const anchorT = Math.max(0, start) + (a ? (anchor === "onset" ? a.onsetSec : a.peakTimeSec) : 0) + (start < 0 ? start : 0);
    sounds.push({ sound: e.sound, anchorT, gainDb: e.gainDb, ambience: amb });
    if (!amb) expects.push({ t: anchorT, anchor, sound: e.sound, kind: cue?.kind ?? cat });
  }
  return { expects, sounds };
}

export function visualEventTimes(r: ResolvedProject): number[] {
  const t: number[] = [];
  r.scenes.forEach((s, i) => {
    if (i > 0 && s.transition.type !== "cut" && s.transition.frames > 0) t.push((s.startFrame + s.transition.frames / 2) / r.fps);
    for (const f of Object.values(s.events)) t.push(f / r.fps);
  });
  return [...new Set(t.map((x) => Math.round(x * 1000) / 1000))].sort((a, b) => a - b);
}

/** Compare two renders of the same project; A/B audio come from storyboard or plan. Writes review/audio-compare.md. */
export function compareProject(id: string, o: { a: string; b: string; aFrom: AudioSource; bFrom: AudioSource; bTag?: string; aLabel?: string; bLabel?: string }) {
  const ctx = audioContext(id);
  const { lib } = ensureLibrary();
  const speech = speechIntervals(ctx.words);
  const events = visualEventTimes(ctx.resolved);
  const D = ctx.resolved.durationInFrames / ctx.resolved.fps;
  const plan = fs.existsSync(planPath(id)) ? readJson<AudioPlan>(planPath(id)) : undefined;
  const side = (file: string, from: AudioSource, label: string, tag?: string) => {
    const src = sourceSfx(id, from, ctx);
    // stems of this design from the engine mixer (A: rebuilt from its own sfx list, no clarity chain = as originally mixed)
    const stemTag = tag ?? `stems-${from}`;
    const mj = path.join(projectDir(id), "out", "audio", stemTag, "mix.json");
    const stems = tag && fs.existsSync(mj) ? readJson<MixResult>(mj).stems : mixProject(id, { from, tag: stemTag, clarity: false, credits: false }).stems;
    const abs = (p: string | null) => (p ? path.join(ROOT, p) : null);
    const ex = expectations(src.sfx, ctx.words, lib.sounds, from === "plan" ? plan?.cues : undefined);
    // the voice exactly as it went into that mix: processed stem for engine mixes, raw narration otherwise
    const stemMix = tag ? path.join(projectDir(id), "out", "audio", tag, "mix.json") : null;
    const voiceRef = stemMix && fs.existsSync(stemMix) ? path.join(ROOT, readJson<MixResult>(stemMix).stems.voice ?? "") : ctx.audioPath;
    return measureSide({ label, file: path.resolve(ROOT, file), voiceRef: voiceRef && fs.existsSync(voiceRef) ? voiceRef : null, speech, expects: ex.expects, visualEvents: events, sounds: ex.sounds, durationSec: D, stems: { voice: abs(stems.voice), fx: abs(stems.fx), bed: abs(stems.bed) } });
  };
  const A = side(o.a, o.aFrom, o.aLabel ?? `original (${o.aFrom})`);
  const B = side(o.b, o.bFrom, o.bLabel ?? `improved (${o.bFrom})`, o.bTag);
  const rows = compareRows(A, B, { lufs: ctx.project.quality.loudnessLufs, tp: ctx.project.quality.truePeakDb });
  const md = compareMarkdown(`Audio comparison — ${id}`, A, B, rows, []);
  fs.mkdirSync(path.join(projectDir(id), "review"), { recursive: true });
  fs.writeFileSync(path.join(projectDir(id), "review", "audio-compare.md"), md);
  writeJson(path.join(projectDir(id), "review", "audio-compare.json"), { A, B, rows });
  return { A, B, rows };
}

/** Record licence + attribution of every non-original sound a project uses in projects/<id>/assets/manifest.json. */
export function recordCredits(id: string, refs: string[]) {
  const lib = loadLibrary();
  const used = [...new Set(refs)].map((r) => findByRef(lib, r) ?? lib.sounds.find((s) => s.file === r)).filter((e): e is SoundEntry => !!e);
  const ext = used.filter((e) => e.source.kind !== "original");
  const blocked = used.filter((e) => !e.license.commercial || !e.license.modification || e.status === "rejected");
  if (blocked.length) throw new Error(`blocked sounds in mix: ${blocked.map((b) => `${b.id} (${b.license.code}, ${b.status})`).join(", ")}`);
  const mp = path.join(projectDir(id), "assets", "manifest.json");
  const man = fs.existsSync(mp) ? readJson<{ assets: Array<Record<string, unknown>> }>(mp) : { assets: [] };
  man.assets = man.assets.filter((a) => !(a.kind === "audio" && a.auto === true));
  man.assets.push({
    file: "public/sfx/*.wav, public/music/*.wav (original set)",
    kind: "audio",
    source: "original",
    license: "original",
    generator: "tools/python/sfx_synth.py",
    note: `original procedural sounds used: ${used.filter((e) => e.source.kind === "original").map((e) => e.id).join(", ") || "none"}`,
    auto: true,
  });
  for (const e of ext)
    man.assets.push({
      file: `public/${e.file}`,
      kind: "audio",
      source: e.source.kind === "openverse" ? "licensed" : e.source.kind,
      license: e.license.code === "original" ? "original" : `${e.license.code}${e.license.version ? ` ${e.license.version}` : ""}`,
      url: e.source.landingUrl ?? e.source.url,
      creator: e.source.creator,
      attribution: e.license.attribution,
      attributionRequired: e.license.attributionRequired,
      library: e.id,
      note: e.source.generator,
      auto: true,
    });
  fs.mkdirSync(path.dirname(mp), { recursive: true });
  writeJson(mp, man);
  const credits = ext.filter((e) => e.license.attributionRequired).map((e) => e.license.attribution);
  if (credits.length) fs.writeFileSync(path.join(projectDir(id), "audio-credits.txt"), `Sound credits\n${credits.map((x) => `- ${x}`).join("\n")}\n`);
  return { used: used.length, external: ext.length, credits };
}

export function planMarkdown(p: AudioPlan, lib: SoundEntry[]): string {
  const name = (ref?: string) => (ref ? (findByRef({ version: 1, sounds: lib }, ref)?.title ?? ref) : "—");
  const out = [
    `# Sound plan — ${p.project}`,
    "",
    `Intensity **${p.prefs.intensity}**, transitions **${p.prefs.transitions}**, voice ${p.voiceLufs.toFixed(1)} LUFS. ${p.stats.kept}/${p.stats.cues} cues kept (${p.stats.perMinute}/min), ${p.stats.uniqueSounds} different sounds, transitions with sound ${p.stats.transitionsWithSound}, first sound at ${p.stats.firstSoundSec ?? "—"} s, longest gap ${p.stats.longestGapSec} s.`,
    "",
    "| t (s) | cue | kind | sound | anchor | start (s) | gain dB | why / dropped |",
    "|---|---|---|---|---|---|---|---|",
  ];
  for (const c of p.cues) out.push(`| ${c.t.toFixed(3)} | ${c.source} | ${c.kind} | ${c.kept ? name(c.sound) : "—"} | ${c.kept ? `${c.anchor} ${((c.anchorSec ?? 0) * 1000).toFixed(0)} ms ${c.nudgeMs ? `(${c.nudgeMs > 0 ? "+" : ""}${c.nudgeMs} ms)` : ""}` : ""} | ${c.start?.toFixed(3) ?? ""} | ${c.gainDb ?? ""}${c.underSpeech ? " (under voice)" : ""} | ${c.kept ? c.reason : `✗ ${c.drop}`} |`);
  out.push("", "## Ambience", "", ...p.ambience.map((a) => `- ${a.sound} ${a.from.toFixed(2)}→${a.to.toFixed(2)} s at ${a.gainDb} dB — ${a.reason}`), "");
  out.push("## Music", "", p.music ? `- ${p.music.src} at ${p.music.gainDb} dB, ducks ${p.music.duckDb} dB under speech, stops down before hits` : "- none (brand/project music disabled)", "");
  if (p.needs.length) out.push("## Retrieval needs (weak library matches)", "", ...p.needs.map((n) => `- \`fv audio openverse "${n.query}"\` (${n.category}) for ${n.cues.length} cue(s): ${n.cues.slice(0, 4).join(", ")}`), "");
  return out.join("\n");
}

export function printPlan(p: AudioPlan) {
  console.log(c.bold(`sound plan ${p.project}: ${p.stats.kept}/${p.stats.cues} cues, ${p.stats.perMinute}/min, ${p.stats.uniqueSounds} sounds, transitions ${p.stats.transitionsWithSound}`));
  for (const cu of p.cues) console.log(`  ${cu.t.toFixed(2).padStart(6)}s ${cu.kept ? c.green("●") : c.dim("○")} ${cu.kind.padEnd(10)} ${(cu.sound ?? "").padEnd(16)} ${cu.kept ? `${cu.gainDb} dB ${cu.anchor}` : c.dim(cu.drop ?? "")}  ${c.dim(cu.source)}`);
  for (const a of p.ambience) console.log(`  ambience ${a.sound} ${a.from.toFixed(1)}–${a.to.toFixed(1)}s ${a.gainDb} dB`);
  if (p.needs.length) console.log(c.yellow(`  retrieval needs: ${p.needs.map((n) => `${n.category}:"${n.query}"`).join(", ")}`));
}

export { soundRef, resolveProject };
