"use client";

import { Minus, Trophy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type { ManagerStat } from "@/hooks/use-analytics";
import { getInitialAvatar } from "./manager-avatar";

// ─────────────── Types ───────────────

interface ManagersLeaderboardCardProps {
  stats: ManagerStat[];
  isLoading?: boolean;
  /** Called when user picks a row. Used by the in-page tab flow to switch to detail. */
  onSelectManager?: (id: string) => void;
}

interface EnrichedRow {
  managerId: string;
  managerName: string;
  totalCalls: number;
  analyzedCalls: number;
  averageScore: number | null;
}

// ─────────────── Component ───────────────

/**
 * Full leaderboard card for `/managers` list page. Unlike the Overview's compact
 * top-5 leaderboard, this shows everyone and makes each row a link to the
 * detail page.
 */
export function ManagersLeaderboardCard({
  stats,
  isLoading,
  onSelectManager,
}: ManagersLeaderboardCardProps) {
  const rows: EnrichedRow[] = stats
    .filter((s) => s.averageScore != null && s.analyzedCalls > 0)
    .map((s) => ({
      managerId: s.managerId,
      managerName: s.managerName,
      totalCalls: s.totalCalls,
      analyzedCalls: s.analyzedCalls,
      averageScore: s.averageScore,
    }))
    .sort((a, b) => (b.averageScore ?? 0) - (a.averageScore ?? 0));

  const maxScore = rows[0]?.averageScore ?? 100;

  return (
    <Card className="shadow-none border-border/60">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Trophy className="h-4 w-4 text-amber-500" />
          Рейтинг менеджерів
          {rows.length > 0 && (
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              {rows.length}
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
            <Minus className="h-6 w-6 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">
              Немає проаналізованих дзвінків для обраного зрізу
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-border/60">
            {rows.map((row, idx) => (
              <LeaderRow
                key={row.managerId}
                rank={idx + 1}
                row={row}
                maxScore={maxScore}
                onSelect={onSelectManager}
              />
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}

// ─────────────── Row ───────────────

function LeaderRow({
  rank,
  row,
  maxScore,
  onSelect,
}: {
  rank: number;
  row: EnrichedRow;
  maxScore: number;
  onSelect?: (id: string) => void;
}) {
  const score = row.averageScore ?? 0;
  const widthPct = Math.max(8, maxScore > 0 ? (score / maxScore) * 100 : 0);
  const avatar = getInitialAvatar(row.managerName, row.managerId);

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect?.(row.managerId)}
        className="group flex w-full items-center gap-2 px-2 py-3 text-left transition-colors hover:bg-muted/40 cursor-pointer sm:gap-3"
      >
        <RankBadge rank={rank} />

        <div
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold sm:h-9 sm:w-9",
            avatar.bgClass,
            avatar.textClass,
          )}
        >
          {avatar.letter}
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-start justify-between gap-2">
            <span className="break-words text-sm font-semibold leading-tight">
              {row.managerName}
            </span>
            <div className="flex shrink-0 items-baseline gap-1 whitespace-nowrap">
              <span className={cn("text-sm font-bold tabular-nums", scoreColorClass(score))}>
                {Math.round(score)}%
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                · {row.analyzedCalls} дзв.
              </span>
            </div>
          </div>

          <div className="relative mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                barColorClass(score),
              )}
              style={{ width: `${widthPct}%` }}
            />
          </div>
        </div>
      </button>
    </li>
  );
}

// ─────────────── Rank badge ───────────────

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full sm:h-7 sm:w-7 bg-gradient-to-br from-amber-300 to-amber-500 text-white text-xs font-bold shadow-sm">
        <Trophy className="h-3.5 w-3.5" />
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full sm:h-7 sm:w-7 bg-gradient-to-br from-slate-300 to-slate-400 text-white text-xs font-bold shadow-sm">
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full sm:h-7 sm:w-7 bg-gradient-to-br from-orange-300 to-orange-500 text-white text-xs font-bold shadow-sm">
        3
      </span>
    );
  }
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full sm:h-7 sm:w-7 border border-border bg-muted text-xs font-semibold text-muted-foreground">
      {rank}
    </span>
  );
}

// ─────────────── Color helpers ───────────────

function scoreColorClass(score: number): string {
  if (score >= 85) return "text-emerald-600";
  if (score >= 65) return "text-amber-600";
  return "text-red-600";
}

function barColorClass(score: number): string {
  if (score >= 85) return "bg-emerald-500";
  if (score >= 65) return "bg-amber-500";
  return "bg-red-500";
}
