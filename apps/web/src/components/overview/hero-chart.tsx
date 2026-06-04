"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { MetricInfo } from "@/components/ui/metric-info";
import { formatScore } from "@repo/shared";
import { apiFetch } from "@/hooks/use-api";
import { cn } from "@/lib/utils";
import { dateFromToApi, dateToToApi } from "@/lib/filter-utils";
import { chooseTrendBucket } from "@/hooks/use-analytics";
import type { ScopeFilters, TrendsPayload } from "@/hooks/use-analytics";

// ─────────────── Types ───────────────

export type HeroMetric = "score";

interface HeroChartProps {
  metric?: HeroMetric;
  scope: ScopeFilters;
  averageScore?: number | null;
  totalCalls?: number;
  totalSeconds?: number;
  isLoadingOverview?: boolean;
}

const SERIES_COLORS = [
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#a855f7",
  "#ef4444",
  "#06b6d4",
  "#ec4899",
  "#84cc16",
];

// ─────────────── Query helpers ───────────────

function buildQS(scope: ScopeFilters, bucket?: string): string {
  const p = new URLSearchParams();
  if (scope.dateFrom) p.set("dateFrom", dateFromToApi(scope.dateFrom));
  if (scope.dateTo) p.set("dateTo", dateToToApi(scope.dateTo));
  if (scope.managerIds?.length) p.set("managerIds", scope.managerIds.join(","));
  if (bucket) p.set("bucket", bucket);
  const qs = p.toString();
  return qs ? `?${qs}` : "";
}

function useScoreTrend(scope: ScopeFilters) {
  const bucket = chooseTrendBucket(scope);
  const qs = buildQS(scope, bucket);
  return useQuery({
    queryKey: ["analytics", "trends", scope, bucket],
    queryFn: () =>
      apiFetch<{ success: boolean; data: TrendsPayload }>(
        `/api/analytics/trends${qs}`,
      ).then((r) => r.data?.current ?? []),
  });
}

interface ManagerTrendRow {
  date: string;
  managerId: string | null;
  managerName: string | null;
  averageScore: number | null;
  count: number;
}

function useManagersTrend(scope: ScopeFilters, enabled: boolean) {
  const bucket = chooseTrendBucket(scope);
  const qs = buildQS(scope, bucket);
  return useQuery({
    queryKey: ["analytics", "trends-managers", scope, bucket],
    queryFn: () =>
      apiFetch<{ success: boolean; data: ManagerTrendRow[] }>(
        `/api/analytics/trends-managers${qs}`,
      ).then((r) => r.data),
    enabled,
  });
}

// ─────────────── Component ───────────────

export function HeroChart({
  scope,
  averageScore,
  totalCalls,
  totalSeconds,
  isLoadingOverview,
}: HeroChartProps) {
  return (
    <Card className="shadow-none border-border/60">
      <CardContent className="p-3 pb-4 sm:p-5">
        {/* Header: stats */}
        <div className="mb-5 flex flex-col gap-4 sm:mb-6 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
          <div className="grid w-full grid-cols-2 gap-3 sm:max-w-2xl sm:gap-6 md:grid-cols-3">
            <HeroMetric
              value={formatScore(averageScore ?? null)}
              label="Середнiй вiдсоток"
              color={scoreColor(averageScore ?? null)}
              isLoading={isLoadingOverview}
              info={
                <MetricInfo>
                  <p>Середня оцінка всіх проаналізованих дзвінків за період.</p>
                </MetricInfo>
              }
            />

            <HeroMetric
              value={(totalCalls ?? 0).toLocaleString("uk")}
              secondary={formatMinutes(totalSeconds ?? 0)}
              label="Обсяг"
              isLoading={isLoadingOverview}
              info={
                <MetricInfo>
                  <p>Кількість дзвінків та сумарна тривалість за обраний період.</p>
                  <p className="text-muted-foreground">
                    Дзвінки рахуються всі — і в обробці, і з помилкою. Тривалість округлюється до хвилини.
                  </p>
                </MetricInfo>
              }
            />
          </div>
        </div>

        <div className="transition-opacity duration-300">
          <ScoreChart scope={scope} />
        </div>
      </CardContent>
    </Card>
  );
}

