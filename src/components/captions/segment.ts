import type { Word } from "../../schemas/words";

export type Phrase = {
  index: number;
  wordIds: number[];
  /** seconds */
  start: number;
  end: number;
};

export type SegmentOptions = {
  maxWords: number;
  /** total characters allowed in a phrase (both lines) */
  maxChars: number;
  /** a silence at least this long starts a new phrase */
  pauseSec: number;
  /** word ids that must start a new phrase */
  breaksBefore?: Set<number> | number[];
  /** clause punctuation splits the phrase if it already has this many words */
  minWordsBeforeClauseBreak: number;
};

export const DEFAULT_SEGMENT: SegmentOptions = {
  maxWords: 5,
  maxChars: 30,
  pauseSec: 0.28,
  minWordsBeforeClauseBreak: 2,
};

const SENTENCE_END = /[.!?…]["'”)]*$/;
const CLAUSE_END = /[,;:—–]["'”)]*$/;

/**
 * Split aligned words into short caption phrases (the reference uses 1–5 word phrases that
 * break at sentence ends, clause punctuation and natural pauses). Pure and deterministic.
 */
export function segmentPhrases(words: Word[], options: Partial<SegmentOptions> = {}): Phrase[] {
  const o = { ...DEFAULT_SEGMENT, ...options };
  const forced = o.breaksBefore instanceof Set ? o.breaksBefore : new Set(o.breaksBefore ?? []);
  const phrases: Phrase[] = [];
  let cur: Word[] = [];

  const flush = () => {
    if (!cur.length) return;
    phrases.push({
      index: phrases.length,
      wordIds: cur.map((w) => w.id),
      start: cur[0].start,
      end: cur[cur.length - 1].end,
    });
    cur = [];
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (cur.length) {
      const prev = cur[cur.length - 1];
      const chars = cur.reduce((n, x) => n + x.text.length + 1, 0) + w.text.length;
      const gap = w.start - prev.end;
      const prevText = prev.text;
      const shouldBreak =
        forced.has(w.id) ||
        SENTENCE_END.test(prevText) ||
        (CLAUSE_END.test(prevText) && cur.length >= o.minWordsBeforeClauseBreak) ||
        gap >= o.pauseSec ||
        cur.length >= o.maxWords ||
        chars > o.maxChars;
      if (shouldBreak) flush();
    }
    cur.push(w);
  }
  flush();
  return rebalanceOrphans(phrases, words, o);
}

/**
 * Avoid a trailing single short word phrase (e.g. "it.") when it could join the previous phrase
 * without breaking limits and there was no real pause. Keeps sentence boundaries intact.
 */
function rebalanceOrphans(phrases: Phrase[], words: Word[], o: SegmentOptions): Phrase[] {
  const byId = new Map(words.map((w) => [w.id, w]));
  const out: Phrase[] = [];
  for (const p of phrases) {
    const prev = out[out.length - 1];
    if (prev && p.wordIds.length === 1) {
      const w = byId.get(p.wordIds[0])!;
      const prevLast = byId.get(prev.wordIds[prev.wordIds.length - 1])!;
      const joinedChars = prev.wordIds.reduce((n, id) => n + byId.get(id)!.text.length + 1, 0) + w.text.length;
      const sameSentence = !SENTENCE_END.test(prevLast.text);
      const smallGap = w.start - prevLast.end < o.pauseSec;
      if (sameSentence && smallGap && w.text.length <= 6 && prev.wordIds.length < o.maxWords && joinedChars <= o.maxChars) {
        prev.wordIds.push(w.id);
        prev.end = w.end;
        continue;
      }
    }
    out.push({ ...p, wordIds: [...p.wordIds] });
  }
  return out.map((p, i) => ({ ...p, index: i }));
}

const NO_BREAK_AFTER = new Set(["a", "an", "the", "of", "to", "in", "on", "at", "for", "with", "by", "from", "your", "my", "our", "their", "its", "this", "that's"]);

/**
 * Choose a line break for a phrase given word widths (px). Returns the index of the first word
 * on line 2, or -1 for a single line. Balanced, prefers top-heavy, avoids breaking after
 * articles/prepositions.
 */
export function chooseLineBreak(
  texts: string[],
  widths: number[],
  spaceWidth: number,
  maxWidth: number,
  maxCharsPerLine: number,
): number {
  const total = widths.reduce((a, b) => a + b, 0) + spaceWidth * (texts.length - 1);
  const chars = texts.join(" ").length;
  if (texts.length < 2 || (total <= maxWidth && chars <= maxCharsPerLine)) return -1;
  let best = -1;
  let bestCost = Infinity;
  for (let k = 1; k < texts.length; k++) {
    const w1 = widths.slice(0, k).reduce((a, b) => a + b, 0) + spaceWidth * (k - 1);
    const w2 = widths.slice(k).reduce((a, b) => a + b, 0) + spaceWidth * (texts.length - k - 1);
    if (w1 > maxWidth || w2 > maxWidth) continue;
    const prevWord = texts[k - 1].toLowerCase().replace(/[^a-z']/g, "");
    let cost = Math.abs(w1 - w2);
    if (NO_BREAK_AFTER.has(prevWord)) cost += maxWidth * 0.6;
    if (/[,;:]$/.test(texts[k - 1])) cost -= maxWidth * 0.25; // natural break
    if (w2 > w1) cost += (w2 - w1) * 0.35; // prefer top-heavy
    if (cost < bestCost) {
      bestCost = cost;
      best = k;
    }
  }
  return best === -1 ? Math.ceil(texts.length / 2) : best;
}

/**
 * Frame timing of phrase `i` exactly as CaptionTrack displays it. Shared by the renderer and QA
 * so measurements sample what is actually on screen.
 *  - startF: first word appears
 *  - endF: phrase leaves (next phrase starts, or last word end + maxHold)
 *  - settledF: last word has fully entered (and any keyword box finished drawing)
 *  - exitStartF: exit dimming begins
 */
export function phraseFrames(
  phrases: Phrase[],
  i: number,
  fps: number,
  timing: { maxHoldSec: number; exitFrames: number; enterFrames: number },
  words: Word[],
  offsetFrames = 0,
) {
  const p = phrases[i];
  const next = phrases[i + 1];
  const startF = Math.round(p.start * fps) + offsetFrames;
  const holdEnd = Math.round((p.end + timing.maxHoldSec) * fps) + offsetFrames;
  const nextStart = next ? Math.round(next.start * fps) + offsetFrames : Infinity;
  const endF = Math.min(nextStart, holdEnd);
  const last = words.find((w) => w.id === p.wordIds[p.wordIds.length - 1]);
  const lastStartF = Math.round((last?.start ?? p.start) * fps) + offsetFrames;
  const settledF = lastStartF + Math.ceil(timing.enterFrames) + 3;
  const exitStartF = endF - timing.exitFrames;
  return { startF, endF, settledF, exitStartF };
}
