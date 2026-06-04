/**
 * Analytics summary service — generates a short Ukrainian prose summary of
 * the selected analytics scope via LLM.
 *
 * Called manually by user (button in Overview UI). No caching — each click = fresh call.
 * Uses the light LLM model (same as classification). Input scope is the same shape as
 * the filter used by /analytics/* endpoints.
 */
import { z } from "zod";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  calls,
  callCriteriaResults,
  criteria,
  stages,
  users,
  prompts,
} from "@repo/db";
import { db } from "../lib/db.js";
import { chatCompletion } from "../lib/openai.js";
import { env } from "../env.js";
import {
  buildCallsWhere,
  buildScoreableWhere,
  buildPreviousCallsWhere,
  buildPreviousScoreableWhere,
  analyzedCallsExpr,
  avgScoreExpr,
  type ScopeFilters,
} from "../lib/analytics-filters.js";

// ── LLM response schema ──

const summaryResponseSchema = z.object({
  summary: z.string().min(1),
});

// ── Prompt loader ──

async function loadSummaryPrompt(): Promise<string> {
  const [row] = await db
    .select({ content: prompts.content })
    .from(prompts)
    .where(eq(prompts.slug, "analytics-summary"));

  if (!row) {
    throw new Error(
      'Analytics summary prompt not found in DB (slug = "analytics-summary"). Run seed.',
    );
  }
  return row.content;
}

// ── Metrics gatherers for summary payload ──

async function gatherSliceMetrics(filters: ScopeFilters) {
  const countWhere = buildCallsWhere(filters);
  const scoreWhere = buildScoreableWhere(filters);

  // Totals (consistent formulas with /overview endpoint)
  const [totals] = await db
    .select({
      totalCalls: sql<number>`count(*)::int`,
      analyzed: analyzedCallsExpr(),
    })
    .from(calls)
    .where(and(...countWhere));

  const [scoreRow] = await db
    .select({ avg: avgScoreExpr() })
    .from(calls)
    .where(and(...scoreWhere));

  // Previous period — only fetched when user explicitly asked for comparison
  let previous: { totalCalls: number; avgScore: number | null } | null = null;
  if (filters.compareWithPrevious) {
    const prevCountWhere = buildPreviousCallsWhere(filters);
    const prevScoreWhere = buildPreviousScoreableWhere(filters);
    if (prevCountWhere && prevScoreWhere) {
      const [prevTotals] = await db
        .select({ totalCalls: sql<number>`count(*)::int` })
        .from(calls)
        .where(and(...prevCountWhere));
      const [prevScore] = await db
        .select({ avg: avgScoreExpr() })
        .from(calls)
        .where(and(...prevScoreWhere));
      previous = {
        totalCalls: prevTotals?.totalCalls ?? 0,
        avgScore: prevScore?.avg ?? null,
      };
    }
  }

  // Top 3 + bottom 3 managers by avg score (left join so orphan rows aren't
  // silently dropped from the dataset — the summary represents the whole scope).
  const managersRaw = await db
    .select({
      name: sql<string>`coalesce(${users.fullName}, 'Без менеджера')`,
      totalCalls: sql<number>`count(*)::int`,
      avgScore: avgScoreExpr(),
    })
    .from(calls)
    .leftJoin(users, eq(calls.managerId, users.id))
    .where(and(...countWhere))
    .groupBy(users.id, users.fullName)
    .having(sql`count(${calls.overallScore}) >= 1`)
    .orderBy(desc(sql`avg(${calls.overallScore})`));

  const topManagers = managersRaw.slice(0, 3);
  const bottomManagers = managersRaw.slice(-3).reverse();

  // Top/bottom criteria by avg score
  const criteriaRaw = await db
    .select({
      name: criteria.name,
      stageName: stages.name,
      avgScore: sql<number | null>`round(avg(${callCriteriaResults.score})::numeric, 2)::real`,
      totalEvaluated: sql<number>`count(${callCriteriaResults.score})::int`,
    })
    .from(callCriteriaResults)
    .innerJoin(calls, eq(callCriteriaResults.callId, calls.id))
    .innerJoin(criteria, eq(callCriteriaResults.criteriaId, criteria.id))
    .leftJoin(stages, eq(criteria.stageId, stages.id))
    .where(and(...scoreWhere))
    .groupBy(criteria.id, criteria.name, stages.name)
    .having(sql`count(${callCriteriaResults.score}) >= 3`)
    .orderBy(desc(sql`avg(${callCriteriaResults.score})`));

  const topCriteria = criteriaRaw.slice(0, 3);
  const weakCriteria = criteriaRaw.slice(-3).reverse();

  return {
    current: {
      totalCalls: totals?.totalCalls ?? 0,
      analyzed: totals?.analyzed ?? 0,
      avgScore: scoreRow?.avg ?? null,
    },
    previous,
    topManagers,
    bottomManagers,
    topCriteria,
    weakCriteria,
  };
}

// ── Public entry point ──

export interface AnalyticsSummaryResult {
  summary: string;
  generatedAt: string;
}

export async function generateAnalyticsSummary(
  filters: ScopeFilters,
): Promise<AnalyticsSummaryResult> {
  const slice = await gatherSliceMetrics(filters);
  if (slice.current.totalCalls === 0) {
    return {
      summary: "За обраний період дзвінків не знайдено. Спробуйте розширити фільтри або інший період.",
      generatedAt: new Date().toISOString(),
    };
  }
  const payload = { scope: describeScope(filters), ...slice };

  const systemPrompt = await loadSummaryPrompt();
  const userMessage = JSON.stringify(payload, null, 2);

  const raw = await chatCompletion(systemPrompt, userMessage, {
    model: env.LLM_MODEL_LIGHT,
    temperature: 0.3,
    maxTokens: 400,
  });

  const parsed = summaryResponseSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) {
    console.error("Analytics summary parse error:", parsed.error);
    return {
      summary: "Не вдалося згенерувати резюме. Спробуйте ще раз.",
      generatedAt: new Date().toISOString(),
    };
  }

  return {
    summary: parsed.data.summary,
    generatedAt: new Date().toISOString(),
  };
}

// ── Scope description ──

function describeScope(filters: ScopeFilters): string {
  const parts: string[] = [];

  if (filters.dateFrom && filters.dateTo) {
    parts.push(
      `період: ${filters.dateFrom.toISOString().slice(0, 10)} → ${filters.dateTo.toISOString().slice(0, 10)}`,
    );
  }

  if (filters.managerIds && filters.managerIds.length > 0) {
    parts.push(`менеджерів: ${filters.managerIds.length}`);
  }

  return parts.length > 0 ? parts.join(" · ") : "усі дзвінки (без фільтрів)";
}