// ─────────────── Score chart ───────────────

function ScoreChart({ scope }: { scope: ScopeFilters }) {
  const multiManager = (scope.managerIds?.length ?? 0) >= 2;

  const { data: aggData, isLoading: aggLoading } = useScoreTrend(scope);
  const { data: mgrData, isLoading: mgrLoading } = useManagersTrend(scope, multiManager);

  if (multiManager) {
    return (
      <MultiSeriesScoreChart
        rows={mgrData}
        entityIds={scope.managerIds ?? []}
        nameByEntityId={(id, rows) =>
          (rows ?? []).find((r) => r.managerId === id)?.managerName ?? "Без iменi"
        }
        isLoading={mgrLoading}
      />
    );
  }

  const points = aggData ?? [];
  if (aggLoading) return <Skeleton className="h-[220px] w-full sm:h-[280px]" />;
  if (points.length === 0) return <EmptyChart />;

  // dot only when sparse — at high density the dots merge into noise (data-density)
  const showDots = points.length <= 14;

  return (
    <ChartFrame>
      <AreaChart data={points} margin={CHART_MARGIN}>
        <defs>
          <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.22} />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
          </linearGradient>
        </defs>

        {zoneBands()}

        <CartesianGrid {...GRID_PROPS} />
        <XAxis dataKey="date" tickFormatter={formatShortDate} {...AXIS_PROPS} minTickGap={28} />
        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} width={32} {...AXIS_PROPS} />
        <RechartsTooltip
          cursor={CURSOR_PROPS}
          content={({ active, label, payload }) => {
            if (!active || !payload?.length) return null;
            const p = payload[0]?.payload as { date: string; averageScore: number | null; count: number } | undefined;
            if (!p) return null;
            return (
              <TooltipBox title={formatShortDate(label ?? p.date)}>
                <TooltipRow
                  color="#3b82f6"
                  label="Середнiй вiдсоток"
                  value={p.averageScore != null ? `${Math.round(p.averageScore)}%` : "—"}
                />
                <TooltipRow muted label="Дзвiнкiв за день" value={String(p.count)} />
              </TooltipBox>
            );
          }}
        />
        <Area
          type="monotone"
          dataKey="averageScore"
          stroke="#3b82f6"
          strokeWidth={2.25}
          fill="url(#scoreFill)"
          dot={showDots ? { r: 2.5, fill: "#3b82f6", strokeWidth: 0 } : false}
          activeDot={{ r: 5, fill: "#3b82f6", stroke: "#fff", strokeWidth: 2 }}
          animationDuration={ANIMATION_MS}
          connectNulls
        />
      </AreaChart>
    </ChartFrame>
  );
}

// ─────────────── Generic multi-series chart (managers / types) ───────────────

function MultiSeriesScoreChart({
  rows,
  entityIds,
  nameByEntityId,
  isLoading,
}: {
  rows: ManagerTrendRow[] | undefined;
  entityIds: string[];
  nameByEntityId: (id: string, rows: ManagerTrendRow[] | undefined) => string;
  isLoading: boolean;
}) {
  const { merged, entities } = useMemo(() => {
    if (!rows) return { merged: [] as Array<Record<string, string | number | null>>, entities: [] as Array<{ id: string; name: string }> };
    const selected = new Set(entityIds);
    const entities = entityIds.map((id) => ({ id, name: nameByEntityId(id, rows) }));

    const byDate = new Map<string, Record<string, string | number | null>>();
    for (const r of rows) {
      if (!r.managerId || !selected.has(r.managerId)) continue;
      if (!byDate.has(r.date)) {
        const seed: Record<string, string | number | null> = { date: r.date };
        for (const e of entities) seed[e.id] = null;
        byDate.set(r.date, seed);
      }
      const row = byDate.get(r.date)!;
      row[r.managerId] = r.averageScore;
    }
    const merged = Array.from(byDate.values()).sort((a, b) =>
      String(a.date).localeCompare(String(b.date)),
    );
    return { merged, entities };
  }, [rows, entityIds, nameByEntityId]);

  if (isLoading) return <Skeleton className="h-[220px] w-full sm:h-[280px]" />;
  if (merged.length === 0 || entities.length === 0) return <EmptyChart />;

  return <ScoreMultiLineChart merged={merged} entities={entities} gradientPrefix="mgrFill" />;
}

