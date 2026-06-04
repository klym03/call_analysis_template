"use client";

import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "./use-api";
import { dateFromToApi, dateToToApi } from "@/lib/filter-utils";

// ─────────────── Shared scope ───────────────

export type TrendBucket = "day" | "week" | "month";

export interface ScopeFilters {
  dateFrom?: string;
  dateTo?: string;
  managerIds?: string[];
  compareWithPrevious?: boolean;
}

/**
 * Auto-pick a time bucket from the scope window. Keeps trend charts readable
 * regardless of period: a 2-year span at daily granularity is just noise; a
 * single week at monthly granularity hides everything.
 *
 * Thresholds match common dashboard conventions (Linear, Stripe):
 *   ≤ 60 days  → day
 *   ≤ 365 days → week
 *   > 365 days OR "Увесь час" → month
 */
export function chooseTrendBucket(scope: ScopeFilters): TrendBucket {
  if (!scope.dateFrom || !scope.dateTo) return "month"; // Увесь час → safe default
  const from = new Date(scope.dateFrom).getTime();
  const to = new Date(scope.dateTo).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return "day";
  const days = (to - from) / (1000 * 60 * 60 * 24);
  if (days <= 60) return "day";
  if (days <= 365) return "week";
  return "month";
}

function buildQueryString(scope: ScopeFilters, extra?: { bucket?: TrendBucket }): string {
  const params = new URLSearchParams();
  if (scope.dateFrom) params.set("dateFrom", dateFromToApi(scope.dateFrom));
  if (scope.dateTo) params.set("dateTo", dateToToApi(scope.dateTo));
  if (scope.managerIds && scope.managerIds.length > 0) {
    params.set("managerIds", scope.managerIds.join(","));
  }
  if (scope.compareWithPrevious) params.set("compareWithPrevious", "true");
  if (extra?.bucket) params.set("bucket", extra.bucket);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

// ─────────────── Response types (flat — no role-split) ───────────────

export interface OverviewSlice {
  totalCalls: number;
  analyzedCalls: number;
  totalSeconds: number;
  averageScore: number | null;
}

export interface OverviewDelta {
  totalCalls: number | null;
  analyzedCalls: number | null;
  averageScore: number | null;
}

export interface OverviewPayload {
  current: OverviewSlice;
  previous: OverviewSlice | null;
  delta: OverviewDelta | null;
}

export interface TrendPoint {
  date: string;
  averageScore: number | null;
  count: number;
}

export interface TrendsPayload {
  current: TrendPoint[];
  previous: TrendPoint[];
}

export interface CriterionStat {
  criteriaId: string;
  criteriaName: string;
  stageName: string | null;
  averageScore: number | null;
  passRate: number | null;
  totalEvaluated: number;
}

export interface ManagerStat {
  managerId: string;
  managerName: string;
  totalCalls: number;
  analyzedCalls: number;
  averageScore: number | null;
}

export interface AnalyticsSummaryResult {
  summary: string;
  generatedAt: string;
}

// ─────────────── Hooks ───────────────

export function useAnalyticsOverview(scope: ScopeFilters) {
  const qs = buildQueryString(scope);
  return useQuery({
    queryKey: ["analytics", "overview", scope],
    queryFn: () =>
      apiFetch<{ success: boolean; data: OverviewPayload }>(
        `/api/analytics/overview${qs}`,
      ).then((r) => r.data),
    // No background polling — mutations (analyze, retranscribe) invalidate
    // explicitly; overview data is otherwise static between user actions.
  });
}

export function useCriteriaStats(scope: ScopeFilters) {
  const qs = buildQueryString(scope);
  return useQuery({
    queryKey: ["analytics", "criteria", scope],
    queryFn: () =>
      apiFetch<{ success: boolean; data: CriterionStat[] }>(
        `/api/analytics/criteria${qs}`,
      ).then((r) => r.data),
  });
}

export function useManagerStats(scope: ScopeFilters) {
  const qs = buildQueryString(scope);
  return useQuery({
    queryKey: ["analytics", "managers", scope],
    queryFn: () =>
      apiFetch<{ success: boolean; data: ManagerStat[] }>(
        `/api/analytics/managers${qs}`,
      ).then((r) => r.data),
  });
}

export function useAnalyticsSummary(
  scope: ScopeFilters,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ["analytics", "summary", scope],
    queryFn: () =>
      apiFetch<{ success: boolean; data: AnalyticsSummaryResult }>(
        "/api/analytics/summary",
        { method: "POST", body: JSON.stringify(scope) },
      ).then((r) => r.data),
    enabled: options?.enabled ?? true,
    staleTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
