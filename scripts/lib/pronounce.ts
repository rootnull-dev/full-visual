/**
 * Pronunciation lexicon + pre-voice check.
 *
 * Shared lexicon (all videos):  references/knowledge/pronunciations.json
 *   { "version": 1, "words": { "Qwiklo": { "say": "KWIK-low", "at": "2026-12-11", "note": "brand name" } } }
 *   `say` is a respelling (UPPER-CASE syllable = stress) or raw IPA in slashes; `say: null` = "the voice's own
 *   reading is right" (confirmed, nothing to change).
 * Project lexicon (this video only):  projects/<id>/pronunciations.json  { "word": "respelling" | "/IPA/" | null }
 * Starter pack (ships with the repo):  references/knowledge/pronunciations-common.json — common tech/brand terms checked
 * against the local voice, same shape as the shared lexicon. Read-only; any answer the user gives overrides it.
 * Priority: project → shared (the user's answers) → starter pack.
 *
 * `fv voice` refuses to synthesize while the script contains a word the voice engine does not know, or a
 * name/brand/code it would guess, that has no confirmed entry (see tools/python/pron_check.py). The user is asked
 * for every such word; answers are saved so the same word is not asked again unless they choose "this video only".
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { kokoroVoiceInfo } from "../../src/providers/tts/voices";
import { extractNarration } from "./script";
import { py, readJson, ROOT, writeJson } from "./util";

export const LEXICON_FILE = path.join(ROOT, "references", "knowledge", "pronunciations.json");
export const COMMON_LEXICON_FILE = path.join(ROOT, "references", "knowledge", "pronunciations-common.json");
export type Scope = "project" | "shared" | "common";
const EMPTY: Lexicon = { version: 1, words: {} };

export type LexEntry = { say: string | null; at?: string; note?: string };
export type Lexicon = { version: 1; words: Record<string, LexEntry> };
export type PronItem = {
  word: string;
  count: number;
  /** unknown = engine has no reading; guessed = name/code read by rule; saved = covered by a lexicon entry */
  reason: "unknown" | "guessed" | "saved";
  /** engine's own reading (misaki phonemes), null when unknown */
  phonemes: string | null;
  status: "confirmed" | "needs-answer";
  say?: string | null;
  scope?: Scope;
};
export type PronReport = { lang: string; checked: boolean; items: PronItem[]; unconfirmed: number };

export function readLexicon(): Lexicon {
  if (!fs.existsSync(LEXICON_FILE)) return { version: 1, words: {} };
  const j = readJson<Partial<Lexicon>>(LEXICON_FILE);
  return { version: 1, words: j.words ?? {} };
}

/** The starter pack (read-only, shipped with the repo). */
export function readCommonLexicon(): Lexicon {
  if (!fs.existsSync(COMMON_LEXICON_FILE)) return EMPTY;
  return { version: 1, words: readJson<Partial<Lexicon>>(COMMON_LEXICON_FILE).words ?? {} };
}

function writeLexicon(l: Lexicon) {
  fs.mkdirSync(path.dirname(LEXICON_FILE), { recursive: true });
  const words = Object.fromEntries(Object.entries(l.words).sort(([a], [b]) => a.localeCompare(b)));
  writeJson(LEXICON_FILE, { version: 1, words });
}

function projectLexFile(dir: string) {
  return path.join(dir, "pronunciations.json");
}

export function readProjectLexicon(dir: string): Record<string, string | null> {
  const f = projectLexFile(dir);
  return fs.existsSync(f) ? readJson<Record<string, string | null>>(f) : {};
}

const today = () => new Date().toISOString().slice(0, 10);

