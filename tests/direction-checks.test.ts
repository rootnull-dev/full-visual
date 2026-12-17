import { describe, expect, it } from "vitest";
import { directionWarnings } from "../scripts/lib/direction-checks";
import type { ResolvedProject } from "../src/storyboard/timeline";
import type { Word } from "../src/schemas/words";

const w = (id: number, start: number, end: number): Word => ({ id, text: `w${id}`, word: `w${id}`, punct: "", sentence: 0, paragraph: 0, start, end, confidence: 1 });

describe("direction checks", () => {
  const words = [w(0, 0, 0.4), w(1, 0.5, 0.9), w(2, 1.0, 1.6), w(3, 2.2, 2.6)];
  const base = { fps: 30, words, brandProfile: null, captions: { enabled: true, preset: "reference", keywords: [] as number[], breaksBefore: [] as number[] } };
  it("flags a scene that starts inside a spoken word, not one in a gap", () => {
    const r = { ...base, scenes: [{ id: "a", startFrame: 0 }, { id: "b", startFrame: 36 /* 1.2 s inside w2 */ }, { id: "c", startFrame: 57 /* 1.9 s gap */ }] } as unknown as ResolvedProject;
    const out = directionWarnings(r);
    expect(out).toHaveLength(1);
    expect(out[0]).toContain('scene "b"');
  });
  it("flags more than one boxed keyword on a caption page", () => {
    const r = { ...base, scenes: [{ id: "a", startFrame: 0 }], captions: { ...base.captions, keywords: [0, 1] } } as unknown as ResolvedProject;
    expect(directionWarnings(r).some((m) => m.includes("boxes 2 keywords"))).toBe(true);
  });
});
