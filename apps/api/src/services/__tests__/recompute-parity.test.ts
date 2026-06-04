import { describe, it, expect } from "vitest";
import { getScoreZone } from "@repo/shared";
import { computeWeightedScore, type ScoredCriterion } from "../scoring.js";

// score-recompute.service.ts re-derives scores with a set-based SQL UPDATE.
// These tests pin the contract that the SQL must match the TS formula and that
// its zone CASE matches getScoreZone — the two documented drift hazards.

// A JS twin of the recompute SQL, written independently from the CTE:
//   stage_avg = avg(score) per stage ; final = Σ(stage_avg·weight)/Σweight·100
function sqlTwin(items: ScoredCriterion[]): number {
  const byStage = new Map<string, { scores: number[]; weight: number }>();
  for (const it of items) {
    if (it.score === null || !it.stageId) continue;
    const e = byStage.get(it.stageId) ?? { scores: [], weight: it.stageWeight };
    e.scores.push(it.score);
    byStage.set(it.stageId, e);
  }
  let num = 0;
  let den = 0;
  for (const { scores, weight } of byStage.values()) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    num += avg * weight;
    den += weight;
  }
  return den > 0 ? (num / den) * 100 : 0;
}

// Mirror of the SQL CASE in score-recompute.service.ts.
function sqlZone(final: number): "green" | "yellow" | "red" {
  if (final >= 85) return "green";
  if (final >= 65) return "yellow";
  return "red";
}

const datasets: ScoredCriterion[][] = [
  [{ score: 1, stageId: "a", stageWeight: 1 }],
  [
    { score: 1, stageId: "a", stageWeight: 1 },
    { score: 0, stageId: "b", stageWeight: 3 },
  ],
  [
    { score: 1, stageId: "g", stageWeight: 1 },
    { score: 0.5, stageId: "o", stageWeight: 3 },
    { score: 0.5, stageId: "o", stageWeight: 3 },
    { score: null, stageId: "x", stageWeight: 2 },
  ],
];

describe("recompute parity", () => {
  it("computeWeightedScore matches the SQL twin formula", () => {
    for (const ds of datasets) {
      expect(computeWeightedScore(ds)).toBeCloseTo(sqlTwin(ds), 6);
    }
  });

  it("the recompute zone CASE matches getScoreZone across the range", () => {
    for (let s = 0; s <= 100; s += 0.5) {
      expect(sqlZone(s)).toBe(getScoreZone(s));
    }
    // explicit boundaries
    expect(sqlZone(85)).toBe(getScoreZone(85));
    expect(sqlZone(65)).toBe(getScoreZone(65));
    expect(sqlZone(64.999)).toBe(getScoreZone(64.999));
  });
});
