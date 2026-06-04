import { Hono } from "hono";
import { and, eq, sql } from "drizzle-orm";
import { calls, callCriteriaResults, criteria, stages, users } from "@repo/db";
import { db } from "../lib/db.js";
import { authMiddleware } from "../middleware/auth.js";
import {
  parseScopeFilters,
  buildCallsWhere,
  buildScoreableWhere,
  buildPreviousCallsWhere,
  buildPreviousScoreableWhere,
  analyzedCallsExpr,
  avgScoreExpr,
  passRateExpr,
  dateGroupExpr,
  computePctDelta,
  computePpDelta,
  type ScopeFilters,
} from "../lib/analytics-filters.js";
import { generateAnalyticsSummary } from "../services/analytics-summary.service.js";

// ─────────────── Shared query helpers ───────────────

async function fetchOverviewSlice(filters: ScopeFilters) {
  const countWhere = buildCallsWhere(filters);
  const scoreWhere = buildScoreableWhere(filters);

  const [totals] = await db
    .select({
      totalCalls: sql<number>`count(*)::int`,
      analyzedCalls: analyzedCallsExpr(),
      totalSeconds: sql<number>`coalesce(sum(${calls.durationSeconds}), 0)::int`,
    })
    .from(calls)
    .where(and(...countWhere));

  const [score] = await db
    .select({ averageScore: avgScoreExpr() })
    .from(calls)
    .where(and(...scoreWhere));

  return {
    totalCalls: totals?.totalCalls ?? 0,
    analyzedCalls: totals?.analyzedCalls ?? 0,
    totalSeconds: totals?.totalSeconds ?? 0,
    averageScore: score?.averageScore ?? null,
  };
}

async function fetchTrendsSlice(filters: ScopeFilters) {
  const scoreWhere = buildScoreableWhere(filters);
  const date = dateGroupExpr(filters.bucket);
  return db
    .select({
      date,
      averageScore: avgScoreExpr(),
      count: sql<number>`count(*)::int`,
    })
    .from(calls)
    .where(and(...scoreWhere))
    .groupBy(date)
    .orderBy(date);
}

async function fetchTrendsPreviousSlice(filters: ScopeFilters) {
  const prevWhere = buildPreviousScoreableWhere(filters);
  if (!prevWhere) return [];
  const date = dateGroupExpr(filters.bucket);
  return db
    .select({
      date,
      averageScore: avgScoreExpr(),
      count: sql<number>`count(*)::int`,
    })
    .from(calls)
    .where(and(...prevWhere))
    .groupBy(date)
    .orderBy(date);
}

/**
 * Per-manager leaderboard. Uses LEFT JOIN so calls without a manager still
 * appear under a synthetic "orphan" row — keeps sum(leaderboard.totalCalls) == overview.totalCalls.
 */
const ORPHAN_MANAGER_ID = "__orphan__";
const ORPHAN_MANAGER_LABEL = "Без призначеного менеджера";

async function fetchManagersSlice(filters: ScopeFilters) {
  const countWhere = buildCallsWhere(filters);

  const rows = await db
    .select({
      managerId: calls.managerId,
      managerName: users.fullName,
      totalCalls: sql<number>`count(*)::int`,
      analyzedCalls: analyzedCallsExpr(),
      averageScore: avgScoreExpr(),
    })
    .from(calls)
    .leftJoin(users, eq(calls.managerId, users.id))
    .where(and(...countWhere))
    .groupBy(calls.managerId, users.fullName)
    .orderBy(sql`avg(${calls.overallScore}) desc nulls last`);

  // Normalize orphan row into a stable shape with a pseudo-id so FE can key on it.
  return rows.map((r) => ({
    managerId: r.managerId ?? ORPHAN_MANAGER_ID,
    managerName: r.managerId == null ? ORPHAN_MANAGER_LABEL : (r.managerName ?? ORPHAN_MANAGER_LABEL),
    totalCalls: r.totalCalls,
    analyzedCalls: r.analyzedCalls,
    averageScore: r.averageScore,
  }));
}

async function fetchCriteriaSlice(filters: ScopeFilters) {
  const scoreWhere = buildScoreableWhere(filters);

  return db
    .select({
      criteriaId: criteria.id,
      criteriaName: criteria.name,
      stageName: stages.name,
      averageScore: sql<number | null>`round(avg(${callCriteriaResults.score})::numeric, 2)::real`,
      passRate: passRateExpr(),
      totalEvaluated: sql<number>`count(${callCriteriaResults.score})::int`,
    })
    .from(callCriteriaResults)
    .innerJoin(calls, eq(callCriteriaResults.callId, calls.id))
    .innerJoin(criteria, eq(callCriteriaResults.criteriaId, criteria.id))
    .leftJoin(stages, eq(criteria.stageId, stages.id))
    .where(and(...scoreWhere))
    .groupBy(criteria.id, criteria.name, stages.name, criteria.sortOrder)
    .orderBy(criteria.sortOrder);
}

