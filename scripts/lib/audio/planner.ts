/**
 * Event-driven sound planner. Reads what the picture does (scene transitions, narration-linked visual events and
 * their action text, scene intents) and what the voice does (word timings), then proposes a frame-accurate SFX plan:
 *
 *   cue extraction → priority + density budget → sound choice (library, variety, recordings for physical events)
 *   → anchoring (onset for clicks/pops/keys, loudest point for whooshes/impacts) + role nudges → level relative to
 *   the voice (quieter under speech) → ambience spans → music bed (optional).
 *
 * Rules are ported from real-sfx (Clipwing; anchors, role peaks, pacing), earshot launch kit (MIT; per-role offsets,
 * min gaps) and real-sound (MIT; whoosh lead, pools/jitter, machine-gun avoidance), recalibrated for narrated reels.
 * Pure: no file access — inputs are the project, resolved timeline, words and library entries.
 */
import type { AudioPrefs, SoundCategory, SoundEntry } from "../../../src/schemas/audio";
import type { Project, SfxEvent } from "../../../src/schemas/storyboard";
import type { ResolvedProject } from "../../../src/storyboard/timeline";
import type { Word } from "../../../src/schemas/words";
import { soundRef } from "./library";

export type CueKind = "transition" | "reveal" | "impact" | "mechanical" | "movement" | "ui" | "glow" | "data" | "typing" | "positive" | "build";
type Family = keyof AudioPrefs["levels"];

export type Cue = {
  /** the visual moment (seconds) the sound must hit */
  t: number;
  kind: CueKind;
  scene: string;
  /** transition:<scene> | event:<scene>/<id> */
  source: string;
  text: string;
  priority: number;
  reason: string;
};

export type PlannedCue = Cue & {
  kept: boolean;
  drop?: string;
  sound?: string;
  soundId?: string;
  /** where the file starts (seconds) */
  start?: number;
  anchor?: "onset" | "peak";
  anchorSec?: number;
  nudgeMs?: number;
  gainDb?: number;
  underSpeech?: boolean;
  /** best library score; low = a better sound should be retrieved (Openverse / earshot) */
  match?: number;
};

export type AmbienceSpan = { from: number; to: number; sound: string; gainDb: number; reason: string };

export type AudioPlan = {
  project: string;
  createdAt: string;
  prefs: AudioPrefs;
  voiceLufs: number;
  durationSec: number;
  cues: PlannedCue[];
  ambience: AmbienceSpan[];
  music: { src: string; gainDb: number; duckDb: number } | null;
  /** storyboard-compatible events (auto: true) */
  sfx: SfxEvent[];
  /** cues the library could not serve well → retrieval queries */
  needs: Array<{ query: string; category: SoundCategory; cues: string[] }>;
  stats: { cues: number; kept: number; perMinute: number; transitionsWithSound: string; uniqueSounds: number; firstSoundSec: number | null; longestGapSec: number };
};

// ------------------------------------------------------------------ cue extraction

