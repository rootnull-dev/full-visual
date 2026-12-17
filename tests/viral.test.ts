import { describe, expect, it } from "vitest";
import { analyzeWords, hashtagUrl, parseFlat, platformOf, searchUrl, topItems, viralThreshold, withOutlier, wordsFrom } from "../scripts/lib/viral";

const line = (o: Record<string, unknown>) => JSON.stringify(o);

describe("viral research: parsing yt-dlp flat output", () => {
  it("dedupes, drops long videos, sorts by views, builds shorts URLs from ids", () => {
    const text = [
      "WARNING: noise",
      line({ id: "a1", url: "a1", title: "small", view_count: 1200, duration: 40, channel: "X" }),
      line({ id: "b2", webpage_url: "https://www.youtube.com/shorts/b2", title: "big", view_count: 2_500_000, duration: 55 }),
      line({ id: "b2", webpage_url: "https://www.youtube.com/shorts/b2", title: "big dup", view_count: 2_500_000 }),
      line({ id: "c3", url: "c3", title: "long", view_count: 9_000_000, duration: 600 }),
      line({ id: "d4", url: "d4", title: "no views" }),
      "{not json",
    ].join("\n");
    const items = parseFlat(text, "youtube", 90);
    expect(items.map((i) => i.title)).toEqual(["big", "small", "no views"]);
    expect(items[1].url).toBe("https://www.youtube.com/shorts/a1");
    expect(items[2].views).toBeNull();
  });
  it("top merges files, applies the per-language threshold and k", () => {
    const r1 = { ok: true, error: null, items: parseFlat([line({ id: "a", url: "a", view_count: 400_000 }), line({ id: "b", url: "b", view_count: 100_000 })].join("\n"), "youtube") };
    const r2 = { ok: true, error: null, items: parseFlat([line({ id: "a", url: "a", view_count: 400_000 }), line({ id: "c", url: "c", view_count: 900_000 })].join("\n"), "youtube") };
    const t = topItems([r1, r2], 5, viralThreshold("en"));
    expect(t.items.map((i) => i.url.slice(-1))).toEqual(["c", "a"]);
    expect(topItems([r1], 5, 10_000_000).ok).toBe(false);
    expect(viralThreshold("pt")).toBe(100_000);
    expect(viralThreshold("de")).toBe(50_000);
  });
  it("outlier multiple = views ÷ channel median", () => {
    const items = parseFlat([10, 20, 30, 400].map((v, i) => line({ id: `v${i}`, url: `v${i}`, view_count: v * 1000 })).join("\n"), "youtube");
    const o = withOutlier(items);
    expect(o.find((i) => i.views === 400_000)?.outlier).toBe(16); // median 25K
  });
  it("builds search and hashtag URLs and detects platforms", () => {
    expect(searchUrl("password manager hacked", "CAMSAhgB")).toBe("https://www.youtube.com/results?search_query=password+manager+hacked&sp=CAMSAhgB");
    expect(hashtagUrl("#CyberSecurity")).toBe("https://www.youtube.com/hashtag/cybersecurity/shorts");
    expect(platformOf("https://www.tiktok.com/@x/video/1")).toBe("tiktok");
    expect(platformOf("https://youtu.be/x")).toBe("youtube");
  });
});

describe("viral research: transcript analysis", () => {
  it("pace, first-3-seconds hook and blocks split at 0.6 s pauses", () => {
    const w = (t: string, s: number, e: number) => ({ text: t, start: s, end: e });
    const j = { duration: 6, words: [w("Hackers", 0, 0.4), w("broke", 0.45, 0.8), w("in.", 0.85, 1.2), w("Your", 2.0, 2.3), w("vault", 2.35, 2.9), w("stayed", 3.1, 3.5), w("locked.", 3.55, 4.0)] };
    const { words, duration } = wordsFrom(j);
    const a = analyzeWords(words, duration);
    expect(a.words).toBe(7);
    expect(a.wps).toBe(1.75);
    expect(a.hook3s).toBe("Hackers broke in. Your vault");
    expect(a.blocks).toEqual([
      { start: 0, end: 1.2, text: "Hackers broke in." },
      { start: 2, end: 4, text: "Your vault stayed locked." },
    ]);
  });
  it("reads the machine's palavras.json shape too", () => {
    const { words } = wordsFrom({ palavras: [{ w: "Oi", s: 0, e: 0.3 }] });
    expect(words).toEqual([{ w: "Oi", s: 0, e: 0.3 }]);
  });
});
