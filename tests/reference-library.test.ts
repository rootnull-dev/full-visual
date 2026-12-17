import { describe, expect, it } from "vitest";
import { mergeTechniques, slugFor, type Analysis } from "../scripts/lib/reference-library";

describe("reference library", () => {
  it("derives stable slugs from downloaded file names", () => {
    expect(slugFor("/x/trendtrack_instagram_DgVWaOBBxmv.mp4")).toBe("ig-dgvwaobbxmv");
    expect(slugFor("/x/My Clip (1).mov")).toBe("my-clip-1");
  });

  it("merges techniques across references and keeps the best status", () => {
    const a: Analysis[] = [
      { slug: "a", title: "A", techniques: [{ id: "Exploded-View-Stack", name: "Exploded stack", category: "exploded-view", evidence: [{ t: 3 }], implementation: { status: "missing", plan: "short" } }] },
      { slug: "b", title: "B", techniques: [{ id: "exploded-view-stack", name: "Exploded stack", category: "exploded-view", evidence: [{ t: 9 }], implementation: { status: "partial", existing: ["SwitchCutaway"], plan: "a longer plan wins" } }] },
    ];
    const [t] = mergeTechniques(a);
    expect(t.id).toBe("exploded-view-stack");
    expect(t.refs.map((r) => [r.slug, r.times])).toEqual([["a", [3]], ["b", [9]]]);
    expect(t.status).toBe("partial");
    expect(t.existing).toEqual(["SwitchCutaway"]);
    expect(t.plan).toBe("a longer plan wins");
  });

  it("folds alias ids into one canonical technique", () => {
    const a: Analysis[] = [
      { slug: "a", techniques: [{ id: "caption-emoji-inline", name: "e1", category: "caption", evidence: [{ t: 1 }] }] },
      { slug: "b", techniques: [{ id: "inline-emoji-caption", name: "e2", category: "caption", evidence: [{ t: 2 }] }] },
    ];
    const out = mergeTechniques(a, {}, { "inline-emoji-caption": { name: "Inline icon", ids: ["caption-emoji-inline"] } });
    expect(out).toHaveLength(1);
    expect(out[0].name).toBe("Inline icon");
    expect(out[0].refs.map((r) => r.slug)).toEqual(["a", "b"]);
  });

  it("lets a tested implementation override analysis status", () => {
    const a: Analysis[] = [{ slug: "a", techniques: [{ id: "x", name: "X", category: "camera", implementation: { status: "missing" } }] }];
    const [t] = mergeTechniques(a, { x: { status: "have", components: ["src/animation/Camera3D.tsx"] } });
    expect(t.status).toBe("have");
    expect(t.existing).toEqual(["src/animation/Camera3D.tsx"]);
  });
});
