import { describe, expect, it } from "vitest";
import { buildReport, countIn, lookup, pickPronunciations, plainPronunciations, plainRespelling, readCommonLexicon, type Lexicon } from "../scripts/lib/pronounce";

const shared: Lexicon = { version: 1, words: { Qwiklo: { say: "KWIK-low" }, USB: { say: null }, Kokoro: { say: "KOH-koh-roh" } } };

describe("pronunciation lexicon", () => {
  it("project entries win over shared ones, case-insensitively; null means 'fine as is'", () => {
    expect(lookup("qwiklo", {}, shared)).toEqual({ say: "KWIK-low", scope: "shared" });
    expect(lookup("Qwiklo", { QWIKLO: "kwik-LOW" }, shared)).toEqual({ say: "kwik-LOW", scope: "project" });
    expect(lookup("USB", {}, shared)).toEqual({ say: null, scope: "shared" });
    expect(lookup("TSMC", {}, shared)).toBeNull();
  });

  it("counts whole words only, including words with digits", () => {
    expect(countIn("Qwiklo and qwiklo, not Qwiklos or preQwiklo.", "Qwiklo")).toBe(2);
    expect(countIn("the M4 chip, not M40", "M4")).toBe(1);
  });

  it("report: flagged words need an answer unless saved; saved words in the script are listed too", () => {
    const text = "Qwiklo uses USB and an M4 chip. Kokoro speaks.";
    const check = {
      lang: "a",
      words: [
        { word: "Qwiklo", count: 1, reason: "unknown" as const, phonemes: null },
        { word: "M4", count: 1, reason: "guessed" as const, phonemes: "ˈɛm fˈɔɹ" },
        { word: "Kokoro", count: 1, reason: "unknown" as const, phonemes: null },
      ],
      phonemes: {},
    };
    const r = buildReport(text, check, { Kokoro: null }, shared);
    const by = Object.fromEntries(r.items.map((i) => [i.word, i]));
    expect(by.Qwiklo.status).toBe("confirmed");
    expect(by.Qwiklo.say).toBe("KWIK-low");
    expect(by.M4.status).toBe("needs-answer");
    expect(by.Kokoro).toMatchObject({ status: "confirmed", say: null, scope: "project" });
    expect(by.USB).toMatchObject({ reason: "saved", status: "confirmed", say: null });
    expect(r.unconfirmed).toBe(1);
    expect(r.checked).toBe(true);
  });

  it("non-English voices are reported as not checked", () => {
    expect(buildReport("hola", { lang: "e", words: [], phonemes: {} }, {}, shared).checked).toBe(false);
  });
});

describe("pronunciations handed to the voice", () => {
  it("only words in the script; project null drops a shared respelling", () => {
    const want = pickPronunciations("Qwiklo runs Kokoro over USB.", { Kokoro: null }, shared);
    expect(want).toEqual({ Qwiklo: "KWIK-low" });
  });

  it("plain-text providers get a readable respelling and skip IPA-only entries", () => {
    expect(plainRespelling("KWIK-low")).toBe("Kwik-low");
    expect(plainRespelling("ree-MOH-shun")).toBe("ree-Moh-shun");
    expect(plainPronunciations({ Qwiklo: "KWIK-low", Kokoro: "/kˈOkəɹO/" })).toEqual({ Qwiklo: "Kwik-low" });
  });

  it("the starter pack is the lowest layer: the user's shared and project answers override it", () => {
    const common: Lexicon = { version: 1, words: { LED: { say: "el-ee-DEE" }, AWS: { say: "ay-dub-ul-yoo-ESS" }, Qwiklo: { say: "kway-LO" } } };
    expect(lookup("led", {}, shared, common)).toEqual({ say: "el-ee-DEE", scope: "common" });
    expect(lookup("Qwiklo", {}, shared, common)).toEqual({ say: "KWIK-low", scope: "shared" });
    expect(lookup("AWS", { AWS: "/ˈAwz/" }, shared, common)).toEqual({ say: "/ˈAwz/", scope: "project" });
    expect(pickPronunciations("The LED on AWS for Qwiklo.", {}, shared, common)).toEqual({ LED: "el-ee-DEE", AWS: "ay-dub-ul-yoo-ESS", Qwiklo: "KWIK-low" });
    const r = buildReport("AWS lights the LED.", { lang: "a", words: [{ word: "AWS", count: 1, reason: "guessed", phonemes: "ˈɔz" }], phonemes: {} }, {}, shared, common);
    expect(r.unconfirmed).toBe(0);
    expect(r.items.map((i) => [i.word, i.scope])).toEqual([["AWS", "common"], ["LED", "common"]]);
  });

  it("the shipped starter pack is well formed (respelling or /IPA/ or null, notes present)", () => {
    const c = readCommonLexicon();
    expect(Object.keys(c.words).length).toBeGreaterThan(50);
    for (const [w, e] of Object.entries(c.words)) {
      expect(e.say === null || /^\/.+\/$/.test(e.say) || /^[A-Za-z][A-Za-z' -]*$/.test(e.say), w).toBe(true);
      expect(e.note, w).toBeTruthy();
    }
    expect(c.words.LED.say).toBe("el-ee-DEE");
  });
});
