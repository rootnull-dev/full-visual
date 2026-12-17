import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { refForTime } from "../workspace/src/model";
import { formatRef, parseRef } from "../workspace/src/studio/fields";
import { projectCaptionPreset, REFERENCE_PRESET } from "../src/components/captions/presets";
import { PROJECTS_DIR } from "../scripts/lib/util";
import { getApprovals, getSceneApprovals, pipelineState, sceneHash, setApproval, setSceneApproval } from "../scripts/lib/workspace-state";
import type { Word } from "../src/schemas/words";

const w = (id: number, start: number, end: number, text = `w${id}`): Word => ({ id, text, word: text, punct: "", sentence: 0, paragraph: 0, start, end, confidence: 1 });
const words = [w(0, 0.0, 0.3), w(1, 0.4, 0.8), w(2, 1.2, 1.5)];

describe("workspace time refs", () => {
  it("snaps to the nearest word edge within the snap window", () => {
    expect(refForTime(0.42, words)).toBe("w1");
    expect(refForTime(0.78, words)).toBe("w1.end");
  });
  it("pins to the preceding word with an offset outside the window", () => {
    expect(refForTime(1.0, words)).toBe("w1+0.6");
    expect(refForTime(1.0, words, 0)).toBe("w1+0.6");
  });
  it("falls back to seconds without words", () => {
    expect(refForTime(1.234, [])).toBe(1.23);
  });
  it("round-trips the text form of refs", () => {
    for (const r of [12, "1.5s", "w12", "w12.end+0.1", { scene: "start", offset: 0.2 }, { scene: "end", offset: 0 }]) {
      expect(parseRef(formatRef(r))).toEqual(r);
    }
  });
});

describe("projectCaptionPreset", () => {
  it("applies storyboard segment overrides on top of the preset", () => {
    const p = projectCaptionPreset({ preset: "reference", segment: { maxWords: 3 } });
    expect(p.segment).toEqual({ ...REFERENCE_PRESET.segment, maxWords: 3 });
    expect(p.fontSize).toBe(REFERENCE_PRESET.fontSize);
  });
  it("lets the brand force a preset and colours", () => {
    const p = projectCaptionPreset({ preset: "reference" }, { captions: { preset: "minimal", colors: { active: "#FF0000" } } });
    expect(p.id).toBe("minimal");
    expect(p.colors.active).toBe("#FF0000");
  });
});

describe("workspace approvals", () => {
  const id = "zz-test-workspace-state";
  const dir = path.join(PROJECTS_DIR, id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "script.md"), "# Script\n\nFirst take.\n");
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it("goes approved → stale when the covered file changes", () => {
    expect(getApprovals(id).script.state).toBe("none");
    setApproval(id, "script", true);
    expect(getApprovals(id).script.state).toBe("approved");
    fs.writeFileSync(path.join(dir, "script.md"), "# Script\n\nSecond take.\n");
    expect(getApprovals(id).script.state).toBe("stale");
    setApproval(id, "script", false);
    expect(getApprovals(id).script.state).toBe("none");
  });
  it("locks a scene by the hash of its storyboard entry", () => {
    const scene = { id: "a", component: "Stage", events: [] };
    setSceneApproval(id, "a", scene);
    expect(getSceneApprovals(id).a.hash).toBe(sceneHash(scene));
    expect(sceneHash({ ...scene, component: "Solid" })).not.toBe(sceneHash(scene));
    setSceneApproval(id, "a", null);
    expect(getSceneApprovals(id).a).toBeUndefined();
  });
  it("derives pipeline progress from the files", () => {
    const ps = pipelineState(id);
    expect(ps.stages.map((s) => s.stage)).toEqual(["idea", "research", "script", "voice", "storyboard", "build", "review", "final"]);
    expect(ps.stages.find((s) => s.stage === "script")?.done).toBe(true);
    expect(ps.stages.find((s) => s.stage === "voice")?.done).toBe(false);
  });
});
