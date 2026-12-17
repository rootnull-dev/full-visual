import { describe, expect, it } from "vitest";
import { briefFields, postParts, scriptSections } from "../workspace/src/flow/parse";

describe("flow page parsers", () => {
  it("splits a headed script into its sections and drops comments, quotes and visual notes", () => {
    const md = "# Title\n<!-- note -->\n## Hook\nYour password leaked.\n\n## Body\nHere is how [visual: map] it happened.\n> stage note\n\n## Loop\nStill think it's safe?\n";
    expect(scriptSections(md)).toEqual([
      { label: "Hook", text: "Your password leaked." },
      { label: "Body", text: "Here is how it happened." },
      { label: "Loop", text: "Still think it's safe?" },
    ]);
  });

  it("uses first / middle / last paragraph when the script has no section headings", () => {
    const md = "# T\n\nOne.\n\nTwo.\n\nThree.\n\nFour.";
    expect(scriptSections(md).map((s) => s.label)).toEqual(["Hook", "Body", "Ending"]);
    expect(scriptSections(md)[1].text).toBe("Two.\n\nThree.");
  });

  it("reads `- **Key:** value` brief lines", () => {
    expect(briefFields("- **Audience:** tech buyers in AU\n- **Call to action:** follow")).toEqual({ audience: "tech buyers in AU", "call to action": "follow" });
  });

  it("separates the caption body from a hashtag line", () => {
    const p = postParts("# Post\nYour data is on sale.\n\nCheck haveibeenpwned.\n\n#cybersecurity #databreach #australia");
    expect(p.body).toBe("Your data is on sale.\n\nCheck haveibeenpwned.");
    expect(p.tags).toEqual(["#cybersecurity", "#databreach", "#australia"]);
  });
});
