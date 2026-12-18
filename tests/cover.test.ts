import { describe, expect, it } from "vitest";
import { defaultCoverFrame, resolveCoverSpec } from "../scripts/lib/cover";

const scenes = [
  { startFrame: 0, endFrame: 100 },
  { startFrame: 100, endFrame: 300 },
] as never;
const project = { scenes, durationInFrames: 300, title: "How passkeys work" };

describe("cover spec", () => {
  it("defaults to a settled frame late in the first scene and the project title", () => {
    expect(defaultCoverFrame(project)).toBe(70);
    expect(resolveCoverSpec(project, null, {})).toEqual({ frame: 70, title: "How passkeys work" });
  });

  it("saved options win over defaults, flags win over saved, and frames are clamped", () => {
    const saved = { frame: 120, title: "Saved", kicker: "explained" };
    expect(resolveCoverSpec(project, saved, {})).toEqual({ frame: 120, title: "Saved", kicker: "explained" });
    const s = resolveCoverSpec(project, saved, { frame: 9999, title: "Passkeys\\nbeat passwords", highlight: "beat", kicker: "" });
    expect(s).toEqual({ frame: 299, title: "Passkeys\nbeat passwords", highlight: "beat", kicker: undefined });
  });

  it("--no-title gives a frame-only cover and a highlight must be part of the title", () => {
    expect(resolveCoverSpec(project, null, { noTitle: true }).title).toBe("");
    expect(() => resolveCoverSpec(project, null, { highlight: "missing" })).toThrow(/not part of the title/);
  });
});
