import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CharacterSchema } from "../src/schemas/character";
import { ProjectSchema, type ProjectInput } from "../src/schemas/storyboard";
import { resolveProject, TimelineError } from "../src/storyboard/timeline";
import { evenWords } from "./helpers";

const words = evenWords(["Press", "a", "key.", "It", "finds", "it."]);
const sprite = CharacterSchema.parse({
  type: "sprite",
  name: "t",
  width: 1200,
  height: 780,
  poses: { idle: { file: "idle.png" }, wave: { file: "wave.png", gesture: "left" } },
});

function project(character: string, poses: string[]) {
  return ProjectSchema.parse({
    version: 1,
    id: "t",
    title: "t",
    mode: "narrated",
    narration: { audio: "narration.wav", words: "words.json" },
    presenter: { enabled: true, character, keys: poses.map((pose, i) => ({ at: `w${i}`, pose })) },
    scenes: [{ id: "a", component: "Stage" }],
  } as ProjectInput);
}

describe("sprite presenter resolution", () => {
  it("embeds the sprite manifest with its public dir", () => {
    const r = resolveProject(project("t", ["idle", "wave", "hidden"]), words, { audioDuration: 3, character: sprite });
    expect(r.presenter?.sprite?.dir).toBe("characters/t");
    expect(r.presenter?.sprite?.poses.wave?.gesture).toBe("left");
  });
  it("keeps the vector presenter for nova", () => {
    const r = resolveProject(project("nova", ["idle"]), words, { audioDuration: 3 });
    expect(r.presenter?.sprite).toBeNull();
  });
  it("reports a missing manifest and missing poses", () => {
    expect(() => resolveProject(project("t", ["idle"]), words, { audioDuration: 3 })).toThrow(TimelineError);
    try {
      resolveProject(project("t", ["shrug"]), words, { audioDuration: 3, character: sprite });
      expect.unreachable();
    } catch (e) {
      expect((e as TimelineError).issues.join("\n")).toMatch(/no pose "shrug"/);
    }
  });
  // The "host" sheet is the maintainer's own character and is not in the public repo.
  const hostDir = path.join(__dirname, "..", "public", "characters", "host");
  it.skipIf(!fs.existsSync(path.join(hostDir, "character.json")))("the bundled host character manifest is valid and its images exist", () => {
    const dir = hostDir;
    const c = CharacterSchema.parse(JSON.parse(fs.readFileSync(path.join(dir, "character.json"), "utf8")));
    for (const p of Object.values(c.poses)) expect(fs.existsSync(path.join(dir, p!.file))).toBe(true);
    expect(c.poses["hold-card"]?.textBaked).toBe(true);
  });
});
