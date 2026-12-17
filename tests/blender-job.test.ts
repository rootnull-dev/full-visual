import { describe, expect, it } from "vitest";
import { blenderFrame, buildJob, clipFrames, expectedFrames } from "../scripts/lib/blender";
import { clipFrameFor, layoutCallouts } from "../src/components/three-dimensional/BlenderShot";
import { validate } from "../scripts/lib/project";
import type { ResolvedProject, ResolvedScene } from "../src/storyboard/timeline";

const scene = (over: Partial<ResolvedScene> = {}): ResolvedScene =>
  ({ id: "s", index: 0, component: "BlenderShot", props: {}, startFrame: 30, endFrame: 120, transition: { type: "cut", frames: 0 }, events: { explode: 60, done: 90 }, camera: [], captions: { hidden: false }, protect: [], look: null, overlays: [], ...over }) as ResolvedScene;

describe("Blender job timing", () => {
  it("maps events, seconds and keywords to 1-based scene-local Blender frames", () => {
    const s = scene();
    expect(blenderFrame("start", s, 30, 0)).toBe(1);
    expect(blenderFrame("explode", s, 30, 0)).toBe(31); // event at abs 60, scene starts at 30
    expect(blenderFrame("explode+0.5", s, 30, 0)).toBe(46);
    expect(blenderFrame(1, s, 30, 0)).toBe(31);
    expect(blenderFrame("end", s, 30, 0)).toBe(90);
    expect(blenderFrame(undefined, s, 30, 7)).toBe(7);
    expect(() => blenderFrame("nope", s, 30, 0)).toThrow(/not an event/);
  });

  it("covers the next scene's transition overlap", () => {
    const a = scene({ index: 0 });
    const b = scene({ id: "b", index: 1, startFrame: 120, endFrame: 200, transition: { type: "crossfade", frames: 12 } });
    const p = { scenes: [a, b] } as unknown as ResolvedProject;
    expect(clipFrames(p, a)).toBe(90 + 12);
    expect(clipFrames(p, b)).toBe(80);
  });

  it("proxy frames: every step, and the player snaps to the nearest earlier rendered frame", () => {
    expect(expectedFrames(7, 2)).toEqual([1, 3, 5, 7]);
    expect(clipFrameFor(0, { frames: 194, step: 2 })).toBe(1);
    expect(clipFrameFor(1, { frames: 194, step: 2 })).toBe(1);
    expect(clipFrameFor(2, { frames: 194, step: 2 })).toBe(3);
    expect(clipFrameFor(193, { frames: 194, step: 2 })).toBe(193); // frame 194 isn't on the step grid
    expect(clipFrameFor(500, { frames: 194, step: 1 })).toBe(194);
  });

  it("the PoC job is deterministic and keyed by quality", () => {
    const rep = validate("cassette-exploded");
    expect(rep.ok).toBe(true);
    const s = rep.resolved!.scenes[0];
    const a = buildJob(rep.resolved!, s, "preview");
    const b = buildJob(rep.resolved!, s, "preview");
    const f = buildJob(rep.resolved!, s, "final");
    expect(a.hash).toBe(b.hash);
    expect(f.hash).not.toBe(a.hash);
    expect(a.job.output).toMatchObject({ scale: 50, step: 2, transparent: true });
    expect(f.job.output).toMatchObject({ scale: 100, step: 1 });
    const explode = a.job.presets.animation.find((x) => x.type === "explode")!;
    expect(explode.start).toBeGreaterThan(1);
    expect(explode.end).toBeGreaterThan(explode.start as number);
    expect(a.rel).toMatch(/^renders\/explode\/preview-eevee-[0-9a-f]{12}$/);
  });
});

describe("callout layout", () => {
  it("keeps labels inside the frame and apart from each other", () => {
    const items = [
      { x: 900, y: 900, w: 200, h: 60 },
      { x: 880, y: 905, w: 200, h: 60 },
      { x: 100, y: 500, w: 300, h: 60 },
    ];
    const boxes = layoutCallouts(items, 1080);
    for (const b of boxes) {
      expect(b.x).toBeGreaterThanOrEqual(48);
      expect(b.x + b.w).toBeLessThanOrEqual(1080 - 48);
    }
    const [a, b] = boxes;
    const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    expect(overlap).toBe(false);
    expect(boxes[2].side).toBe("left");
  });
});
