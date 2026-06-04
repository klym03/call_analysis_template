import { sql } from "drizzle-orm";
import { db } from "../lib/db.js";

// Re-derives `overall_score` + `score_zone` for every completed call from the
// per-criterion results we already stored and the CURRENT stage weights.
//
// This is the same static formula as analysis.service (per-stage average,
// weighted by stage.weight), expressed as one set-based SQL UPDATE so it stays
// fast for the whole table. NO GPT and NO transcription — pure arithmetic over
// existing data. Called automatically whenever a stage weight changes (or a
// stage is (de)activated) so historical scores never drift from the live
// formula.
//
// Zone thresholds MUST mirror getScoreZone() in @repo/shared:
//   >= 85 → green, >= 65 → yellow, else red.
export async function recomputeAllCallScores(): Promise<number> {
  const result = await db.execute(sql`
    WITH stage_scores AS (
      SELECT ccr.call_id, c.stage_id, s.weight, avg(ccr.score) AS stage_avg
      FROM call_criteria_results ccr
      JOIN criteria c ON c.id = ccr.criteria_id AND c.is_active = true
      JOIN stages  s ON s.id = c.stage_id AND s.is_active = true
      WHERE ccr.score IS NOT NULL
      GROUP BY ccr.call_id, c.stage_id, s.weight
    ),
    call_scores AS (
      SELECT call_id,
             sum(stage_avg * weight) / nullif(sum(weight), 0) * 100 AS final
      FROM stage_scores
      GROUP BY call_id
    )
    UPDATE calls SET
      overall_score = cs.final,
      score_zone = (
        CASE
          WHEN cs.final >= 85 THEN 'green'
          WHEN cs.final >= 65 THEN 'yellow'
          ELSE 'red'
        END
      )::score_zone
    FROM call_scores cs
    WHERE calls.id = cs.call_id
      AND calls.status = 'completed'
  `);

  // postgres-js returns a RowList whose `.count` is the affected-row count.
  const r = result as unknown as { count?: number; rowCount?: number };
  return r.count ?? r.rowCount ?? 0;
}
