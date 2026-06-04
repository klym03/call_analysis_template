import { z } from "zod";
import { eq, and } from "drizzle-orm";
import {
  calls,
  criteria,
  stages,
  prompts,
  callCriteriaResults,
  type TranscriptSegment,
  type AnalysisResult,
} from "@repo/db";
import { db } from "../lib/db.js";
import { chatCompletion } from "../lib/openai.js";
import { env } from "../env.js";
import { getScoreZone } from "@repo/shared";
import { normalizeScore, derivePassed, computeWeightedScore } from "./scoring.js";

// ── Response schema ──

const criteriaResultSchema = z.object({
  criteria_id: z.string(),
  score: z.number().nullable(),
  passed: z.boolean().nullable().optional(),
  evidence: z.string().nullable(),
  comment: z.string(),
});


const callSummarySchema = z.object({
  positives: z.string(),
  negatives: z.string(),
  recommendation: z.string(),
});

const scoringResponseSchema = z.object({
  criteria_results: z.array(criteriaResultSchema),
  summary: callSummarySchema.optional(),
});

// ── Main analysis function ──
//
// Every answered call is scored against the criteria for its direction
// (incoming vs outgoing). There is no call-type grouping — direction is the
// only discriminator.

export async function analyzeCall(
  callId: string,
  transcript: TranscriptSegment[]
): Promise<void> {
  // 1. Call direction (drives which criteria apply).
  const [callRow] = await db
    .select({ direction: calls.direction })
    .from(calls)
    .where(eq(calls.id, callId));
  const callDirection = callRow?.direction ?? "incoming";

  // 2. Scoring prompt.
  const [scoringPrompt] = await db
    .select()
    .from(prompts)
    .where(eq(prompts.slug, "scoring"));

  if (!scoringPrompt) {
    throw new Error(
      "Scoring prompt not found in DB (slug='scoring'). Run seed first."
    );
  }

  // 3. All active criteria (with their stage), filtered to this direction.
  const allActiveCriteria = await db
    .select({
      id: criteria.id,
      name: criteria.name,
      description: criteria.description,
      stageId: criteria.stageId,
      stageName: stages.name,
      stageSortOrder: stages.sortOrder,
      stageWeight: stages.weight,
      promptHint: criteria.promptHint,
      sortOrder: criteria.sortOrder,
      appliesToDirection: criteria.appliesToDirection,
    })
    .from(criteria)
    .innerJoin(stages, eq(criteria.stageId, stages.id))
    .where(and(eq(criteria.isActive, true), eq(stages.isActive, true)))
    .orderBy(stages.sortOrder, criteria.sortOrder);

  const activeCriteria = allActiveCriteria.filter(
    (c) => c.appliesToDirection === "all" || c.appliesToDirection === callDirection
  );

  if (activeCriteria.length === 0) {
    await markUnscored(callId);
    return;
  }

  // 4. Build prompt sections.
  const stageNames = [...new Set(activeCriteria.map((c) => c.stageName))];
  const stagesSection = stageNames.join(", ");

  const criteriaSection = activeCriteria
    .map(
      (c) =>
        `- ID: ${c.id}\n  Назва: ${c.name}\n  Опис: ${c.description || ""}\n  Підказка: ${c.promptHint || ""}\n  Етап: ${c.stageName}`
    )
    .join("\n\n");

  const systemPrompt = scoringPrompt.content
    .replace("{{stages}}", `Оцінюй ТІЛЬКИ критерії з цих етапів: ${stagesSection}`)
    .replace("{{criteria}}", criteriaSection)
    .replace("{{script_context}}", "");

  // 5. Transcript with a direction header so direction-dependent promptHints work.
  const directionLabel =
    callDirection === "outgoing"
      ? "ВИХІДНИЙ (дзвонимо клієнту)"
      : "ВХІДНИЙ (клієнт дзвонить нам)";

  const transcriptText = transcript
    .map(
      (s, i) =>
        `[${i}][${s.speaker === "agent" ? "Менеджер" : "Клієнт"}][${formatTime(s.start_time)}] ${s.text}`
    )
    .join("\n");

  const userMessage = `Напрямок дзвінка: ${directionLabel}\n\nТранскрипт дзвінка:\n\n${transcriptText}`;

  // 6. LLM (power model).
  const response = await chatCompletion(systemPrompt, userMessage, {
    temperature: 0.1,
    maxTokens: undefined,
    model: env.LLM_MODEL_POWER,
  });

  const parsed = scoringResponseSchema.safeParse(JSON.parse(response));

  if (!parsed.success) {
    console.error("Scoring parse error:", parsed.error);
    throw new Error("Failed to parse scoring response");
  }

  const result = parsed.data;

  // 7. Equal-weight scoring — normalize to {0,0.5,1,null}; null skipped.
  const criteriaMap = new Map(activeCriteria.map((c) => [c.id, c]));

  const normalizedResults = result.criteria_results
    .filter((cr) => criteriaMap.has(cr.criteria_id))
    .map((cr) => {
      const score = normalizeScore(cr.score);
      return {
        criteria_id: cr.criteria_id,
        score,
        passed: derivePassed(score),
        evidence: cr.evidence,
        comment: cr.comment,
      };
    });

  const returnedIds = new Set(normalizedResults.map((r) => r.criteria_id));
  const missing = activeCriteria.filter((c) => !returnedIds.has(c.id));
  if (missing.length > 0) {
    console.warn(
      `Call ${callId}: LLM returned ${normalizedResults.length}/${activeCriteria.length} criteria, missing: ${missing.map((c) => c.id).join(", ")}`
    );
  }

  // Stage-weighted scoring (static formula; AI scoring is unchanged). The math
  // lives in scoring.ts so it can be unit-tested and shared with the recompute
  // parity check. null scores (N/A) and weight-0 stages are excluded there.
  const finalScore = computeWeightedScore(
    normalizedResults.map((cr) => {
      const crit = criteriaMap.get(cr.criteria_id);
      return {
        score: cr.score,
        stageId: crit?.stageId ?? null,
        stageWeight: crit?.stageWeight ?? 1,
      };
    })
  );
  const scoreZone = getScoreZone(finalScore);

  // 8. Persist in a transaction.
  await db.transaction(async (tx) => {
    await tx
      .delete(callCriteriaResults)
      .where(eq(callCriteriaResults.callId, callId));

    const resultsToInsert = normalizedResults.map((cr) => ({
      callId,
      criteriaId: cr.criteria_id,
      score: cr.score,
      passed: cr.passed,
      evidence: cr.evidence,
      aiComment: cr.comment,
    }));

    if (resultsToInsert.length > 0) {
      await tx.insert(callCriteriaResults).values(resultsToInsert);
    }

    const analysisResult: AnalysisResult = {
      criteria_results: normalizedResults,
      summary: result.summary,
    };

    await tx
      .update(calls)
      .set({
        status: "completed",
        overallScore: finalScore,
        scoreZone,
        violations: null,
        analysisResult,
        analyzedAt: new Date(),
        analysisVersion: 2,
      })
      .where(eq(calls.id, callId));
  });

  console.log(
    `Call ${callId}: analysis complete (score: ${finalScore.toFixed(1)}, zone: ${scoreZone})`
  );
}

// ── Helpers ──

async function markUnscored(callId: string): Promise<void> {
  await db
    .update(calls)
    .set({
      status: "completed",
      overallScore: null,
      scoreZone: null,
      violations: null,
      analysisResult: { criteria_results: [] },
      analysisVersion: 2,
      analyzedAt: new Date(),
    })
    .where(eq(calls.id, callId));
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
