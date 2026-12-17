import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LOGO_DIR, pickLogo, readLogoManifest, slugify } from "../scripts/lib/logos";

describe("brand logo library", () => {
  it("slugifies names", () => {
    expect(slugify("Visual Studio Code")).toBe("visual-studio-code");
    expect(slugify("  1Password ")).toBe("1password");
  });

  it("prefers the full-colour mark, then plain logo, then one-colour sets", () => {
    const found = ["simple-icons:github", "logos:github", "logos:github-icon", "devicon:github"];
    expect(pickLogo("github", found)).toBe("logos:github-icon");
    expect(pickLogo("github", found.filter((f) => f !== "logos:github-icon"))).toBe("logos:github");
    expect(pickLogo("gmail", ["simple-icons:gmail", "devicon:gmail"])).toBe("simple-icons:gmail");
    expect(pickLogo("zzz", [])).toBeUndefined();
  });

  it("every manifest entry has a clean SVG file and an approved licence", () => {
    const m = readLogoManifest();
    const entries = Object.values(m.logos);
    expect(entries.length).toBeGreaterThan(20);
    for (const e of entries) {
      const file = path.join(LOGO_DIR, `${e.slug}.svg`);
      expect(fs.existsSync(file), e.slug).toBe(true);
      const svg = fs.readFileSync(file, "utf8");
      expect(svg.startsWith("<svg"), e.slug).toBe(true);
      expect(/<script|\son\w+=/i.test(svg), e.slug).toBe(false);
      expect(["CC0-1.0", "MIT", "owner-trademark"]).toContain(e.license);
      if (e.license === "owner-trademark") expect(e.source.startsWith("https://")).toBe(true);
    }
    for (const must of ["github", "claude", "chatgpt", "gmail", "openai", "codex"]) expect(m.logos[must], must).toBeTruthy();
  });
});
