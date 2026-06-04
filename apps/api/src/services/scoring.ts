// Pure scoring math, extracted from analysis.service so it can be unit-tested
// without a DB or OpenAI. This is the single source of truth for how a call's
// overall score is derived from per-criterion scores.
//
// PARITY CONTRACT: score-recompute.service.ts re-derives the same value as a
// set-based SQL UPDATE for historical calls. Its formula MUST match
// computeWeightedScore(), and its zone CASE thresholds MUST match
// getScoreZone() in @repo/shared. See recompute-parity tests.

// Three-state score taxonomy. Anything between snaps to the nearest canonical
// value so the UI / aggregates only ever see {0, 0.5, 1, null}.
export function normalizeScore(raw: number | null | undefined): number | null {
  if (raw == null || Number.isNaN(raw)) return null;
  if (raw >= 0.75) return 1;
  if (raw >= 0.25) return 0.5;
  return 0;
}

export function derivePassed(score: number | null): boolean | null {
  if (score === null) return null;
  if (score === 1) return true;
  if (score === 0) return false;
  return null; // 0.5 = partial → ambiguous, render in UI from the score itself
}

export interface ScoredCriterion {
  score: number | null;
  stageId: string | null;
  stageWeight: number;
}

// Stage-weighted overall score (0..100):
//   1. group scored criteria by stage,
//   2. average each stage's criteria (0..1),
//   3. weighted average of stage averages by each stage's weight, ×100.
// null scores (N/A) are skipped; a stage with no scored criteria is excluded
// from both numerator and denominator; weight 0 also excludes a stage.
export function computeWeightedScore(items: ScoredCriterion[]): number {
  const byStage = new Map<string, { sum: number; n: number; weight: number }>();
  for (const it of items) {
    if (it.score === null) continue;
    if (!it.stageId) continue;
    const entry =
      byStage.get(it.stageId) ?? { sum: 0, n: 0, weight: it.stageWeight ?? 1 };
    entry.sum += it.score;
    entry.n += 1;
    byStage.set(it.stageId, entry);
  }

  let weightedSum = 0;
  let weightTotal = 0;
  for (const { sum, n, weight } of byStage.values()) {
    if (n === 0) continue;
    weightedSum += (sum / n) * weight;
    weightTotal += weight;
  }

  return weightTotal > 0 ? (weightedSum / weightTotal) * 100 : 0;
}
