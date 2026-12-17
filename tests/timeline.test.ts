import { describe, expect, it } from "vitest";
import { ProjectSchema, type ProjectInput } from "../src/schemas/storyboard";
import { resolveProject, resolveSeconds, speechActivity, TimelineError, toFrame } from "../src/storyboard/timeline";
import { evenWords } from "./helpers";

const words = evenWords(["Your", "headphones", "are", "secretly", "listening.", "A", "chip", "flips", "the", "wave."]);
const wordMap = new Map(words.map((w) => [w.id, w]));

function project(over: Partial<ProjectInput> = {}) {
  return ProjectSchema.parse({
    version: 1,
    id: "t",
    title: "t",
    mode: "narrated",
    narration: { audio: "narration.wav", words: "words.json" },
    scenes: [
      { id: "a", component: "Stage", events: [{ id: "e1", at: "w3" }] },
      { id: "b", component: "Stage", from: "w5-0.1", transition: { type: "crossfade", frames: 8 } },
    ],
    sfx: [{ at: "w7", sound: "pop" }],
    ...over,
  } satisfies ProjectInput);
}

describe("resolveSeconds", () => {
  it("resolves absolute and word refs with offsets", () => {
    expect(resolveSeconds(1.5, { words: wordMap })).toBe(1.5);
    expect(resolveSeconds("2.25s", { words: wordMap })).toBe(2.25);
    expect(resolveSeconds("w3", { words: wordMap })).toBe(words[3].start);
    expect(resolveSeconds("w3.end", { words: wordMap })).toBe(words[3].end);
    expect(resolveSeconds("w3+0.2", { words: wordMap })).toBeCloseTo(words[3].start + 0.2, 6);
    expect(resolveSeconds("w3.end-0.1", { words: wordMap })).toBeCloseTo(words[3].end - 0.1, 6);
    expect(resolveSeconds({ word: 2, edge: "end", offset: 0.05 }, { words: wordMap })).toBeCloseTo(words[2].end + 0.05, 6);
  });
  it("rejects unknown words and scene refs outside scenes", () => {
    expect(() => resolveSeconds("w99", { words: wordMap })).toThrow(/unknown word/);
    expect(() => resolveSeconds({ scene: "start", offset: 0 }, { words: wordMap })).toThrow(/outside a scene/);
  });
});

describe("resolveProject", () => {
  it("produces contiguous, frame-accurate scenes, events and sfx", () => {
    const r = resolveProject(project(), words, { audioDuration: 4 });
    expect(r.scenes[0].startFrame).toBe(0);
    expect(r.scenes[0].endFrame).toBe(r.scenes[1].startFrame);
    expect(r.scenes[1].startFrame).toBe(toFrame(words[5].start - 0.1, 30));
    expect(r.scenes[r.scenes.length - 1].endFrame).toBe(r.durationInFrames);
    expect(r.scenes[0].events.e1).toBe(toFrame(words[3].start, 30));
    expect(r.sfx[0].frame).toBe(toFrame(words[7].start, 30));
    expect(r.durationInFrames).toBe(toFrame(4 + 0.8, 30));
  });

  it("resolves looping sfx with an end and fades", () => {
    const r = resolveProject(project({ sfx: [{ at: "w1", sound: "hum-engine", until: "w8.end", loop: true, fadeIn: 0.5, fadeOut: 0.5 }] }), words, { audioDuration: 4 });
    expect(r.sfx[0].endFrame).toBe(toFrame(words[8].end, 30));
    expect(r.sfx[0].fadeInFrames).toBe(15);
    expect(r.sfx[0].loop).toBe(true);
  });

  it("rejects a loop without an end", () => {
    expect(() => resolveProject(project({ sfx: [{ at: "w1", sound: "hum-engine", loop: true }] }), words, { audioDuration: 4 })).toThrow(TimelineError);
  });

  it("requires measured audio for narrated projects", () => {
    expect(() => resolveProject(project(), words, {})).toThrow(/measured audio duration/);
  });

  it("rejects events that point at unknown words", () => {
    const bad = project({ scenes: [{ id: "a", component: "Stage", events: [{ id: "x", at: "w42" }] }] });
    expect(() => resolveProject(bad, words, { audioDuration: 4 })).toThrow(TimelineError);
  });

  it("rejects caption keywords that do not exist", () => {
    const bad = project({ captions: { enabled: true, preset: "reference", keywords: [77], breaksBefore: [] } });
    expect(() => resolveProject(bad, words, { audioDuration: 4 })).toThrow(/keyword id 77/);
  });
});

describe("speechActivity", () => {
  it("is true inside words and false in long gaps", () => {
    expect(speechActivity(words, toFrame(words[0].start + 0.1, 30), 30, 0)).toBe(true);
    expect(speechActivity(words, toFrame(10, 30), 30, 0)).toBe(false);
  });
});
