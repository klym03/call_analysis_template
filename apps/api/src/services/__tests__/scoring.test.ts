import { describe, it, expect } from "vitest";
import {
  normalizeScore,
  derivePassed,
  computeWeightedScore,
  type ScoredCriterion,
} from "../scoring.js";

describe("normalizeScore", () => {
  it("snaps to {0, 0.5, 1} by threshold", () => {
    expect(normalizeScore(1)).toBe(1);
    expect(normalizeScore(0.75)).toBe(1);
    expect(normalizeScore(0.74)).toBe(0.5);
    expect(normalizeScore(0.5)).toBe(0.5);
    expect(normalizeScore(0.25)).toBe(0.5);
    expect(normalizeScore(0.24)).toBe(0);
    expect(normalizeScore(0)).toBe(0);
  });

  it("returns null for null/undefined/NaN", () => {
    expect(normalizeScore(null)).toBeNull();
    expect(normalizeScore(undefined)).toBeNull();
    expect(normalizeScore(NaN)).toBeNull();
  });
});

describe("derivePassed", () => {
  it("maps 1→true, 0→false, 0.5/null→null", () => {
    expect(derivePassed(1)).toBe(true);
    expect(derivePassed(0)).toBe(false);
    expect(derivePassed(0.5)).toBeNull();
    expect(derivePassed(null)).toBeNull();
  });
});

// Helper: expand "stage with N scores at weight W" into ScoredCriterion[].
function stage(stageId: string, weight: number, scores: Array<number | null>): ScoredCriterion[] {
  return scores.map((score) => ({ score, stageId, stageWeight: weight }));
}

describe("computeWeightedScore", () => {
  it("is 100 when every criterion in a single stage scores 1", () => {
    expect(computeWeightedScore(stage("a", 1, [1, 1, 1]))).toBe(100);
  });

  it("reproduces the shipped prod sample (≈56.9)", () => {
    const items: ScoredCriterion[] = [
      ...stage("greeting", 1, [1, 1, 1]), // avg 1.0
      ...stage("contact", 2, [1, 1, 1, 0.5]), // avg 0.875
      ...stage("offer", 3, [1, 0.5, 0.5, 0]), // avg 0.5
      ...stage("clarification", 1.5, [0.5, 0, 0, 0]), // avg 0.125
      ...stage("upsell", 1.5, [1, 0]), // avg 0.5
      ...stage("summary", 1, [1, 0.5, 0, 0.5]), // avg 0.5
    ];
    // (1*1 + 0.875*2 + 0.5*3 + 0.125*1.5 + 0.5*1.5 + 0.5*1) / 10 * 100 = 56.875
    expect(computeWeightedScore(items)).toBeCloseTo(56.875, 4);
    expect(Math.round(computeWeightedScore(items) * 10) / 10).toBe(56.9);
  });

  it("excludes weight-0 stages from the denominator", () => {
    // offer (w3, avg 1) + a w0 stage that scores 0 → should stay 100.
    const items = [...stage("offer", 3, [1, 1]), ...stage("ignored", 0, [0, 0])];
    expect(computeWeightedScore(items)).toBe(100);
  });

  it("skips null (N/A) scores without penalizing", () => {
    // greeting avg 1 (one real, one N/A); offer avg 0 → weighted (1*1 + 0*1)/2*100 = 50
    const items = [
      ...stage("greeting", 1, [1, null]),
      ...stage("offer", 1, [0]),
    ];
    expect(computeWeightedScore(items)).toBe(50);
  });

  it("returns 0 when there are no scored criteria", () => {
    expect(computeWeightedScore([])).toBe(0);
    expect(computeWeightedScore(stage("a", 2, [null, null]))).toBe(0);
  });

  it("weights stages, not individual criteria (uneven criteria counts)", () => {
    // stage A: w1, 1 criterion @1.0 ; stage B: w1, 3 criteria @0.0
    // criterion-average would be 0.25; stage-weighted average is (1+0)/2 = 0.5 → 50.
    const items = [...stage("a", 1, [1]), ...stage("b", 1, [0, 0, 0])];
    expect(computeWeightedScore(items)).toBe(50);
  });

  it("ignores items with no stageId", () => {
    const items: ScoredCriterion[] = [
      { score: 0, stageId: null, stageWeight: 5 },
      ...stage("a", 1, [1]),
    ];
    expect(computeWeightedScore(items)).toBe(100);
  });
});