function cleanSay(say: string | null): string | null {
  if (say === null) return null;
  const s = say.trim();
  if (!s) throw new Error("empty pronunciation — give a respelling like KWIK-low, or mark the word as fine");
  if (!s.startsWith("/") && !/^[A-Za-z][A-Za-z' -]*$/.test(s)) throw new Error(`"${s}" — use letters, hyphens and spaces (e.g. KWIK-low) or IPA in slashes`);
  return s;
}

/** Save an answer. scope "shared" = every video (references/knowledge), "project" = this video only. */
export function setPronunciation(word: string, say: string | null, scope: "shared" | "project", dir?: string, note?: string) {
  const w = word.trim();
  if (!w) throw new Error("word required");
  const s = cleanSay(say);
  if (scope === "shared") {
    const l = readLexicon();
    // one entry per spelling, case-insensitive
    for (const k of Object.keys(l.words)) if (k.toLowerCase() === w.toLowerCase() && k !== w) delete l.words[k];
    l.words[w] = { say: s, at: today(), ...(note ? { note } : {}) };
    writeLexicon(l);
  } else {
    if (!dir) throw new Error("project required for a this-video-only pronunciation");
    const m = readProjectLexicon(dir);
    m[w] = s;
    writeJson(projectLexFile(dir), m);
  }
}

export function removePronunciation(word: string, scope: "shared" | "project", dir?: string) {
  if (scope === "shared") {
    const l = readLexicon();
    for (const k of Object.keys(l.words)) if (k.toLowerCase() === word.toLowerCase()) delete l.words[k];
    writeLexicon(l);
  } else if (dir) {
    const m = readProjectLexicon(dir);
    for (const k of Object.keys(m)) if (k.toLowerCase() === word.toLowerCase()) delete m[k];
    writeJson(projectLexFile(dir), m);
  }
}

/** Project entries override shared ones, shared override the starter pack; lookup is case-insensitive. */
export function lookup(word: string, project: Record<string, string | null>, shared: Lexicon, common: Lexicon = EMPTY): { say: string | null; scope: Scope } | null {
  const lw = word.toLowerCase();
  for (const [k, v] of Object.entries(project)) if (k.toLowerCase() === lw) return { say: v, scope: "project" };
  for (const [k, v] of Object.entries(shared.words)) if (k.toLowerCase() === lw) return { say: v.say, scope: "shared" };
  for (const [k, v] of Object.entries(common.words)) if (k.toLowerCase() === lw) return { say: v.say, scope: "common" };
  return null;
}

/** Kokoro pipeline language for a voice id (a = US English, b = UK English, others not checked). */
export function langForVoice(voice?: string): string {
  return kokoroVoiceInfo(voice ?? "af_heart")?.langCode ?? "a";
}

type CheckOut = { lang: string; words: Array<{ word: string; count: number; reason: "unknown" | "guessed"; phonemes: string | null }>; phonemes: Record<string, string | null> };

/** Run the engine check (tools/python/pron_check.py). */
export function engineCheck(text: string, lang: string, say: string[] = []): CheckOut {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fv-pron-"));
  try {
    const inp = path.join(tmp, "in.json");
    const out = path.join(tmp, "out.json");
    fs.writeFileSync(inp, JSON.stringify({ text, lang, say }));
    py("pron_check.py", [inp, out], { quiet: true });
    return readJson<CheckOut>(out);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function wordRe(w: string) {
  return new RegExp(`(?<![A-Za-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z0-9])`, "gi");
}

export function countIn(text: string, word: string) {
  return (text.match(wordRe(word)) ?? []).length;
}

/** Merge engine findings with saved answers (pure; tested). */
export function buildReport(text: string, check: CheckOut, project: Record<string, string | null>, shared: Lexicon, common: Lexicon = EMPTY): PronReport {
  const items: PronItem[] = [];
  const seen = new Set<string>();
  for (const w of check.words) {
    const hit = lookup(w.word, project, shared, common);
    seen.add(w.word.toLowerCase());
    items.push({ ...w, status: hit ? "confirmed" : "needs-answer", ...(hit ? { say: hit.say, scope: hit.scope } : {}) });
  }
  // saved words that the engine did not flag but that occur in the script (so the user sees what will be applied)
  const saved: Array<[string, string | null, Scope]> = [
    ...Object.entries(project).map(([k, v]) => [k, v, "project"] as [string, string | null, Scope]),
    ...Object.entries(shared.words).map(([k, v]) => [k, v.say, "shared"] as [string, string | null, Scope]),
    ...Object.entries(common.words).map(([k, v]) => [k, v.say, "common"] as [string, string | null, Scope]),
  ];
  for (const [k, v, scope] of saved) {
    if (seen.has(k.toLowerCase())) continue;
    const n = countIn(text, k);
    if (!n) continue;
    seen.add(k.toLowerCase());
    items.push({ word: k, count: n, reason: "saved", phonemes: null, status: "confirmed", say: v, scope });
  }
  return { lang: check.lang, checked: check.lang === "a" || check.lang === "b", items, unconfirmed: items.filter((i) => i.status === "needs-answer").length };
}

export function narrationOf(dir: string): string {
  const f = path.join(dir, "script.md");
  return fs.existsSync(f) ? extractNarration(fs.readFileSync(f, "utf8")) : "";
}

export function pronunciationReport(dir: string, voice?: string): PronReport {
  const text = narrationOf(dir);
  const lang = langForVoice(voice);
  return buildReport(text, engineCheck(text, lang), readProjectLexicon(dir), readLexicon(), readCommonLexicon());
}

/** Plain-text providers: "KWIK-low" → "Zee-oh-er" (IPA entries are skipped; they only work in Kokoro). */
export function plainRespelling(say: string): string {
  return say
    .split(/(\s+|-)/)
    .map((p) => (/^[A-Z]{2,}$/.test(p) ? p[0] + p.slice(1).toLowerCase() : p))
    .join("");
}

/**
 * Word → value handed to the TTS provider for the words in this text.
 * Kokoro (English): respellings become phonemes via Kokoro's own G2P → "/phonemes/" (applied inline, keeps the
 * caption token). Other providers: plain respelling. `null` entries (reading confirmed) are omitted.
 */
export function ttsPronunciations(dir: string, provider: string, voice?: string): Record<string, string> {
  const want = pickPronunciations(narrationOf(dir), readProjectLexicon(dir), readLexicon(), readCommonLexicon());
  const lang = langForVoice(voice);
  if (provider === "kokoro" && (lang === "a" || lang === "b")) {
    const resp = Object.values(want).filter((v) => !v.startsWith("/"));
    const ph = resp.length ? engineCheck("", lang, resp).phonemes : {};
    return Object.fromEntries(
      Object.entries(want).flatMap(([k, v]) => {
        if (v.startsWith("/")) return [[k, v]];
        const p = ph[v];
        return p && !p.includes("❓") ? [[k, `/${p}/`]] : [[k, plainRespelling(v)]];
      }),
    );
  }
  return plainPronunciations(want);
}

/** Saved answers that occur in `text` (project overrides shared; `null` = keep the voice's reading → omitted). Pure. */
export function pickPronunciations(text: string, project: Record<string, string | null>, shared: Lexicon, common: Lexicon = EMPTY): Record<string, string> {
  const want: Record<string, string> = {};
  const drop = (k: string) => {
    for (const w of Object.keys(want)) if (w.toLowerCase() === k.toLowerCase()) delete want[w];
  };
  for (const [k, v] of [...Object.entries(common.words).map(([k, e]) => [k, e.say] as const), ...Object.entries(shared.words).map(([k, e]) => [k, e.say] as const), ...Object.entries(project)]) {
    drop(k);
    if (v === null || v === undefined || !countIn(text, k)) continue;
    want[k] = v;
  }
  return want;
}

/** Providers without phoneme input get the plain respelling; IPA-only entries are skipped. Pure. */
export function plainPronunciations(want: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(want).flatMap(([k, v]) => (v.startsWith("/") ? [] : [[k, plainRespelling(v)]])));
}

/** Human-readable block for the CLI / error message. */
export function formatReport(r: PronReport): string {
  if (!r.checked) return `pronunciation check: language "${r.lang}" is not checked automatically — ask the user about names, brands and codes.`;
  if (!r.items.length) return "pronunciation check: no unusual words.";
  return r.items
    .map((i) => {
      const what = i.status === "confirmed" ? (i.say === null ? "fine as is" : `say "${i.say}"`) + ` (${i.scope === "project" ? "this video" : i.scope === "common" ? "starter pack" : "all videos"})` : i.reason === "unknown" ? "NEEDS AN ANSWER — the voice does not know this word" : `NEEDS AN ANSWER — the voice would guess (${i.phonemes ?? "?"})`;
      return `${i.status === "confirmed" ? "✔" : "?"} ${i.word}${i.count > 1 ? ` ×${i.count}` : ""} — ${what}`;
    })
    .join("\n");
}
