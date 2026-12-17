import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PROCEDURAL_RECIPES, objectQuery, routeAsset, type ExternalProvider, type RouterContext } from "../scripts/lib/assets/router";
import { pickEngine } from "../scripts/lib/assets/engine";
import { AssetSchema, type Asset } from "../src/schemas/asset";

const asset = (id: string, tags: string[], extra: Partial<Asset> = {}): Asset =>
  AssetSchema.parse({
    version: 1,
    id,
    kind: "model",
    title: id.replace(/-/g, " "),
    tags,
    source: { provider: "polyhaven" },
    license: { id: "CC0-1.0" },
    files: [{ path: "m.gltf", role: "main", bytes: 1, sha256: "b".repeat(64) }],
    ...extra,
  });

const phProvider = (results: Array<{ id: string; coverage: number; license?: string }>): ExternalProvider => ({
  id: "polyhaven",
  kinds: ["model", "hdri"],
  mode: "search",
  license: "CC0-1.0",
  note: "test",
  search: async () => results.map((r) => ({ id: r.id, title: r.id, provider: "polyhaven", license: r.license ?? "CC0-1.0", score: 3, coverage: r.coverage })),
});

const ctx = (over: Partial<RouterContext> = {}): RouterContext => ({
  assets: [],
  external: [],
  procedural: [{ id: "Keyboard3D", engine: "three", kinds: ["model"], keywords: ["keyboard"], description: "kb" }],
  generators: [{ id: "fal", kinds: ["model"], paid: true, keyEnv: "FAL_KEY", note: "paid" }],
  env: {},
  ...over,
});

describe("asset router priority", () => {
  it("1. uses a library asset when it covers the need", async () => {
    const r = await routeAsset({ query: "cassette player", kind: "model" }, ctx({ assets: [asset("cassette-player", ["cassette", "tape"])], external: [phProvider([{ id: "x", coverage: 1 }])] }));
    expect(r.decision?.tier).toBe("local");
    expect(r.decision?.status).toBe("ready");
    expect(r.decision?.candidates[0].id).toBe("cassette-player");
  });

  it("2. falls back to an external licensed asset, which needs a download approval", async () => {
    const r = await routeAsset({ query: "boombox", kind: "model" }, ctx({ assets: [asset("cassette-player", ["cassette"])], external: [phProvider([{ id: "boombox", coverage: 1 }])] }));
    expect(r.decision).toMatchObject({ tier: "external", provider: "polyhaven", status: "needs-download" });
    expect(r.decision?.action).toMatch(/ask the user/);
  });

  it("drops external results whose licence is not usable commercially", async () => {
    const r = await routeAsset({ query: "robot", kind: "model" }, ctx({ external: [{ ...phProvider([{ id: "robot", coverage: 1, license: "CC-BY-NC-4.0" }]), license: undefined }] }));
    expect(r.steps.find((s) => s.tier === "external")?.status).toBe("unavailable");
    expect(r.decision?.tier).not.toBe("external");
  });

  it("3. customises a near match before building procedurally", async () => {
    const r = await routeAsset({ query: "retro radio speaker", kind: "model" }, ctx({ assets: [asset("boombox", ["radio"])], external: [phProvider([])] }));
    expect(r.decision?.tier).toBe("customise");
    expect(r.decision?.candidates[0].id).toBe("boombox");
  });

  it("customise skips no-derivatives licences", async () => {
    const nd = asset("boombox", ["radio"], { license: { id: "CC-BY-ND-4.0" } });
    const r = await routeAsset({ query: "retro radio speaker", kind: "model" }, ctx({ assets: [nd] }));
    expect(r.steps.find((s) => s.tier === "customise")?.status).toBe("unavailable");
  });

  it("4. builds procedurally when nothing exists", async () => {
    const r = await routeAsset({ query: "mechanical keyboard", kind: "model" }, ctx({ external: [phProvider([])] }));
    expect(r.decision).toMatchObject({ tier: "procedural", provider: "three", status: "ready" });
  });

  it("5. AI generation is last, paid and never automatic", async () => {
    const none = await routeAsset({ query: "submarine", kind: "model" }, ctx());
    expect(none.decision).toBeNull(); // no key → generation unavailable
    const r = await routeAsset({ query: "submarine", kind: "model" }, ctx({ env: { FAL_KEY: "x" } }));
    expect(r.decision).toMatchObject({ tier: "generate", status: "needs-approval" });
    expect(r.decision?.action).toMatch(/PAID/);
  });

  it("manual providers are listed but never chosen", async () => {
    const r = await routeAsset({ query: "submarine", kind: "model" }, ctx({ external: [{ id: "sketchfab", kinds: ["model"], mode: "manual", requiresAccount: true, note: "per-model licence" }] }));
    expect(r.steps.find((s) => s.provider === "sketchfab")?.status).toBe("manual");
    expect(r.decision).toBeNull();
  });

  it("parts are required for exploded views", async () => {
    const solid = asset("cassette-player", ["cassette"], { parts: [{ name: "only" }] });
    const r = await routeAsset({ query: "cassette", kind: "model", needsParts: true }, ctx({ assets: [solid] }));
    expect(r.steps[0].status).toBe("unavailable");
  });

  it("strips shot words from the object query", () => {
    expect(objectQuery("cinematic exploded view of a walkman")).toBe("walkman");
  });
});

describe("engine picker (Three.js first for physical subjects)", () => {
  it("2D non-physical goes to Remotion", () => expect(pickEngine({ dims: "2d" }).engine).toBe("remotion"));
  it("a physical subject goes to Three.js even when asked for 2D", () => expect(pickEngine({ dims: "2d", subject: "physical" }).engine).toBe("three"));
  it("photoreal procedural exploded view with DOF stays in Three.js (the kit covers it)", () =>
    expect(pickEngine({ dims: "3d", realism: "photoreal", model: "procedural", effects: ["exploded", "dof", "cutaway"], durationSec: 6 }).engine).toBe("three"));
  it("a .blend-only library model goes to Blender", () => expect(pickEngine({ dims: "3d", realism: "photoreal", model: "library", effects: ["exploded"] }).engine).toBe("blender"));
  it("volumetrics / caustics / cloth go to Blender", () => {
    expect(pickEngine({ dims: "3d", effects: ["volumetric"] }).engine).toBe("blender");
    expect(pickEngine({ dims: "3d", model: "library-gltf", effects: ["caustics"] }).engine).toBe("blender");
  });
  it("a GLB library model stays in Three.js", () => expect(pickEngine({ dims: "3d", model: "library-gltf", effects: ["exploded"] }).engine).toBe("three"));
});

describe("procedural recipes", () => {
  it("every recipe points at code that exists in the repo", () => {
    for (const r of PROCEDURAL_RECIPES) {
      const files = r.description.match(/(?:src|tools)\/[\w./-]+\.(?:tsx?|py)/g) ?? [];
      expect(files.length, r.id).toBeGreaterThan(0);
      for (const f of files) expect(fs.existsSync(path.join(__dirname, "..", f)), `${r.id}: ${f}`).toBe(true);
    }
  });
});
