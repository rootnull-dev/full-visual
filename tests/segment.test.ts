import { describe, expect, it } from "vitest";
import { chooseLineBreak, segmentPhrases } from "../src/components/captions/segment";
import { evenWords, makeWords } from "./helpers";

const texts = (ws: ReturnType<typeof evenWords>, ids: number[]) => ids.map((i) => ws[i].text).join(" ");

describe("segmentPhrases", () => {
  it("breaks at sentence ends", () => {
    const ws = evenWords(["Noise", "is", "loud.", "Silence", "is", "rare."]);
    const ph = segmentPhrases(ws);
    expect(ph.map((p) => texts(ws, p.wordIds))).toEqual(["Noise is loud.", "Silence is rare."]);
  });

  it("respects maxWords", () => {
    const ws = evenWords(["one", "two", "three", "four", "five", "six", "seven"]);
    const ph = segmentPhrases(ws, { maxWords: 3, maxChars: 99 });
    expect(ph.every((p) => p.wordIds.length <= 3)).toBe(true);
    expect(ph.flatMap((p) => p.wordIds)).toEqual(ws.map((w) => w.id));
  });

  it("starts a new phrase after a long pause", () => {
    const ws = makeWords([
      ["before", 0, 0.3],
      ["the", 0.32, 0.4],
      ["pause", 0.42, 0.8],
      ["after", 1.4, 1.7],
      ["it", 1.72, 1.8],
    ]);
    const ph = segmentPhrases(ws, { pauseSec: 0.28 });
    expect(ph[0].wordIds).toEqual([0, 1, 2]);
    expect(ph[1].wordIds[0]).toBe(3);
  });

  it("honours forced breaks", () => {
    const ws = evenWords(["a", "tiny", "microphone", "hears", "it"]);
    const ph = segmentPhrases(ws, { breaksBefore: [3], maxWords: 9, maxChars: 99 });
    expect(ph.map((p) => p.wordIds)).toEqual([[0, 1, 2], [3, 4]]);
  });

  it("covers every word exactly once, in order, with phrase times from its words", () => {
    const ws = evenWords("Your headphones are secretly listening to the world, just so they can erase it.".split(" "));
    const ph = segmentPhrases(ws);
    expect(ph.flatMap((p) => p.wordIds)).toEqual(ws.map((w) => w.id));
    for (const p of ph) {
      expect(p.start).toBe(ws[p.wordIds[0]].start);
      expect(p.end).toBe(ws[p.wordIds[p.wordIds.length - 1]].end);
    }
  });

  it("merges a one-word orphan left by a clause break, but keeps sentence ends and pauses", () => {
    const clause = makeWords([
      ["they", 0, 0.2],
      ["cancel,", 0.22, 0.6],
      ["out", 0.62, 0.9],
    ]);
    expect(segmentPhrases(clause, { minWordsBeforeClauseBreak: 2 })).toHaveLength(1);

    const sentence = makeWords([
      ["they", 0, 0.2],
      ["cancel.", 0.22, 0.6],
      ["Out", 0.62, 0.9],
    ]);
    expect(segmentPhrases(sentence)).toHaveLength(2);

    const paused = makeWords([
      ["they", 0, 0.2],
      ["cancel,", 0.22, 0.6],
      ["out", 1.2, 1.4],
    ]);
    expect(segmentPhrases(paused)).toHaveLength(2);
  });

  it("never merges an orphan past maxWords", () => {
    const ws = makeWords([
      ["so", 0, 0.2],
      ["they", 0.22, 0.4],
      ["can", 0.42, 0.6],
      ["erase", 0.62, 0.9],
      ["it.", 0.92, 1.1],
    ]);
    const ph = segmentPhrases(ws, { maxWords: 4, maxChars: 40 });
    expect(ph.map((p) => p.wordIds.length)).toEqual([4, 1]);
  });
});

describe("chooseLineBreak", () => {
  const w = (ts: string[]) => ts.map((t) => t.length * 30);
  it("returns -1 when the phrase fits on one line", () => {
    const t = ["short", "line"];
    expect(chooseLineBreak(t, w(t), 15, 860, 22)).toBe(-1);
  });
  it("breaks a long phrase into two lines and prefers not to end a line on an article", () => {
    const t = ["even", "when", "the", "phrase", "wraps"];
    // with 600 px both "even when | the phrase wraps" and "even when the | phrase wraps" fit;
    // the second is better balanced but ends line 1 on an article, so the first must win.
    const k = chooseLineBreak(t, w(t), 15, 600, 14);
    expect(k).toBe(2);
    expect(t[k - 1]).not.toBe("the");
  });
});