/** action/id text → kind. First match wins; order matters (specific before generic). */
const RULES: Array<[RegExp, CueKind, number, string]> = [
  [/explod|separat|apart|disassembl|burst open|pops? open/i, "mechanical", 3, "parts separate"],
  [/\bstamp\b|slam|\bwait\b|\bhey\b|\bhit\b|thud|lands?\b/i, "impact", 3, "stamp / hit"],
  [/\btitle\b|reveal|logo|lockup|\bbadge\b|headline|big text|anc\b/i, "reveal", 3, "title / reveal"],
  [/count|\$|\bnumber|bars? (adjust|rise|grow|fill)|level bar|percent|year flips|flips to|\bscore|meter|graph|chart/i, "data", 2, "numbers / data"],
  [/\btyp(e|es|ing)\b|keyboard|cursor/i, "typing", 2, "typing"],
  [/flies|plane|\bsend|slides?|swipe|whip|zooms?\b|arrives|enters?\b|cards enter|travels?|moves?\b/i, "movement", 2, "object moves"],
  [/lights? up|glow|pulse|highlight|\blit\b|blink|shines?/i, "glow", 1, "lights up"],
  [/follow|share|subscribe|comment|part 2|✓|success|correct/i, "positive", 2, "positive / CTA"],
  [/rise|build|tension|lags|residual|can't keep up/i, "build", 1, "tension"],
  [/callout|label|chip|card|icon|prompt|question|appears|pops?\b|sketch|draws?|flips? in|swaps?/i, "ui", 2, "element appears"],
];

/** text that starts / ends a subject-ambience loop (e.g. an engine hum that ANC later cancels) */
const AMB_START = /engine|noise|street|traffic|crowd|rumble|machine hum|\bhum\b|wind|rain|city/i;
const AMB_END = /cancel|flatten|vanish|silen|quiet|stops?\b|drops?\b|disappear/i;

export function classify(text: string): { kind: CueKind; priority: number; reason: string } {
  for (const [re, kind, priority, reason] of RULES) if (re.test(text)) return { kind, priority, reason };
  return { kind: "ui", priority: 1, reason: "visual event" };
}

const TRANSITION_KIND: Record<string, { priority: number; family: "whoosh" | "swish" | "soft" }> = {
  "push-left": { priority: 3, family: "whoosh" },
  "push-up": { priority: 3, family: "whoosh" },
  "zoom-through": { priority: 3, family: "whoosh" },
  "whip-up": { priority: 3, family: "swish" },
  blur: { priority: 2, family: "soft" },
  crossfade: { priority: 1, family: "soft" },
  iris: { priority: 2, family: "soft" },
};

export function extractCues(project: Project, resolved: ResolvedProject): Cue[] {
  const cues: Cue[] = [];
  const fps = resolved.fps;
  resolved.scenes.forEach((s, i) => {
    if (i > 0 && s.transition.type !== "cut" && s.transition.frames > 0) {
      const tk = TRANSITION_KIND[s.transition.type] ?? { priority: 1, family: "soft" };
      cues.push({ t: (s.startFrame + s.transition.frames / 2) / fps, kind: "transition", scene: s.id, source: `transition:${s.id}`, text: `${s.transition.type} into ${s.id}`, priority: tk.priority, reason: `${s.transition.type} transition (${tk.family})` });
    }
    const def = project.scenes.find((x) => x.id === s.id);
    for (const ev of def?.events ?? []) {
      const f = s.events[ev.id];
      if (f === undefined) continue;
      const text = `${ev.id} ${ev.action ?? ""}`;
      const c = classify(text);
      cues.push({ t: f / fps, kind: c.kind, scene: s.id, source: `event:${s.id}/${ev.id}`, text: ev.action ?? ev.id, priority: c.priority, reason: c.reason });
    }
  });
  return cues.sort((a, b) => a.t - b.t);
}

// ------------------------------------------------------------------ speech

export type Interval = [number, number];

/** merged speech intervals (gaps < `bridge` s are joined) */
export function speechIntervals(words: Word[], bridge = 0.25): Interval[] {
  const out: Interval[] = [];
  for (const w of [...words].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && w.start - last[1] < bridge) last[1] = Math.max(last[1], w.end);
    else out.push([w.start, w.end]);
  }
  return out;
}
export const inSpeech = (iv: Interval[], t: number, pad = 0.05) => iv.some(([a, b]) => t >= a - pad && t <= b + pad);
/** seconds of silence after t before speech resumes (∞ when none) */
export function silenceAfter(iv: Interval[], t: number): number {
  if (inSpeech(iv, t, 0)) return 0;
  const next = iv.find(([a]) => a > t);
  return next ? next[0] - t : Infinity;
}

// ------------------------------------------------------------------ density

// sounds per minute by intensity. The approved hand mix of earbuds-anc ran ≈ 26/min; real-sfx's narrated norm is
// 3–9 gestures per 10 s (18–54/min); minimal stays near the reference video's measured 6–14/min.
const BUDGET: Record<AudioPrefs["intensity"], number> = { off: 0, minimal: 12, balanced: 24, rich: 36 };
const MIN_GAP = 0.25; // real-sfx: a gesture ends after a 0.25 s pause
const MAX_HOLE = 4; // real-sfx pacing: something new every 2–4 s
const LAYER_GAP = 0.08; // ≤ 80 ms apart = one gesture (max 2 layers here)

/**
 * Choose which cues get a sound, in phases, all inside the per-minute budget:
 *  1. featured: transitions (priority ≥ 2) and priority-3 events — an event may layer on a transition
 *  2. coverage: every scene gets at least one event sound
 *  3. pacing: fill holes > 4 s with the cue nearest the middle of the hole; a sound in the first 2 s
 *  4. remaining budget by priority, preferring cues far from already-kept ones
 */
