"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { CallScoreBadge } from "@/components/calls/call-score-badge";
import { CallStatusBadge } from "@/components/calls/call-status-badge";
import { CriteriaBreakdown } from "@/components/overview/criteria-breakdown";
import { SummaryCard } from "@/components/overview/summary-card";
import { HeroChart } from "@/components/overview/hero-chart-lazy";
import { getInitialAvatar } from "./manager-avatar";
import {
  useAnalyticsOverview,
  useCriteriaStats,
  type ScopeFilters,
} from "@/hooks/use-analytics";
import { useCalls } from "@/hooks/use-calls";
import { useManagers } from "@/hooks/use-managers";
import { formatDateTime, formatDuration, formatPhoneNumber } from "@repo/shared";
import { cn } from "@/lib/utils";

interface ManagerDetailViewProps {
  managerId: string;
  /** Shared scope from parent (period, role, etc) — manager filter locked to this id. */
  scope: ScopeFilters;
}

/**
 * Detail view for a single manager. Lives inside the "Менеджери" tab of the
 * Overview page; back navigation is handled by the parent frame.
 */
export function ManagerDetailView({ managerId, scope }: ManagerDetailViewProps) {
  const { data: managersData, isLoading: managersLoading } = useManagers();
  const managers = managersData ?? [];

  const manager = useMemo(
    () => managers.find((m) => m.id === managerId),
    [managers, managerId],
  );

  const managerSip = manager?.sipNumber ?? null;

  const managerScope: ScopeFilters = useMemo(
    () => ({
      ...scope,
      managerIds: [managerId],
    }),
    [scope, managerId],
  );

  const { data: overview, isLoading: overviewLoading } =
    useAnalyticsOverview(managerScope);
  const { data: criteria, isLoading: criteriaLoading } =
    useCriteriaStats(managerScope);

  const [summaryRequested, setSummaryRequested] = useState(false);
  const scopeKey = `${managerId}|${scope.dateFrom}|${scope.dateTo}`;
  useEffect(() => {
    setSummaryRequested(false);
  }, [scopeKey]);

  if (managersLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!manager) {
    return (
      <Card className="shadow-none border-border/60">
        <CardContent className="py-12 text-center text-muted-foreground">
          Менеджера не знайдено
        </CardContent>
      </Card>
    );
  }

  const current = overview?.current;
  const hasNoCalls = !overviewLoading && current != null && current.totalCalls === 0;
  const avatar = getInitialAvatar(manager.fullName, manager.id);

  return (
    <div className="space-y-5">
      {/* Manager header */}
      <div className="flex flex-wrap items-start gap-3 rounded-xl border border-border/60 bg-card p-3 sm:gap-4 sm:p-4">
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-semibold sm:h-14 sm:w-14 sm:text-xl",
            avatar.bgClass,
            avatar.textClass,
          )}
        >
          {avatar.letter}
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h2 className="truncate text-base font-semibold sm:text-lg">{manager.fullName}</h2>
          </div>
          {managerSip && (
            <div className="text-[11px] text-muted-foreground">
              SIP: {managerSip}
            </div>
          )}
        </div>

        {!summaryRequested && (
          <button
            type="button"
            onClick={() => setSummaryRequested(true)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-primary/40 bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm transition-all hover:bg-primary/90 hover:shadow-md cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">AI-висновок</span>
            <span className="sm:hidden">AI</span>
          </button>
        )}
      </div>

      <SummaryCard
        scope={managerScope}
        requested={summaryRequested}
        onDismiss={() => setSummaryRequested(false)}
      />

      {hasNoCalls ? (
        <Card className="shadow-none border-border/60">
          <CardContent className="py-12 text-center">
            <div className="text-sm font-semibold">Немає дзвiнкiв</div>
            <div className="mt-1 text-sm text-muted-foreground">
              Цей менеджер не прийняв жодного дзвiнка за обраний перiод
            </div>
          </CardContent>
        </Card>
      ) : (
        <>
          <HeroChart
            scope={managerScope}
            averageScore={current?.averageScore ?? null}
            totalCalls={current?.totalCalls ?? 0}
            isLoadingOverview={overviewLoading}
          />

          <div className="grid gap-4 md:grid-cols-2">
            <CriteriaBreakdown data={criteria} isLoading={criteriaLoading} />
            <RecentCallsCard managerId={managerId} />
          </div>
        </>
      )}
    </div>
  );
}

// ─────────────── Recent calls ───────────────

interface RecentCall {
  id: string;
  externalNumber: string | null;
  direction: string | null;
  durationSeconds: number | null;
  status: string;
  overallScore: number | null;
  scoreZone: string | null;
  createdAt: string;
}

function RecentCallsCard({ managerId }: { managerId: string }) {
  const { data, isLoading } = useCalls({
    managerId,
    limit: 10,
    sortBy: "createdAt",
    sortOrder: "desc",
  });

  const callsData = data as { items: RecentCall[]; total: number } | undefined;
  const items = callsData?.items ?? [];

  return (
    <Card className="shadow-none border-border/60">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Останнi дзвiнки</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-2 px-4 pb-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-4 pb-8 pt-2 text-center text-sm text-muted-foreground">
            Немає дзвiнкiв
          </div>
        ) : (
          <ul className="divide-y divide-border/60">
            {items.map((call) => (
              <li key={call.id}>
                <Link
                  href={`/calls/${call.id}`}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-muted/40"
                >
                  <DirectionIcon direction={call.direction} />
                  <span className="font-mono text-xs truncate flex-1 min-w-0">
                    {formatPhoneNumber(call.externalNumber) || call.id.slice(0, 8)}
                  </span>
                  <span className="text-[11px] text-muted-foreground tabular-nums shrink-0 w-10 text-right">
                    {formatDuration(call.durationSeconds)}
                  </span>
                  <div className="shrink-0">
                    {call.overallScore != null ? (
                      <CallScoreBadge score={call.overallScore} zone={call.scoreZone} />
                    ) : (
                      <CallStatusBadge status={call.status} />
                    )}
                  </div>
                </Link>
                <div className="px-4 pb-1 -mt-1 text-[10px] text-muted-foreground">
                  {formatDateTime(call.createdAt)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function DirectionIcon({ direction }: { direction: string | null }) {
  if (direction === "incoming") {
    return <ArrowDownLeft className="h-3.5 w-3.5 shrink-0 text-green-600" />;
  }
  if (direction === "outgoing") {
    return <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-blue-600" />;
  }
  return <span className="h-3.5 w-3.5 shrink-0" />;
}
