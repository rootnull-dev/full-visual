import type { Word } from "../src/schemas/words";

/** Build Word objects from [text, start, end] tuples (sentence index increments after . ! ?). */
export function makeWords(spec: Array<[string, number, number]>): Word[] {
  let sentence = 0;
  return spec.map(([text, start, end], id) => {
    const w: Word = { id, text, word: text.replace(/[^\p{L}\p{N}']/gu, ""), punct: text.replace(/[\p{L}\p{N}']/gu, ""), sentence, paragraph: 0, start, end, confidence: 1, source: "tts+whisper" };
    if (/[.!?]$/.test(text)) sentence++;
    return w;
  });
}

/** Evenly spaced words: 0.3 s each with 0.05 s gaps. */
export function evenWords(texts: string[], start = 0.2): Word[] {
  return makeWords(texts.map((t, i) => [t, +(start + i * 0.35).toFixed(3), +(start + i * 0.35 + 0.3).toFixed(3)]));
}
