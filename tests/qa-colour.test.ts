import { describe, expect, it } from "vitest";
import { relLum } from "../scripts/lib/qa";

describe("QA colour luminance", () => {
  it("reads 6-digit hex as 6 digits (not as a 3-digit prefix)", () => {
    expect(relLum("#F2F2F0")).toBeGreaterThan(0.85); // was read as #F2F → magenta 0.296
    expect(relLum("#FAFDFF")).toBeGreaterThan(0.95);
    expect(relLum("#fff")).toBeCloseTo(1, 5);
    expect(relLum("#000000")).toBe(0);
    expect(relLum("rgba(255,255,255,0.5)")).toBeCloseTo(1, 5);
  });
});