export function applyDensity(cues: Cue[], durationSec: number, intensity: AudioPrefs["intensity"]): PlannedCue[] {
  const budget = intensity === "off" ? 0 : Math.max(3, Math.round((BUDGET[intensity] * durationSec) / 60));
  const planned: PlannedCue[] = cues.map((c) => ({ ...c, kept: false }));
  let kept = 0;
  const canKeep = (c: PlannedCue) => {
    if (c.kept || kept >= budget) return false;
    return !planned.some((o) => {
      if (!o.kept || Math.abs(o.t - c.t) >= MIN_GAP) return false;
      // layering: a featured event may sit on a transition's whoosh (one gesture), never two events
      const ev = o.kind === "transition" ? c : o;
      const layer = (o.kind === "transition") !== (c.kind === "transition") && ev.priority >= 3;
      return !layer || Math.abs(o.t - c.t) < LAYER_GAP;
    });
  };
  const keep = (c: PlannedCue, why?: string) => {
    if (!canKeep(c)) return false;
    c.kept = true;
    c.drop = undefined;
    if (why) c.reason += ` · ${why}`;
    kept++;
    return true;
  };
  const byPri = (a: PlannedCue, b: PlannedCue) => b.priority - a.priority || a.t - b.t;
  // 1. featured
  for (const c of planned.filter((c) => (c.kind === "transition" && c.priority >= 2) || c.priority >= 3).sort(byPri)) keep(c);
  // 2. coverage per scene
  for (const scene of [...new Set(planned.map((c) => c.scene))]) {
    if (planned.some((c) => c.kept && c.scene === scene && c.kind !== "transition")) continue;
    for (const c of planned.filter((c) => c.scene === scene && c.kind !== "transition").sort(byPri)) if (keep(c, "scene coverage")) break;
  }
  // 3. pacing
  const early = planned.filter((c) => c.t <= 2).sort(byPri);
  if (!planned.some((c) => c.kept && c.t <= 2)) for (const c of early) if (keep(c, "hook: a sound in the first 2 s")) break;
  for (let guard = 0; guard < 200 && kept < budget; guard++) {
    const times = [0, ...planned.filter((c) => c.kept).map((c) => c.t), durationSec].sort((a, b) => a - b);
    let best: { a: number; b: number } | null = null;
    for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] > MAX_HOLE && (!best || times[i] - times[i - 1] > best.b - best.a)) best = { a: times[i - 1], b: times[i] };
    if (!best) break;
    const mid = (best.a + best.b) / 2;
    const inside = planned.filter((c) => !c.kept && c.t > best!.a + MIN_GAP && c.t < best!.b - MIN_GAP).sort((x, y) => Math.abs(x.t - mid) - y.priority * 0.6 - (Math.abs(y.t - mid) - x.priority * 0.6));
    if (!inside.length || !inside.some((c) => keep(c, `pacing: fills a ${(best!.b - best!.a).toFixed(1)} s hole`))) {
      // no candidate: mark the hole as unfillable by shrinking the search (prevents looping)
      break;
    }
  }
  // 4. remaining budget: priority, then distance from kept cues
  const dist = (c: PlannedCue) => Math.min(...planned.filter((o) => o.kept).map((o) => Math.abs(o.t - c.t)), 99);
  for (const c of planned.filter((c) => !c.kept).sort((a, b) => b.priority - a.priority || dist(b) - dist(a))) keep(c);
  for (const c of planned)
    if (!c.kept && !c.drop) c.drop = kept >= budget ? `density budget (${budget} for ${durationSec.toFixed(0)} s at ${intensity})` : `within ${MIN_GAP}s of another sound`;
  return planned;
}

// ------------------------------------------------------------------ sound choice

type Want = { family: Family; categories: SoundCategory[]; query: string; anchor: "onset" | "peak"; nudgeMs: number; physical: boolean; maxSec: number };

