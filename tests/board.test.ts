import { describe, expect, it } from "vitest";
import { STATIONS, stationOf } from "../scripts/workspace/board";

describe("production board", () => {
  it("has the twelve stations in production order", () => {
    expect(STATIONS.map((s) => s.id)).toEqual(["brief", "viral", "research", "hooks", "script", "voice", "storyboard", "scenes", "stills", "render", "qa", "post"]);
  });

  it("maps status lines to stations by actor, then step words, then stage", () => {
    expect(stationOf({ actor: "render", step: "Rendering final", stage: "final" })).toBe("render");
    expect(stationOf({ actor: "render", step: "Running QA checks", stage: "final" })).toBe("qa");
    expect(stationOf({ actor: "align", step: "Aligning words" })).toBe("voice");
    expect(stationOf({ actor: "stills", step: "Rendering 30 stills", stage: "build" })).toBe("stills");
    expect(stationOf({ actor: "agent", step: "Scoring 6 hooks", stage: "idea" })).toBe("hooks");
    expect(stationOf({ actor: "agent", step: "fv viral search: AI browser", stage: "research" })).toBe("viral");
    expect(stationOf({ actor: "agent", step: "Writing caption + hashtags", stage: "final" })).toBe("post");
    expect(stationOf({ actor: "agent", step: "Building ShieldScene", stage: "build" })).toBe("scenes");
    expect(stationOf({ actor: "agent", step: "Planning sound", stage: "storyboard" })).toBe("storyboard");
    expect(stationOf({ actor: "agent", step: "Reading sources", stage: "research" })).toBe("research");
    expect(stationOf(null)).toBeNull();
  });
});
