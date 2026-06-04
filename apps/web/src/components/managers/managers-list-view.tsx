"use client";

import { ManagersLeaderboardCard } from "./managers-leaderboard-card";
import {
  useManagerStats,
  type ScopeFilters,
} from "@/hooks/use-analytics";

interface ManagersListViewProps {
  scope: ScopeFilters;
  onSelectManager: (id: string) => void;
}

/**
 * Full leaderboard of all managers matching the scope. Clicks delegate up to
 * the parent which switches to the detail sub-view.
 */
export function ManagersListView({ scope, onSelectManager }: ManagersListViewProps) {
  const { data: stats, isLoading: statsLoading } = useManagerStats(scope);

  return (
    <ManagersLeaderboardCard
      stats={stats ?? []}
      isLoading={statsLoading}
      onSelectManager={onSelectManager}
    />
  );
}