function want(c: Cue, prefs: AudioPrefs): Want {
  switch (c.kind) {
    case "transition": {
      const fam = prefs.transitions === "soft" ? "soft" : prefs.transitions === "swish" ? "swish" : /whip/.test(c.text) ? "swish" : /blur|crossfade|iris/.test(c.text) ? "soft" : "whoosh";
      // earshot: whoosh peak lands +3…+37 ms after the move's apex
      return { family: "transition", categories: ["transition"], query: fam === "soft" ? "whoosh soft" : fam === "swish" ? "swish whip fast" : "whoosh air transition", anchor: "peak", nudgeMs: 20, physical: false, maxSec: 1.6 };
    }
    case "reveal":
      return { family: "impact", categories: ["impact"], query: "impact reveal hit title", anchor: "peak", nudgeMs: 0, physical: false, maxSec: 2.5 };
    case "impact":
      return { family: "impact", categories: ["impact"], query: "thump land hit stamp", anchor: "onset", nudgeMs: 30, physical: true, maxSec: 1.2 };
    case "mechanical":
      return { family: "mechanical", categories: ["mechanical", "foley"], query: "mechanical clack latch click", anchor: "onset", nudgeMs: -11, physical: true, maxSec: 1.2 };
    case "movement":
      return { family: "transition", categories: ["transition", "movement"], query: "swish whoosh fast", anchor: "peak", nudgeMs: 20, physical: false, maxSec: 1 };
    case "data":
      return { family: "data", categories: ["data", "ui"], query: "data blips digital count", anchor: "onset", nudgeMs: 0, physical: false, maxSec: 1.2 };
    case "typing":
      return { family: "typing", categories: ["typing"], query: "key typing keyboard", anchor: "onset", nudgeMs: 8, physical: true, maxSec: 0.4 };
    case "positive":
      return { family: "ui", categories: ["ui"], query: "chime success bell", anchor: "onset", nudgeMs: -20, physical: false, maxSec: 1.5 };
    case "glow":
      return { family: "ui", categories: ["ui"], query: "tick select glow", anchor: "onset", nudgeMs: 0, physical: false, maxSec: 0.6 };
    case "build":
      return { family: "build", categories: ["build"], query: "riser build tension", anchor: "peak", nudgeMs: -23, physical: false, maxSec: 2.5 };
    default:
      return { family: "ui", categories: ["ui"], query: "pop appear click", anchor: "onset", nudgeMs: 4, physical: false, maxSec: 0.6 };
  }
}

const toks = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

function scoreSound(e: SoundEntry, w: Want, c: Cue): number {
  let s = 0;
  const ci = w.categories.indexOf(e.category);
  if (ci < 0) return -1;
  s += ci === 0 ? 3 : 1.5;
  const hay = new Set([...toks(e.id), ...toks(e.title), ...e.tags.flatMap(toks)]);
  for (const q of toks(w.query)) if (hay.has(q)) s += 1;
  for (const q of toks(c.text)) if (q.length > 3 && hay.has(q)) s += 0.5;
  if (w.physical && e.recorded) s += 2; // physical events: a real recording beats synthesis
  const d = e.analysis?.durationSec ?? 1;
  if (d > w.maxSec) s -= 2;
  return s;
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
};

/** Choose sound, timing and level for each kept cue. */
export function chooseSounds(planned: PlannedCue[], library: SoundEntry[], prefs: AudioPrefs, voiceLufs: number, speech: Interval[]): void {
  const usable = library.filter((e) => e.status === "approved" && e.category !== "music" && e.category !== "ambience" && soundRef(e));
  const recent: Array<{ ref: string; t: number }> = [];
  for (const c of planned) {
    if (!c.kept) continue;
    const w = want(c, prefs);
    const under = inSpeech(speech, c.t, 0.1);
    const quietAfter = silenceAfter(speech, c.t);
    const ranked = usable
      .map((e) => {
        let s = scoreSound(e, w, c);
        const ref = soundRef(e)!;
        // variety (real-sound pools): avoid the same file within 4 s or among the last 3 sounds
        if (recent.slice(-3).some((r) => r.ref === ref)) s -= 1.2;
        if (recent.some((r) => r.ref === ref && c.t - r.t < 4)) s -= 2;
        // every earlier use costs a little more, so a pool rotates instead of machine-gunning one file
        s -= 0.9 * recent.filter((r) => r.ref === ref).length;
        // long tails mask the next words: penalise when speech resumes soon
        const d = e.analysis?.durationSec ?? 0.5;
        if (d > 0.9 && quietAfter < d * 0.6) s -= 1.5;
        return { e, s: s + hash(`${c.source}:${e.id}`) * 0.3 };
      })
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s);
    const best = ranked[0];
    c.match = best ? Math.round(best.s * 100) / 100 : 0;
    if (!best) {
      c.kept = false;
      c.drop = `no approved ${w.categories.join("/")} sound in the library`;
      continue;
    }
    const a = best.e.analysis;
    const anchorSec = a ? (w.anchor === "onset" ? a.onsetSec : a.peakTimeSec) : 0;
    const start = c.t - anchorSec + w.nudgeMs / 1000;
    if (start < 0 && c.t > 0.2) {
      // the anchor can't be reached before the video starts: shift onto the cue
    }
    // level: role target peak relative to the voice, +2 dB in speech gaps, ±1.5 dB deterministic jitter (real-sound pools)
    const target = voiceLufs + prefs.levels[w.family] + (under ? 0 : 2) + (hash(c.source) - 0.5) * 3;
    const peak = a?.peakDb ?? -3;
    c.sound = soundRef(best.e)!;
    c.soundId = best.e.id;
    c.start = Math.max(0, Math.round(start * 1000) / 1000);
    c.anchor = w.anchor;
    c.anchorSec = anchorSec;
    c.nudgeMs = w.nudgeMs;
    c.gainDb = Math.round(Math.max(-40, Math.min(6, target - peak)) * 10) / 10;
    c.underSpeech = under;
    recent.push({ ref: c.sound, t: c.t });
  }
}

