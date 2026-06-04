"use client";

import {
  useAnalyticsOverview,
  useCriteriaStats,
  useManagerStats,
  type ScopeFilters,
} from "@/hooks/use-analytics";
import { HeroChart } from "./hero-chart-lazy";
import { LeaderboardSwitcher } from "./leaderboard-switcher";
import { CriteriaBreakdown } from "./criteria-breakdown";
import { EmptyState } from "./empty-state";

interface DashboardViewProps {
  scope: ScopeFilters;
  highlightedManagerIds?: string[];
  onManagerClick?: (managerId: string) => void;
}

/**
 * General dashboard. Hero block swaps content by selected metric.
 * All analytics responses are flat — scope drives filtering, not a split.
 */
export function RoleSection({
  scope,
  highlightedManagerIds,
  onManagerClick,
}: DashboardViewProps) {
  const { data: overview, isLoading: overviewLoading } = useAnalyticsOverview(scope);
  const { data: managers } = useManagerStats(scope);
  const { data: criteria, isLoading: criteriaLoading } = useCriteriaStats(scope);

  const current = overview?.current;
  const hasNoCalls = !overviewLoading && current != null && current.totalCalls === 0;

  if (hasNoCalls) {
    return (
      <EmptyState
        title="Немає дзвiнкiв для цього зрiзу"
        message="Спробуйте розширити перiод або змiнити фiльтри."
      />
    );
  }

  return (
    <div className="space-y-5">
      <HeroChart
        scope={scope}
        averageScore={current?.averageScore ?? null}
        totalCalls={current?.totalCalls ?? 0}
        totalSeconds={current?.totalSeconds ?? 0}
        isLoadingOverview={overviewLoading}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <LeaderboardSwitcher
          managers={managers ?? []}
          onManagerClick={onManagerClick}
          highlightedManagerIds={highlightedManagerIds}
        />
        <CriteriaBreakdown data={criteria} isLoading={criteriaLoading} />
      </div>
    </div>
  );
}
