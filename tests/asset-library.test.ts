import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getAsset, loadAssets, recordAnimation, saveAsset, searchAssets, tokenize } from "../scripts/lib/assets/library";
import { licenseAllows, licenseVerdict, normaliseLicenseId } from "../scripts/lib/assets/licenses";
import { LIBRARY_DIR } from "../scripts/lib/assets/library";
import { AssetSchema } from "../src/schemas/asset";

const sha = "a".repeat(64);
const model = (id: string, extra: Record<string, unknown> = {}) => ({
  version: 1,
  id,
  kind: "model",
  title: id.replace(/-/g, " "),
  tags: [],
  source: { provider: "polyhaven" },
  license: { id: "CC0-1.0" },
  files: [{ path: "source/m.gltf", role: "main", bytes: 1, sha256: sha }],
  ...extra,
});

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "fv-lib-"));
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

describe("asset library", () => {
  it("saves, loads and indexes assets", () => {
    saveAsset(model("cassette-player", { tags: ["walkman", "audio", "retro"] }), root);
    saveAsset(model("drill-01", { tags: ["tool", "drill"] }), root);
    expect(loadAssets(root).map((a) => a.id)).toEqual(["cassette-player", "drill-01"]);
    const index = JSON.parse(fs.readFileSync(path.join(root, "index.json"), "utf8"));
    expect(index.count).toBe(2);
    expect(index.assets[0]).toMatchObject({ id: "cassette-player", license: "CC0-1.0", provider: "polyhaven" });
  });

  it("rejects invalid entries (bad id, bad checksum)", () => {
    expect(() => saveAsset(model("Bad Id"), root)).toThrow();
    expect(() => saveAsset(model("ok", { files: [{ path: "x", role: "main", bytes: 1, sha256: "nope" }] }), root)).toThrow();
  });

  it("ranks by tags, title, parts and synonyms", () => {
    saveAsset(model("cassette-player", { tags: ["cassette", "tape", "audio", "retro"] }), root);
    saveAsset(model("boombox", { tags: ["radio", "loudspeaker", "audio"] }), root);
    saveAsset(model("keyboard-x", { tags: ["keyboard"], parts: [{ name: "keycap" }] }), root);
    const hits = searchAssets("walkman", { root });
    expect(hits[0].item.id).toBe("cassette-player"); // synonym walkman → cassette/tape
    expect(searchAssets("audio", { root }).map((h) => h.item.id).sort()).toEqual(["boombox", "cassette-player"]);
    expect(searchAssets("keycap", { root })[0].item.id).toBe("keyboard-x");
    expect(searchAssets("submarine", { root })).toHaveLength(0);
  });

  it("filters by kind and reports coverage", () => {
    saveAsset(model("studio-hdri", { kind: "hdri", tags: ["studio"] }), root);
    saveAsset(model("studio-lamp", { tags: ["studio", "lamp"] }), root);
    const hits = searchAssets("studio lamp", { root, kind: "model" });
    expect(hits.map((h) => h.item.id)).toEqual(["studio-lamp"]);
    expect(hits[0].coverage).toBe(1);
  });

  it("records approved animations without duplicates", () => {
    saveAsset(model("cassette-player"), root);
    recordAnimation("cassette-player", { preset: "explode", project: "p", scene: "s", status: "draft", params: { spread: 1 } }, root);
    recordAnimation("cassette-player", { preset: "explode", project: "p", scene: "s", status: "approved", params: { spread: 1.1 } }, root);
    const a = getAsset("cassette-player", root)!;
    expect(a.animations).toHaveLength(1);
    expect(a.animations[0]).toMatchObject({ status: "approved", params: { spread: 1.1 } });
    expect(searchAssets("explode", { root })[0].item.id).toBe("cassette-player");
  });

  it("tokenizes plurals and drops stop words", () => {
    expect(tokenize("The 3D models of Speakers")).toEqual(["speaker"]);
  });

  it("the committed library is valid and has the PoC model with thumbnail and licence", () => {
    const all = loadAssets(LIBRARY_DIR);
    for (const a of all) expect(AssetSchema.safeParse(a).success).toBe(true);
    const poc = all.find((a) => a.id === "cassette-player");
    expect(poc?.license.id).toBe("CC0-1.0");
    expect(poc?.source.url).toContain("polyhaven.com");
    expect(poc?.thumbnail).toBe("thumb.jpg");
    expect(fs.existsSync(path.join(LIBRARY_DIR, "model", "cassette-player", "thumb.jpg"))).toBe(true);
    expect(poc?.parts.length).toBeGreaterThanOrEqual(3);
  });
});

describe("licence policy", () => {
  it("normalises common spellings", () => {
    expect(normaliseLicenseId("CC0")).toBe("cc0-1.0");
    expect(normaliseLicenseId("CC-BY")).toBe("cc-by-4.0");
    expect(normaliseLicenseId("CC BY-NC")).toBe("cc-by-nc-4.0");
  });

  it("allows CC0/CC-BY commercially, blocks NC and ND-for-modification, flags unknown", () => {
    expect(licenseAllows("CC0-1.0", { commercial: true, modify: true }).ok).toBe(true);
    expect(licenseVerdict("CC-BY-4.0").attribution).toBe(true);
    expect(licenseAllows("CC-BY-NC-4.0", { commercial: true }).ok).toBe(false);
    expect(licenseAllows("CC-BY-NC-4.0", { commercial: false }).ok).toBe(true);
    expect(licenseAllows("CC-BY-ND-4.0", { commercial: true, modify: true }).ok).toBe(false);
    expect(licenseVerdict("some-store-eula").review).toBe(true);
    expect(licenseAllows("some-store-eula", {}).ok).toBe(false);
  });
});
