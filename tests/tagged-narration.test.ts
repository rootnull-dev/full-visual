import { describe, expect, it } from "vitest";
import { extractNarration, extractTaggedNarration, stripDeliveryTags } from "../scripts/lib/script";
import { charsToWords } from "../src/providers/tts";

const md = `# Script
<!-- comment -->
## Hook
Room keys failed. Slots went dark.
> [1] visual note
> voice: [calm] [low] steady, close to the mic.

The hackers say it took one phone call.
> voice: [calm] [intrigued]. Slight lean.

## Body
They were in.
> voice: [whispers] or [quietly]. Short and flat.

No tags on this one.
`;

describe("tagged narration (ElevenLabs v3)", () => {
  it("puts each voice note's tags in front of its spoken block", () => {
    const t = extractTaggedNarration(md);
    expect(t).toContain("[calm] [low] Room keys failed.");
    expect(t).toContain("[calm] [intrigued] The hackers say");
    expect(t).toContain("[whispers] They were in.");
    expect(t).not.toContain("[quietly]");
    expect(t).toContain("\nNo tags on this one.");
  });
  it("reduces to exactly the plain narration used for captions", () => {
    expect(stripDeliveryTags(extractTaggedNarration(md))).toBe(extractNarration(md));
  });
  it("the real project script round-trips", async () => {
    const fs = await import("node:fs");
    const p = "projects/helpdesk-call-hack/script.md";
    if (!fs.existsSync(p)) return;
    const s = fs.readFileSync(p, "utf8");
    expect(stripDeliveryTags(extractTaggedNarration(s))).toBe(extractNarration(s));
  });
  it("charsToWords skips [audio tags] in ElevenLabs alignment", () => {
    const text = "[calm] Hi you";
    const chars = text.split("");
    const t = chars.map((_, i) => i * 0.1);
    const words = charsToWords({ characters: chars, character_start_times_seconds: t, character_end_times_seconds: t.map((x) => x + 0.1) });
    expect(words.map((w) => w.text)).toEqual(["Hi", "you"]);
  });
});