// ------------------------------------------------------------------ ambience + music

export function planAmbience(project: Project, resolved: ResolvedProject, library: SoundEntry[], prefs: AudioPrefs, voiceLufs: number, durationSec: number): AmbienceSpan[] {
  const spans: AmbienceSpan[] = [];
  const amb = library.filter((e) => e.status === "approved" && e.category === "ambience" && soundRef(e));
  const pick = (q: RegExp) => amb.find((e) => q.test(`${e.id} ${e.tags.join(" ")}`));
  const lvl = (e: SoundEntry, rel: number) => Math.round(Math.max(-60, Math.min(0, voiceLufs + rel - (e.analysis?.lufs ?? e.analysis?.rmsDb ?? -30))) * 10) / 10;
  if (prefs.ambience.enabled && prefs.intensity !== "off") {
    const room = pick(/room|air|tone/);
    if (room) spans.push({ from: 0, to: durationSec, sound: soundRef(room)!, gainDb: lvl(room, prefs.ambience.gainDb), reason: "room-tone bed: keeps gaps from dropping to digital silence" });
  }
  if (prefs.intensity === "off") return spans;
  // subject ambience: an event that introduces noise runs until an event that cancels it (or the scene ends)
  const hum = pick(/engine|hum|rumble|drone/);
  if (!hum) return spans;
  resolved.scenes.forEach((s) => {
    const def = project.scenes.find((x) => x.id === s.id);
    const evs = (def?.events ?? []).map((e) => ({ e, t: (s.events[e.id] ?? s.startFrame) / resolved.fps, text: `${e.id} ${e.action ?? ""}` })).sort((a, b) => a.t - b.t);
    for (let i = 0; i < evs.length; i++) {
      if (!AMB_START.test(evs[i].text) || AMB_END.test(evs[i].text)) continue;
      // runs until the event that cancels it (≤ 8 s away), else across the next two events, capped at 6 s
      const end = evs.slice(i + 1).find((x) => AMB_END.test(x.text) && x.t - evs[i].t <= 8);
      const to = end ? end.t : Math.min(evs[i + 2]?.t ?? s.endFrame / resolved.fps, evs[i].t + 6, s.endFrame / resolved.fps);
      if (to - evs[i].t < 0.6) continue;
      if (spans.some((x) => x.sound === soundRef(hum) && evs[i].t < x.to)) continue;
      spans.push({ from: evs[i].t, to, sound: soundRef(hum)!, gainDb: lvl(hum, -22), reason: `subject sound: "${evs[i].e.action ?? evs[i].e.id}"${end ? ` until "${end.e.action ?? end.e.id}"` : " (capped)"}` });
      break;
    }
  });
  return spans;
}

export function planMusic(library: SoundEntry[], prefs: AudioPrefs, voiceLufs: number): AudioPlan["music"] {
  if (!prefs.music.enabled || prefs.intensity === "off") return null;
  const beds = library.filter((e) => e.status === "approved" && e.category === "music");
  const pickd = (prefs.music.src && beds.find((e) => e.file === prefs.music.src)) || beds.find((e) => e.tags.includes(prefs.music.style) || e.id.includes(prefs.music.style)) || beds[0];
  if (!pickd) return null;
  const fileL = pickd.analysis?.lufs ?? -20;
  return { src: pickd.file, gainDb: Math.round((voiceLufs + prefs.music.gainDb - fileL) * 10) / 10, duckDb: prefs.music.duckDb };
}

// ------------------------------------------------------------------ time refs

