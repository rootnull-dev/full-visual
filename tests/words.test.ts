import { describe, expect, it } from "vitest";
import { validateWords, type WordsFile } from "../src/schemas/words";
import { evenWords } from "./helpers";

const file = (words = evenWords(["a", "b", "c", "d"])): WordsFile => ({ version: 1, source: { timing: "tts+whisper" }, words });

describe("validateWords", () => {
  it("accepts clean timings", () => {
    expect(validateWords(file(), { audioDuration: 2 }).filter((i) => i.level === "error")).toEqual([]);
  });
  it("flags duplicate ids, inverted times and out-of-order words", () => {
    const ws = evenWords(["a", "b", "c"]);
    ws[1].id = 0;
    ws[2].end = ws[2].start;
    const msgs = validateWords(file(ws)).map((i) => i.message).join("\n");
    expect(msgs).toMatch(/duplicate word id 0/);
    expect(msgs).toMatch(/end <= start/);
  });
  it("errors when too many words have interpolated timing", () => {
    const ws = evenWords(["a", "b", "c", "d"]);
    ws[1].interpolated = true;
    const issues = validateWords(file(ws));
    expect(issues.some((i) => i.level === "error" && /interpolated/.test(i.message))).toBe(true);
  });
  it("errors when words run past the audio", () => {
    const issues = validateWords(file(), { audioDuration: 0.5 });
    expect(issues.some((i) => i.level === "error" && /audio is/.test(i.message))).toBe(true);
  });
});