// ─── Reusable multi-line score chart ───

function ScoreMultiLineChart({
  merged,
  entities,
  gradientPrefix,
}: {
  merged: Array<Record<string, string | number | null>>;
  entities: Array<{ id: string; name: string; color?: string }>;
  gradientPrefix: string;
}) {
  const withColors = entities.map((e, idx) => ({
    ...e,
    color: e.color ?? SERIES_COLORS[idx % SERIES_COLORS.length],
  }));

  return (
    <ChartFrame>
      <AreaChart data={merged} margin={CHART_MARGIN}>
        <defs>
          {withColors.map((e) => (
            <linearGradient key={e.id} id={`${gradientPrefix}-${e.id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={e.color} stopOpacity={0.18} />
              <stop offset="100%" stopColor={e.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>

        {zoneBands()}

        <CartesianGrid {...GRID_PROPS} />
        <XAxis dataKey="date" tickFormatter={formatShortDate} {...AXIS_PROPS} minTickGap={28} />
        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} width={32} {...AXIS_PROPS} />
        <RechartsTooltip
          cursor={CURSOR_PROPS}
          content={({ active, label, payload }) => {
            if (!active || !payload?.length) return null;
            const relevant = payload
              .filter((p) => p.value != null)
              .sort((a, b) => Number(b.value ?? 0) - Number(a.value ?? 0));
            return (
              <TooltipBox title={formatShortDate(label ?? "")}>
                {relevant.map((p) => {
                  const e = withColors.find((x) => x.id === p.dataKey);
                  return (
                    <TooltipRow
                      key={p.dataKey as string}
                      color={p.color as string}
                      label={e?.name ?? (p.dataKey as string)}
                      value={`${Math.round(Number(p.value ?? 0))}%`}
                    />
                  );
                })}
              </TooltipBox>
            );
          }}
        />
        <Legend
          formatter={(v) => withColors.find((e) => e.id === v)?.name ?? v}
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
        />
        {withColors.map((e) => (
          <Area
            key={e.id}
            type="monotone"
            dataKey={e.id}
            stroke={e.color}
            strokeWidth={2}
            fill={`url(#${gradientPrefix}-${e.id})`}
            dot={false}
            activeDot={{ r: 4, fill: e.color, stroke: "#fff", strokeWidth: 2 }}
            animationDuration={ANIMATION_MS}
            connectNulls
            name={e.id}
          />
        ))}
      </AreaChart>
    </ChartFrame>
  );
}

// ─────────────── Chart visual tokens ───────────────

// Single source of truth for chart styling — keeps every chart in the app
// visually consistent (gridline-subtle, tabular-nums, axis spacing, tooltip
// cursor). Tweak here, ripple everywhere.

const CHART_MARGIN = { top: 8, right: 8, bottom: 4, left: -10 };
const ANIMATION_MS = 600;

const AXIS_PROPS = {
  tick: { fontSize: 11, fill: "#64748b", fontVariantNumeric: "tabular-nums" as const },
  axisLine: false,
  tickLine: false,
} as const;

const GRID_PROPS = {
  strokeDasharray: "2 4",
  stroke: "#e2e8f0",
  vertical: false,
} as const;

const CURSOR_PROPS = {
  stroke: "#cbd5e1",
  strokeWidth: 1,
  strokeDasharray: "3 3",
} as const;

function ChartFrame({ children }: { children: React.ReactElement }) {
  // Responsive chart height — tighter on phones (220px ≈ 60% of viewport),
  // taller on desktop (280px) where data has room to breathe.
  return (
    <div className="h-[220px] w-full sm:h-[280px]">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

// ─────────────── Helpers ───────────────

function zoneBands() {
  // Background zones — kept very subtle so the data line is the hero.
  // Going past ~0.18 starts competing with the area gradient.
  return (
    <>
      <ReferenceArea y1={0} y2={65} fill="#ef4444" fillOpacity={0.06} />
      <ReferenceArea y1={65} y2={85} fill="#f59e0b" fillOpacity={0.06} />
      <ReferenceArea y1={85} y2={100} fill="#10b981" fillOpacity={0.07} />
    </>
  );
}

function HeroMetric({
  value,
  secondary,
  label,
  color,
  isLoading,
  info,
}: {
  value: string;
  /** Optional second-line context (e.g. "1 110 хв" under the call count). */
  secondary?: string;
  label: string;
  color?: string;
  isLoading?: boolean;
  info?: React.ReactNode;
}) {
  // Single uniform value scale across all KPI tiles. Two compact rules:
  //   - tabular-nums + tracking-tight → numbers don't dance, stay aligned
  //   - leading-none + min-h → all three baselines line up regardless of
  //     whether the value is "76%" or "Хмельницький"
  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        <span className="truncate">{label}</span>
        {info}
      </div>
      {isLoading ? (
        <Skeleton className="h-9 w-24" />
      ) : (
        <div className="space-y-0.5">
          <div
            className={cn(
              "flex min-h-[2.25rem] items-baseline text-2xl font-semibold leading-none tracking-tight tabular-nums sm:text-3xl",
              "break-words",
              color,
            )}
          >
            {value}
          </div>
          {secondary && (
            <div className="text-xs font-medium text-muted-foreground tabular-nums">
              {secondary}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function scoreColor(score: number | null | undefined): string | undefined {
  if (score == null) return "text-muted-foreground";
  if (score >= 85) return "text-emerald-600";
  if (score >= 65) return "text-amber-600";
  return "text-red-600";
}

// Always render aggregated time in minutes with locale-grouped thousands:
// "90 хв" / "1 110 хв". Sub-minute totals round up to "1 хв" so the tile
// never shows "0 хв" while calls are in scope.
function formatMinutes(seconds: number): string {
  if (!seconds || seconds < 0) return "0 хв";
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  return `${totalMinutes.toLocaleString("uk-UA")} хв`;
}

const MONTHS = ["сiч", "лют", "бер", "квiт", "трав", "черв", "лип", "серп", "вер", "жовт", "лист", "груд"];

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1] ?? m}`;
}

function EmptyChart() {
  return (
    <div className="flex h-[220px] flex-col items-center justify-center gap-1 text-center sm:h-[280px]">
      <p className="text-sm font-medium text-muted-foreground">Недостатньо даних для графіку</p>
      <p className="text-xs text-muted-foreground/70">
        Спробуйте розширити період або змінити фільтри
      </p>
    </div>
  );
}

function TooltipBox({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-[180px] rounded-lg border border-border/60 bg-popover/95 px-3 py-2 shadow-lg shadow-slate-900/5 backdrop-blur-sm">
      <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </div>
      <div className="space-y-1.5 text-xs">{children}</div>
    </div>
  );
}

function TooltipRow({
  color,
  label,
  value,
  muted,
}: {
  color?: string;
  label: string;
  value: string;
  muted?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4",
        muted && "text-muted-foreground",
      )}
    >
      <div className="flex items-center gap-1.5">
        {color && (
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: color }}
          />
        )}
        <span>{label}</span>
      </div>
      <span className={cn("font-semibold tabular-nums", muted && "font-medium text-foreground")}>
        {value}
      </span>
    </div>
  );
}
