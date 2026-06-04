"use client";

import { useMemo } from "react";
import { Trophy, Minus } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { MetricInfo } from "@/components/ui/metric-info";
import type { ManagerStat } from "@/hooks/use-analytics";

interface LeaderboardSwitcherProps {
  managers: ManagerStat[];
  highlightedManagerIds?: string[];
  onManagerClick?: (managerId: string) => void;
}

interface LeaderRowData {
  id: string;
  name: string;
  analyzedCalls: number;
  averageScore: number;
  isOrphan: boolean;
}

const ORPHAN_MANAGER_ID = "__orphan__";

export function LeaderboardSwitcher({
  managers,
  highlightedManagerIds = [],
  onManagerClick,
}: LeaderboardSwitcherProps) {
  const { rows, orphan } = useMemo(() => {
    return splitRanked(
      managers
        .filter((m) => m.analyzedCalls > 0 && m.averageScore != null)
        .map((m) => ({
          id: m.managerId,
          name: m.managerName,
          analyzedCalls: m.analyzedCalls,
          averageScore: m.averageScore ?? 0,
          isOrphan: m.managerId === ORPHAN_MANAGER_ID,
        })),
    );
  }, [managers]);

  const maxScore = Math.max(
    rows[0]?.averageScore ?? 0,
    orphan?.averageScore ?? 0,
    100,
  );

  const handleClick = (row: LeaderRowData) => {
    onManagerClick?.(row.id);
  };
  const clickable = !!onManagerClick;

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-4 shrink-0">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          <h3 className="text-base font-semibold">Рейтинг операторів</h3>
          {rows.length > 0 && (
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              {rows.length}
            </span>
          )}
          <MetricInfo>
            <p>Сортується за середнім відсотком, від вищого до нижчого.</p>
            <p className="text-muted-foreground">
              Кількість дзвінків не враховується — 1 дзвінок на 95% стоятиме вище за 50 дзвінків на 85%.
            </p>
          </MetricInfo>
        </div>
      </CardHeader>
      <CardContent className="flex-1 min-h-0">
        {rows.length === 0 && !orphan ? (
          <EmptyState />
        ) : (
          <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
            {orphan && (
              <OrphanRow
                row={orphan}
                maxScore={maxScore}
                clickable={clickable}
                highlighted={highlightedManagerIds.includes(orphan.id)}
                onClick={() => handleClick(orphan)}
              />
            )}
            <ol className="space-y-3">
              {rows.map((row, i) => (
                <LeaderRow
                  key={row.id}
                  rank={i + 1}
                  row={row}
                  maxScore={maxScore}
                  clickable={clickable}
                  highlighted={highlightedManagerIds.includes(row.id)}
                  onClick={() => handleClick(row)}
                />
              ))}
            </ol>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─────────────── Rows ───────────────

function LeaderRow({
  rank,
  row,
  maxScore,
  clickable,
  highlighted,
  onClick,
}: {
  rank: number;
  row: LeaderRowData;
  maxScore: number;
  clickable: boolean;
  highlighted: boolean;
  onClick: () => void;
}) {
  const score = row.averageScore;
  const widthPct = Math.max(12, maxScore > 0 ? (score / maxScore) * 100 : 0);

  return (
    <li>
      <button
        type="button"
        onClick={clickable ? onClick : undefined}
        disabled={!clickable}
        className={`group w-full text-left rounded-lg transition-colors ${
          clickable ? "cursor-pointer hover:bg-muted/50" : ""
        } ${highlighted ? "bg-primary/5" : ""}`}
      >
        <div className="flex items-center gap-3 px-2 py-1.5">
          <RankBadge rank={rank} />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-start justify-between gap-2">
              <span className="break-words text-sm font-medium leading-tight">
                {row.name}
              </span>
              <div className="flex shrink-0 items-baseline gap-1 whitespace-nowrap">
                <span className={`text-sm font-semibold ${scoreColorClass(score)}`}>
                  {Math.round(score)}%
                </span>
                <span className="text-[11px] text-muted-foreground">
                  · {row.analyzedCalls}
                </span>
              </div>
            </div>
            <div className="relative h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${barColorClass(score)}`}
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        </div>
      </button>
    </li>
  );
}

function OrphanRow({
  row,
  maxScore,
  clickable,
  highlighted,
  onClick,
}: {
  row: LeaderRowData;
  maxScore: number;
  clickable: boolean;
  highlighted: boolean;
  onClick: () => void;
}) {
  const score = row.averageScore;
  const widthPct = Math.max(12, maxScore > 0 ? (score / maxScore) * 100 : 0);

  return (
    <button
      type="button"
      onClick={clickable ? onClick : undefined}
      disabled={!clickable}
      className={`w-full text-left rounded-lg border border-dashed border-border/60 bg-muted/30 transition-colors ${
        clickable ? "cursor-pointer hover:bg-muted/50" : ""
      } ${highlighted ? "bg-primary/5" : ""}`}
    >
      <div className="flex items-center gap-3 px-3 py-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-1">
            <span className="truncate text-sm italic text-muted-foreground">
              {row.name}
            </span>
            <div className="flex items-baseline gap-1.5 shrink-0">
              <span className={`text-sm font-semibold ${scoreColorClass(score)}`}>
                {Math.round(score)}%
              </span>
              <span className="text-[11px] text-muted-foreground">
                · {row.analyzedCalls}
              </span>
            </div>
          </div>
          <div className="relative h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${barColorClass(score)}`}
              style={{ width: `${widthPct}%` }}
            />
          </div>
        </div>
      </div>
    </button>
  );
}

// ─────────────── Helpers ───────────────

function splitRanked(rows: LeaderRowData[]): {
  rows: LeaderRowData[];
  orphan: LeaderRowData | null;
} {
  const orphan = rows.find((r) => r.isOrphan) ?? null;
  const ranked = rows
    .filter((r) => !r.isOrphan)
    .sort((a, b) => b.averageScore - a.averageScore);
  return { rows: ranked, orphan };
}

function RankBadge({ rank }: { rank: number }) {
  const medal =
    rank === 1
      ? "bg-amber-100 text-amber-700 border-amber-200"
      : rank === 2
        ? "bg-slate-100 text-slate-600 border-slate-200"
        : rank === 3
          ? "bg-orange-100 text-orange-700 border-orange-200"
          : "bg-muted text-muted-foreground border-transparent";
  return (
    <span
      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${medal}`}
    >
      {rank}
    </span>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
      <Minus className="h-6 w-6 text-muted-foreground/40" />
      <p className="text-sm text-muted-foreground">
        Немає проаналiзованих дзвiнкiв для обраного зрiзу
      </p>
    </div>
  );
}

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
