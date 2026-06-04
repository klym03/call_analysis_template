"use client";

import { useMemo, useState } from "react";
import { ChevronDown, AlertTriangle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MetricInfo } from "@/components/ui/metric-info";
import type { CriterionStat } from "@/hooks/use-analytics";

interface CriteriaBreakdownProps {
  data: CriterionStat[] | undefined;
  isLoading?: boolean;
  /** Minimum evaluation count for a criterion to be shown. Default 1. */
  minEvaluated?: number;
}

interface StageGroup {
  stageName: string;
  criteria: CriterionStat[];
  avgScore: number;
  totalEvaluated: number;
  weakCount: number;
}

/**
 * Criteria breakdown grouped by their parent stage — matches the structure
 * users already see in Settings (Привітання → criteria, Потреби → criteria, etc).
 *
 * Each stage is collapsible. By default ALL stages open. Clicking header toggles.
 * Weak criteria (<65%) get a warning icon. Sorted by stage avg asc so the
 * weakest stage bubbles to top.
 */
export function CriteriaBreakdown({
  data,
  isLoading,
  minEvaluated = 1,
}: CriteriaBreakdownProps) {
  const stageGroups: StageGroup[] = useMemo(() => {
    const relevant = (data ?? []).filter(
      (c) => c.totalEvaluated >= minEvaluated && c.averageScore != null,
    );
    const byStage = new Map<string, CriterionStat[]>();
    for (const c of relevant) {
      const key = c.stageName ?? "Без етапу";
      const list = byStage.get(key) ?? [];
      list.push(c);
      byStage.set(key, list);
    }
    const groups: StageGroup[] = [];
    for (const [stageName, list] of byStage) {
      const sorted = list.slice().sort((a, b) => (a.averageScore ?? 0) - (b.averageScore ?? 0));
      const totalScore = sorted.reduce(
        (s, c) => s + (c.averageScore ?? 0) * c.totalEvaluated,
        0,
      );
      const totalEval = sorted.reduce((s, c) => s + c.totalEvaluated, 0);
      const avg = totalEval > 0 ? totalScore / totalEval : 0;
      const weak = sorted.filter((c) => (c.averageScore ?? 0) < 0.65).length;
      groups.push({
        stageName,
        criteria: sorted,
        avgScore: avg,
        totalEvaluated: totalEval,
        weakCount: weak,
      });
    }
    // Sort groups by avg asc — weakest stage first
    return groups.sort((a, b) => a.avgScore - b.avgScore);
  }, [data, minEvaluated]);

  // Expanded state per stage — default COLLAPSED (user opts in per stage)
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggleStage = (name: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  return (
    <Card className="h-full shadow-none border-border/60">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          Етапи
          <MetricInfo>
            <p>Критерії зібрані по етапах розмови.</p>
            <p className="text-muted-foreground">
              Слабкі (нижче 65%) позначені ⚠️. Найслабші етапи — зверху.
            </p>
          </MetricInfo>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : stageGroups.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Немає даних
          </div>
        ) : (
          <div className="space-y-2">
            {stageGroups.map((g) => (
              <StageBlock
                key={g.stageName}
                group={g}
                expanded={expanded.has(g.stageName)}
                onToggle={() => toggleStage(g.stageName)}
              />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─────────────── Stage block ───────────────

function StageBlock({
  group,
  expanded,
  onToggle,
}: {
  group: StageGroup;
  expanded: boolean;
  onToggle: () => void;
}) {
  const pct = Math.round(group.avgScore * 100);
  const headerColor =
    pct >= 85 ? "text-emerald-600" : pct >= 65 ? "text-amber-600" : "text-red-600";
  const headerBar =
    pct >= 85 ? "bg-emerald-500" : pct >= 65 ? "bg-amber-500" : "bg-red-500";

  return (
    <div className="rounded-lg border border-border/70 overflow-hidden">
      {/* Stage header — clickable */}
      <button
        type="button"
        onClick={onToggle}
        className="w-full text-left hover:bg-muted/40 transition-colors cursor-pointer"
      >
        <div className="flex items-start gap-3 px-3 py-2.5">
          <ChevronDown
            className={`mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
              expanded ? "" : "-rotate-90"
            }`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="break-words text-sm font-medium leading-tight">
                {group.stageName}
              </span>
              <span className="whitespace-nowrap text-[11px] text-muted-foreground">
                {group.criteria.length} крит. · {group.totalEvaluated} оцін.
              </span>
              {group.weakCount > 0 && (
                <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-600">
                  <AlertTriangle className="h-2.5 w-2.5" />
                  {group.weakCount} слабких
                </span>
              )}
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="relative h-1 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full transition-all ${headerBar}`}
                  style={{ width: `${Math.max(6, pct)}%` }}
                />
              </div>
              <span className={`shrink-0 text-sm font-semibold tabular-nums ${headerColor}`}>
                {pct}%
              </span>
            </div>
          </div>
        </div>
      </button>

      {/* Criteria list */}
      {expanded && (
        <div className="border-t bg-muted/20 divide-y divide-border/50">
          {group.criteria.map((c) => (
            <CriterionRow key={c.criteriaId} item={c} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────── Criterion row ───────────────

function CriterionRow({ item }: { item: CriterionStat }) {
  const pct = Math.round((item.averageScore ?? 0) * 100);
  const barColor =
    pct >= 85 ? "bg-emerald-500" : pct >= 65 ? "bg-amber-500" : "bg-red-500";
  const scoreColor =
    pct >= 85 ? "text-emerald-600" : pct >= 65 ? "text-amber-600" : "text-red-600";
  const isWeak = pct < 65;

  return (
    <div className="px-3 py-2.5">
      <div className="mb-1.5 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-1.5">
          {isWeak && <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-red-500" />}
          <span className="break-words text-sm leading-tight">{item.criteriaName}</span>
        </div>
        <div className="flex shrink-0 items-baseline gap-2 whitespace-nowrap">
          <span className={`text-sm font-semibold tabular-nums ${scoreColor}`}>
            {pct}%
          </span>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {item.totalEvaluated}
          </span>
        </div>
      </div>
      <div className="relative h-1 rounded-full bg-muted overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${Math.max(6, pct)}%` }}
        />
      </div>
    </div>
  );
}
