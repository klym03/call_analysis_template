import { describe, it, expect } from "vitest";
import { getScoreZone } from "../index.js";

describe("getScoreZone", () => {
  it("returns green at and above 85", () => {
    expect(getScoreZone(85)).toBe("green");
    expect(getScoreZone(85.0001)).toBe("green");
    expect(getScoreZone(100)).toBe("green");
  });

  it("returns yellow in [65, 85)", () => {
    expect(getScoreZone(65)).toBe("yellow");
    expect(getScoreZone(84.9)).toBe("yellow");
  });

  it("returns red below 65", () => {
    expect(getScoreZone(64.9)).toBe("red");
    expect(getScoreZone(0)).toBe("red");
  });

  it("returns null for null/undefined", () => {
    expect(getScoreZone(null)).toBeNull();
    expect(getScoreZone(undefined)).toBeNull();
  });
});
