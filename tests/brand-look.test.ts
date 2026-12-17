import { describe, expect, it } from "vitest";
import { BrandSchema } from "../src/schemas/brand";
import { ProjectSchema } from "../src/schemas/storyboard";
import { projectCaptionPreset, REFERENCE_PRESET } from "../src/components/captions/presets";
import { effectivePresenter, resolveProject } from "../src/storyboard/timeline";
import { isLightColor, withAlpha } from "../src/components/backgrounds/BrandLook";

const brand = (extra: Record<string, unknown> = {}) => BrandSchema.parse({ version: 1, id: "t", name: "t", ...extra });

describe("brand look", () => {
  it("defaults to the cinematic stage with light lines", () => {
    const b = brand({ look: {} });
    expect(b.look).toEqual({ background: "stage", lines: "light" });
    expect(brand().look).toBeUndefined();
  });
  it("rejects unknown backgrounds and keyword styles", () => {
    expect(BrandSchema.safeParse({ version: 1, id: "t", name: "t", look: { background: "wood" } }).success).toBe(false);
    expect(BrandSchema.safeParse({ version: 1, id: "t", name: "t", look: { keyword: "glow" } }).success).toBe(false);
  });
  it("brand keyword style overrides the preset; default is the box", () => {
    expect(projectCaptionPreset({ preset: "reference" }).keywordStyle).toBe("box");
    expect(projectCaptionPreset({ preset: "reference" }, brand({ look: { keyword: "marker" } })).keywordStyle).toBe("marker");
  });
  it("explicit brand caption colours also win in the light caption tone", () => {
    const p = projectCaptionPreset({ preset: "reference" }, brand({ captions: { colors: { selectionStroke: "#2F5BEA" } } }));
    expect(p.colors.selectionStroke).toBe("#2F5BEA");
    expect(p.lightColors?.selectionStroke).toBe("#2F5BEA");
    expect(p.lightColors?.active).toBe(REFERENCE_PRESET.lightColors?.active);
  });
  it("colour helpers", () => {
    expect(isLightColor("#F7F6F0")).toBe(true);
    expect(isLightColor("#0B0B0F")).toBe(false);
    expect(withAlpha("#FF0000", 0.5)).toBe("rgba(255,0,0,0.5)");
  });
});

describe("brand presenter", () => {
  const pr = { enabled: true, character: "nova", side: "right" as const, keys: [] };
  it("replaces the storyboard character, hides, or adds a presenter", () => {
    expect(effectivePresenter(pr, brand())).toEqual(pr);
    expect(effectivePresenter(pr, brand({ presenter: { character: "host" } }))?.character).toBe("host");
    expect(effectivePresenter(pr, brand({ presenter: { enabled: false } }))?.enabled).toBe(false);
    expect(effectivePresenter(undefined, brand({ presenter: { enabled: true, character: "host" } }))).toMatchObject({ enabled: true, character: "host" });
    expect(effectivePresenter(undefined, brand({ presenter: { character: "host" } }))).toBeUndefined();
  });
  it("resolveProject applies the brand presenter", () => {
    const project = ProjectSchema.parse({
      version: 1,
      id: "t",
      title: "t",
      mode: "silent-fixture",
      durationSec: 2,
      presenter: pr,
      scenes: [{ id: "a", component: "Stage" }],
    });
    expect(resolveProject(project, [], {}).presenter?.character).toBe("nova");
    expect(resolveProject(project, [], { brand: brand({ presenter: { enabled: false } }) }).presenter).toBeNull();
    // a sprite character without its manifest is reported, not silently dropped
    expect(() => resolveProject(project, [], { brand: brand({ presenter: { character: "host" } }) })).toThrow(/sprite manifest/);
  });
});

import { applyStyle, BRAND_STYLE_DEFS, getBrandStyle } from "../src/components/backgrounds/brandStyles";
import { KOKORO_VOICES, kokoroVoiceInfo, PAID_VOICES } from "../src/providers/tts/voices";
import { voiceTags } from "../scripts/workspace/voices";

describe("brand drawing styles", () => {
  it("every style applies to a brand that validates", () => {
    for (const id of Object.keys(BRAND_STYLE_DEFS) as Array<keyof typeof BRAND_STYLE_DEFS>) {
      const raw: Record<string, unknown> = { version: 1, id: "t", name: "t" };
      applyStyle(raw, id);
      const b = BrandSchema.parse(raw);
      expect(b.look?.style).toBe(id);
      expect(b.colors.bg).toBe(BRAND_STYLE_DEFS[id].palette.paper);
      expect(b.captions.colors.selectionStroke).toBe(BRAND_STYLE_DEFS[id].palette.accent);
    }
    expect(BrandSchema.safeParse({ version: 1, id: "t", name: "t", look: { style: "watercolour" } }).success).toBe(false);
    expect(getBrandStyle(undefined).id).toBe("studio");
  });
  it("style changes the caption drawing, explicit keyword still wins", () => {
    const bp = projectCaptionPreset({ preset: "reference" }, brand({ look: { style: "blueprint" } }));
    expect(bp.fontFamily).toBe("JetBrains Mono");
    expect(bp.keywordStyle).toBe("box");
    expect(projectCaptionPreset({ preset: "reference" }, brand({ look: { style: "neon" } })).glow).toBe(true);
    expect(projectCaptionPreset({ preset: "reference" }, brand({ look: { style: "neon", keyword: "marker" } })).keywordStyle).toBe("marker");
    expect(projectCaptionPreset({ preset: "reference" }).fontFamily).toBe(REFERENCE_PRESET.fontFamily);
  });
});

describe("voice catalogue", () => {
  it("lists the 54 Kokoro voice packs with language from the id prefix", () => {
    expect(KOKORO_VOICES).toHaveLength(54);
    expect(kokoroVoiceInfo("bf_emma")).toMatchObject({ lang: "en", accent: "British", langCode: "b" });
    expect(kokoroVoiceInfo("ef_dora")).toMatchObject({ lang: "es", langCode: "e" });
    expect(kokoroVoiceInfo("af_heart")?.langCode).toBe("a");
    expect(PAID_VOICES.every((v) => v.paid && v.provider !== "kokoro")).toBe(true);
  });
  it("derives tags from measurements and the published grade", () => {
    const t = { f0MedianHz: 95, f0SpreadSemitones: 5, wordsPerSec: 3.2, speechSec: 3, durationSec: 3.5 };
    expect(voiceTags({ gender: "male", grade: "C+" }, t)).toEqual(["deep", "lively", "brisk", "grade C+"]);
    expect(voiceTags({ gender: "female", grade: null }, { ...t, f0MedianHz: 190, f0SpreadSemitones: 2, wordsPerSec: 2.2 })).toEqual(["mid pitch", "steady", "unhurried"]);
    expect(voiceTags({ gender: "female", grade: "A" }, undefined)).toEqual(["grade A"]);
  });
});
