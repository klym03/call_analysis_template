/**
 * Scope filter parsing + where-clause builder + shared SQL expressions for
 * analytics endpoints.
 *
 * All endpoints under /api/analytics/* accept the same query params:
 *   dateFrom, dateTo         — full ISO timestamp. The frontend computes the
 *                              calendar-day boundaries in the user's local TZ
 *                              and sends them as UTC instants, so the API
 *                              treats them as opaque points in time.
 *   managerIds               — CSV of operator (user) UUIDs
 *   compareWithPrevious      — 'true' enables previous-period response shape
 *
 * Shared SQL expressions (`analyzedCallsExpr`, `avgScoreExpr`, `passRateExpr`,
 * `dateGroupExpr`) are the single source of truth so that /routes and /services
 * cannot drift in how they aggregate the same metric.
 */
import { gte, lte, inArray, isNotNull, sql, type SQL } from "drizzle-orm";
import { calls, callCriteriaResults } from "@repo/db";

/** Application timezone for date grouping (used in SQL expressions). */
export const APP_TIMEZONE = "Europe/Kiev";

export type TrendBucket = "day" | "week" | "month";

export interface ScopeFilters {
  dateFrom?: Date;
  dateTo?: Date;
  managerIds?: string[];
  compareWithPrevious?: boolean;
  /** Time-bucket granularity for trend endpoints. Default 'day'. */
  bucket?: TrendBucket;
}

/**
 * Parse URL query params into typed ScopeFilters. `dateFrom`/`dateTo` are
 * full ISO timestamps produced by the client (already representing the user's
 * day boundaries in their local TZ).
 */
export function parseScopeFilters(query: Record<string, string | undefined>): ScopeFilters {
  const dateFrom = query.dateFrom ? new Date(query.dateFrom) : undefined;
  const dateTo = query.dateTo ? new Date(query.dateTo) : undefined;

  const managerIds = query.managerIds
    ? query.managerIds.split(",").filter(Boolean)
    : undefined;

  const compareWithPrevious = query.compareWithPrevious === "true";

  let bucket: TrendBucket | undefined;
  if (query.bucket === "day" || query.bucket === "week" || query.bucket === "month") {
    bucket = query.bucket;
  }

  return {
    dateFrom,
    dateTo,
    managerIds,
    compareWithPrevious,
    bucket,
  };
}

// ─────────────── Shared SQL expressions (single source of truth) ───────────────

/**
 * Group-by expression producing YYYY-MM-DD in Kyiv TZ. Use as both SELECT and
 * GROUP BY key. TZ literal is inlined (not parameterized) so Drizzle emits
 * byte-identical SQL in both places — otherwise Postgres treats the two
 * fragments as distinct expressions.
 */
export function dateGroupExpr(bucket: TrendBucket = "day"): SQL<string> {
  // Truncate the timestamp in Kyiv local time so weeks/months align with the
  // user's calendar (not UTC). The result is always emitted as YYYY-MM-DD —
  // the FE relies on lexicographic sort and a single date format across
  // bucket granularities.
  if (bucket === "week") {
    return sql<string>`to_char(date_trunc('week', ${calls.createdAt} AT TIME ZONE 'Europe/Kiev'), 'YYYY-MM-DD')`;
  }
  if (bucket === "month") {
    return sql<string>`to_char(date_trunc('month', ${calls.createdAt} AT TIME ZONE 'Europe/Kiev'), 'YYYY-MM-DD')`;
  }
  return sql<string>`to_char(${calls.createdAt} AT TIME ZONE 'Europe/Kiev', 'YYYY-MM-DD')`;
}

/**
 * Count of "analyzed" calls — completed workflow + has score.
 * Stable across /overview, /managers, /summary.
 */
export function analyzedCallsExpr(): SQL<number> {
  return sql<number>`count(*) filter (where ${calls.status} = 'completed' and ${calls.overallScore} is not null)::int`;
}

/**
 * Average score on the 0-100 scale. Null when no scored calls in the group.
 */
export function avgScoreExpr(): SQL<number | null> {
  return sql<number | null>`round(avg(${calls.overallScore})::numeric, 1)::real`;
}

/**
 * Pass-rate on a criterion — fraction of evaluations that passed, excluding
 * NULL-passed rows (criterion not applicable). Returns 0.0-1.0 or null if no
 * applicable evaluations.
 */
export function passRateExpr(): SQL<number | null> {
  return sql<number | null>`round(avg(case when ${callCriteriaResults.passed} then 1.0 else 0.0 end) filter (where ${callCriteriaResults.passed} is not null)::numeric, 2)::real`;
}

// ─────────────── WHERE builders ───────────────

/**
 * Build WHERE predicates for the `calls` table (single flat scope —
 * date / operator filters).
 */
export function buildCallsWhere(filters: ScopeFilters): SQL[] {
  const predicates: SQL[] = [];

  if (filters.dateFrom) {
    predicates.push(gte(calls.createdAt, filters.dateFrom));
  }
  if (filters.dateTo) {
    predicates.push(lte(calls.createdAt, filters.dateTo));
  }
  if (filters.managerIds && filters.managerIds.length > 0) {
    predicates.push(inArray(calls.managerId, filters.managerIds));
  }

  return predicates;
}

/**
 * Predicates for "scoreable" calls — excludes bad_connection and null scores.
 * Use for per-day score aggregation or other avg-score-specific queries.
 */
export function buildScoreableWhere(filters: ScopeFilters): SQL[] {
  return [...buildCallsWhere(filters), isNotNull(calls.overallScore)];
}

// ─────────────── Previous-period helpers ───────────────

/** Shift a date range back by its own length. Used by compareWithPrevious. */
export function shiftPeriodBack(
  dateFrom: Date | undefined,
  dateTo: Date | undefined,
): { from: Date; to: Date } | null {
  if (!dateFrom || !dateTo) return null;

  const durationMs = dateTo.getTime() - dateFrom.getTime();
  const previousTo = new Date(dateFrom.getTime() - 1);
  const previousFrom = new Date(previousTo.getTime() - durationMs);
  return { from: previousFrom, to: previousTo };
}

export function buildPreviousCallsWhere(filters: ScopeFilters): SQL[] | null {
  const shifted = shiftPeriodBack(filters.dateFrom, filters.dateTo);
  if (!shifted) return null;
  return buildCallsWhere({ ...filters, dateFrom: shifted.from, dateTo: shifted.to });
}

export function buildPreviousScoreableWhere(filters: ScopeFilters): SQL[] | null {
  const shifted = shiftPeriodBack(filters.dateFrom, filters.dateTo);
  if (!shifted) return null;
  return buildScoreableWhere({ ...filters, dateFrom: shifted.from, dateTo: shifted.to });
}

// ─────────────── Delta helpers ───────────────

/** % delta. Null if previous is null or zero. Rounded to whole percent. */
export function computePctDelta(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** pp delta — absolute points on 0-100 scale. Rounded to 1 decimal. */
export function computePpDelta(current: number | null, previous: number | null): number | null {
  if (current == null || previous == null) return null;
  return Math.round((current - previous) * 10) / 10;
}

// Export `and` for consumer convenience (so routes don't need duplicate drizzle imports for simple composition).
export { and } from "drizzle-orm";