/** express seconds relative to the nearest preceding word start ("w12+0.034") so re-alignment keeps sync */
export function wordRef(t: number, words: Word[]): string | number {
  if (!words.length) return Math.round(t * 1000) / 1000;
  let best: Word | null = null;
  for (const w of words) if (w.start <= t + 1e-6 && (!best || w.start > best.start)) best = w;
  if (!best || t - best.start > 4) return Math.round(t * 1000) / 1000;
  const off = Math.round((t - best.start) * 1000) / 1000;
  return off === 0 ? `w${best.id}` : `w${best.id}${off > 0 ? "+" : "-"}${Math.abs(off)}`;
}

// ------------------------------------------------------------------ top level

export function planAudio(o: { project: Project; resolved: ResolvedProject; words: Word[]; library: SoundEntry[]; prefs: AudioPrefs; voiceLufs: number }): AudioPlan {
  const { project, resolved, words, library, prefs, voiceLufs } = o;
  const durationSec = resolved.durationInFrames / resolved.fps;
  const speech = speechIntervals(words);
  const cues = prefs.intensity === "off" ? [] : extractCues(project, resolved);
  const planned = applyDensity(cues, durationSec, prefs.intensity);
  if (prefs.transitions === "none") for (const c of planned) if (c.kind === "transition" && c.kept) Object.assign(c, { kept: false, drop: "brand: transitions = none" });
  chooseSounds(planned, library, prefs, voiceLufs, speech);
  const ambience = planAmbience(project, resolved, library, prefs, voiceLufs, durationSec);
  const music = planMusic(library, prefs, voiceLufs);

  const sfx: SfxEvent[] = [];
  for (const a of ambience)
    sfx.push({ at: wordRef(a.from, words), sound: a.sound, gainDb: a.gainDb, until: a.to >= durationSec - 0.01 ? `${durationSec.toFixed(3)}s` : wordRef(a.to, words), fadeIn: a.from === 0 ? 0.4 : 0.3, fadeOut: 0.5, loop: true, auto: true, role: "ambience", note: a.reason });
  for (const c of planned)
    if (c.kept && c.sound && c.start !== undefined)
      sfx.push({ at: wordRef(c.start, words), sound: c.sound, gainDb: c.gainDb ?? -12, fadeIn: 0, fadeOut: 0, loop: false, auto: true, role: c.kind, note: `${c.source}: ${c.reason} — ${c.anchor} on ${c.t.toFixed(3)} s` });

  // retrieval needs: weak matches for physical/featured cues
  const needs = new Map<string, { query: string; category: SoundCategory; cues: string[] }>();
  for (const c of planned) {
    if (!c.kept && !c.drop?.startsWith("no approved")) continue;
    const w = want(c, prefs);
    const weak = (c.match ?? 0) < 4 || (w.physical && !library.find((e) => e.id === c.soundId)?.recorded);
    if (!weak) continue;
    const key = `${w.categories[0]}:${w.query}`;
    const n = needs.get(key) ?? { query: w.query.split(" ").slice(0, 2).join(" "), category: w.categories[0], cues: [] };
    n.cues.push(c.source);
    needs.set(key, n);
  }

  const keptCues = planned.filter((c) => c.kept && c.sound);
  const times = keptCues.map((c) => c.t).sort((a, b) => a - b);
  let gap = times.length ? times[0] : durationSec;
  for (let i = 1; i < times.length; i++) gap = Math.max(gap, times[i] - times[i - 1]);
  if (times.length) gap = Math.max(gap, durationSec - times[times.length - 1]);
  const trans = planned.filter((c) => c.kind === "transition");
  return {
    project: project.id,
    createdAt: new Date().toISOString(),
    prefs,
    voiceLufs,
    durationSec,
    cues: planned,
    ambience,
    music,
    sfx,
    needs: [...needs.values()],
    stats: {
      cues: planned.length,
      kept: keptCues.length,
      perMinute: Math.round((keptCues.length / durationSec) * 60 * 10) / 10,
      transitionsWithSound: `${trans.filter((c) => c.kept && c.sound).length}/${trans.length}`,
      uniqueSounds: new Set(keptCues.map((c) => c.sound)).size,
      firstSoundSec: times.length ? Math.round(times[0] * 100) / 100 : null,
      longestGapSec: Math.round(gap * 100) / 100,
    },
  };
}

/** Merge a plan into a storyboard's sfx: hand-placed events (no `auto`) are kept, previous auto events replaced. */
export function mergeSfx(existing: SfxEvent[], plan: AudioPlan, mode: "keep-manual" | "replace-all" = "keep-manual"): SfxEvent[] {
  const manual = mode === "replace-all" ? [] : existing.filter((e) => !e.auto);
  return [...manual, ...plan.sfx];
}