// ─────────────── Router ───────────────

export const analyticsRouter = new Hono()
  // ── Overview KPIs ──
  .get("/overview", authMiddleware, async (c) => {
    const filters = parseScopeFilters(c.req.query());

    const [current, previous] = await Promise.all([
      fetchOverviewSlice(filters),
      filters.compareWithPrevious
        ? fetchOverviewSliceForPrevious(filters)
        : Promise.resolve(null),
    ]);

    return c.json({
      success: true,
      data: buildOverviewPayload(current, previous),
    });
  })

  // ── Daily score trends ──
  .get("/trends", authMiddleware, async (c) => {
    const filters = parseScopeFilters(c.req.query());

    const [current, previous] = await Promise.all([
      fetchTrendsSlice(filters),
      filters.compareWithPrevious ? fetchTrendsPreviousSlice(filters) : Promise.resolve([]),
    ]);
    return c.json({ success: true, data: { current, previous } });
  })

  // ── Per-criterion stats ──
  .get("/criteria", authMiddleware, async (c) => {
    const filters = parseScopeFilters(c.req.query());
    const stats = await fetchCriteriaSlice(filters);
    return c.json({ success: true, data: stats });
  })

  // ── Per-manager stats ──
  .get("/managers", authMiddleware, async (c) => {
    const filters = parseScopeFilters(c.req.query());
    const stats = await fetchManagersSlice(filters);
    return c.json({ success: true, data: stats });
  })

  // ── Trends by manager (avg score per manager per day) ──
  .get("/trends-managers", authMiddleware, async (c) => {
    const filters = parseScopeFilters(c.req.query());
    const scoreWhere = buildScoreableWhere(filters);
    const date = dateGroupExpr(filters.bucket);

    const rows = await db
      .select({
        date,
        managerId: calls.managerId,
        managerName: users.fullName,
        averageScore: sql<number | null>`round(avg(${calls.overallScore})::numeric, 1)::real`,
        count: sql<number>`count(*)::int`,
      })
      .from(calls)
      .leftJoin(users, eq(calls.managerId, users.id))
      .where(and(...scoreWhere))
      .groupBy(date, calls.managerId, users.fullName)
      .orderBy(date);

    return c.json({ success: true, data: rows });
  })

  // ── AI summary (manual trigger) ──
  .post("/summary", authMiddleware, async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const filters = parseScopeFilters({
      dateFrom: body.dateFrom,
      dateTo: body.dateTo,
      managerIds: Array.isArray(body.managerIds) ? body.managerIds.join(",") : body.managerIds,
      compareWithPrevious: body.compareWithPrevious ? "true" : undefined,
    });

    try {
      const result = await generateAnalyticsSummary(filters);
      return c.json({ success: true, data: result });
    } catch (err) {
      console.error("Analytics summary failed:", err);
      return c.json(
        { success: false, error: "Не вдалося згенерувати резюме" },
        500,
      );
    }
  });

// ─────────────── Helpers ───────────────

async function fetchOverviewSliceForPrevious(filters: ScopeFilters) {
  const prevWhere = buildPreviousCallsWhere(filters);
  const prevScoreWhere = buildPreviousScoreableWhere(filters);
  if (!prevWhere || !prevScoreWhere) return null;

  const [totals] = await db
    .select({
      totalCalls: sql<number>`count(*)::int`,
      analyzedCalls: analyzedCallsExpr(),
      totalSeconds: sql<number>`coalesce(sum(${calls.durationSeconds}), 0)::int`,
    })
    .from(calls)
    .where(and(...prevWhere));

  const [score] = await db
    .select({ averageScore: avgScoreExpr() })
    .from(calls)
    .where(and(...prevScoreWhere));

  return {
    totalCalls: totals?.totalCalls ?? 0,
    analyzedCalls: totals?.analyzedCalls ?? 0,
    totalSeconds: totals?.totalSeconds ?? 0,
    averageScore: score?.averageScore ?? null,
  };
}

interface OverviewSlice {
  totalCalls: number;
  analyzedCalls: number;
  totalSeconds: number;
  averageScore: number | null;
}

function buildOverviewPayload(current: OverviewSlice, previous: OverviewSlice | null) {
  if (!previous) {
    return { current, previous: null, delta: null };
  }
  return {
    current,
    previous,
    delta: {
      totalCalls: computePctDelta(current.totalCalls, previous.totalCalls),
      analyzedCalls: computePctDelta(current.analyzedCalls, previous.analyzedCalls),
      averageScore: computePpDelta(current.averageScore, previous.averageScore),
    },
  };
}
