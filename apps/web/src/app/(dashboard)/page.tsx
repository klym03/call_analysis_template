"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useManagers, type Manager } from "@/hooks/use-managers";
import {
  getDateRange,
  getMultiFilterValues,
  todayStr,
  daysAgo,
} from "@/lib/filter-utils";
import { loadDefaultPeriod } from "@/lib/default-period";
import {
  ScopeBar,
  type ScopeFilterValues,
} from "@/components/overview/scope-bar";
import { SummaryCard } from "@/components/overview/summary-card";
import { RoleSection } from "@/components/overview/role-section";
import { PeriodPicker } from "@/components/overview/period-picker";
import { ManagersListView } from "@/components/managers/managers-list-view";
import { ManagerDetailView } from "@/components/managers/manager-detail-view";
import { ArrowLeft } from "lucide-react";
import type { ScopeFilters } from "@/hooks/use-analytics";

// ─────────────── URL <-> state helpers ───────────────

// Explicit "Увесь час" sentinel. Without it, clearing both dates would erase
// the params from the URL, hasAnyParam would flip to false, and the default
// (today) would kick back in — producing the bug "click Усе → see Сьогодні".
const ALL_TIME = "all";

type OverviewTab = "general" | "managers";

const URL_KEYS = {
  dateFrom: "dateFrom",
  dateTo: "dateTo",
  managerIds: "managerIds",
  compareWithPrevious: "compare",
  tab: "tab",
  manager: "manager",
} as const;

function parseTab(v: string | null): OverviewTab {
  return v === "managers" ? "managers" : "general";
}

// ─────────────── Page ───────────────

export default function OverviewPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  // Apply defaults on first visit (no URL params)
  const hasAnyParam = searchParams.toString().length > 0;

  const dateFromParam = searchParams.get(URL_KEYS.dateFrom);
  const dateToParam = searchParams.get(URL_KEYS.dateTo);

  // "all" sentinel means user explicitly chose "Увесь час" — render as empty.
  // Cold start (no params) defaults to the last 7 days so the dashboard isn't
  // empty on first load (matches the "7 днів" preset = daysAgo(6) → today).
  const isAllTime = dateFromParam === ALL_TIME || dateToParam === ALL_TIME;
  const dateFrom = isAllTime
    ? ""
    : (dateFromParam ?? (hasAnyParam ? "" : daysAgo(6)));
  const dateTo = isAllTime
    ? ""
    : (dateToParam ?? (hasAnyParam ? "" : todayStr()));
  const managerIds = searchParams.get(URL_KEYS.managerIds) ?? "";
  const compareWithPrevious = false; // removed from UI — period comparison no longer offered
  const tab: OverviewTab = parseTab(searchParams.get(URL_KEYS.tab));
  const selectedManagerId = searchParams.get(URL_KEYS.manager);

  const values: ScopeFilterValues = {
    dateFrom,
    dateTo,
    managerIds,
    compareWithPrevious,
  };

  // ─── URL mutators ───
  const setFilters = useCallback(
    (updates: Partial<ScopeFilterValues>) => {
      const params = new URLSearchParams(searchParams.toString());

      // Materialize current defaults into URL on first interaction so link is shareable
      if (!searchParams.get(URL_KEYS.dateFrom) && updates.dateFrom === undefined) {
        params.set(URL_KEYS.dateFrom, dateFrom);
      }
      if (!searchParams.get(URL_KEYS.dateTo) && updates.dateTo === undefined) {
        params.set(URL_KEYS.dateTo, dateTo);
      }

      // If caller is explicitly clearing BOTH dates → that's "Увесь час".
      // Write the sentinel instead of deleting, so we can distinguish it from
      // "no filter applied yet" (which would default back to today).
      const clearingBothDates =
        updates.dateFrom === "" && updates.dateTo === "";

      for (const [key, value] of Object.entries(updates)) {
        const urlKey = URL_KEYS[key as keyof typeof URL_KEYS];
        if (!urlKey) continue;
        if (typeof value === "boolean") {
          if (value) params.set(urlKey, "true");
          else params.delete(urlKey);
        } else if (
          clearingBothDates &&
          (key === "dateFrom" || key === "dateTo")
        ) {
          params.set(urlKey, ALL_TIME);
        } else if (value === "" || value == null || value === "none") {
          params.delete(urlKey);
        } else if (key === "tab" && value === "general") {
          // default tab — don't pollute URL
          params.delete(urlKey);
        } else {
          params.set(urlKey, String(value));
        }
      }
      router.replace(`?${params.toString()}`);
    },
    [searchParams, router, dateFrom, dateTo],
  );

  const resetAll = useCallback(() => {
    router.replace("?");
  }, [router]);

  // ─── Apply user-pinned default period on cold visit ───
  // Only kicks in when the URL has no period params yet — once the user
  // navigates with explicit dates we never override.
  useEffect(() => {
    const hasFrom = searchParams.get(URL_KEYS.dateFrom);
    const hasTo = searchParams.get(URL_KEYS.dateTo);
    if (hasFrom || hasTo) return;
    const saved = loadDefaultPeriod();
    if (!saved) return;

    let from = "";
    let to = "";
    if (saved.kind === "preset") {
      if (saved.preset === "all") {
        from = "";
        to = "";
      } else {
        const r = getDateRange(saved.preset);
        from = r.from;
        to = r.to;
      }
    } else {
      from = saved.from;
      to = saved.to;
    }

    const params = new URLSearchParams(searchParams.toString());
    if (!from && !to) {
      params.set(URL_KEYS.dateFrom, ALL_TIME);
      params.set(URL_KEYS.dateTo, ALL_TIME);
    } else {
      params.set(URL_KEYS.dateFrom, from);
      params.set(URL_KEYS.dateTo, to);
    }
    router.replace(`?${params.toString()}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Scroll restoration ───
  // Browser-native scroll restore is unreliable here — react-query loads
  // content async, so by the time we'd restore, the page is still short.
  // We persist scrollY ourselves and replay it once content has rendered.
  useEffect(() => {
    const KEY = "overview:scrollY";
    const saved = sessionStorage.getItem(KEY);
    if (saved) {
      const y = Number(saved);
      if (Number.isFinite(y) && y > 0) {
        // Two RAFs: first lets React paint, second waits for layout to settle
        // after the initial data resolution.
        requestAnimationFrame(() =>
          requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "instant" })),
        );
      }
    }

    let pending = false;
    const onScroll = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        sessionStorage.setItem(KEY, String(window.scrollY));
        pending = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Click on manager in any leaderboard → navigate to "Менеджери" tab + open detail.
  // Orphan row ("Не визначено") has no detail view — redirect to calls list with
  // managerId=__null__ filter so the user can drill straight into those calls.
  const handleManagerClick = useCallback(
    (managerId: string) => {
      if (managerId === "__orphan__") {
        router.push("/calls?managerId=__null__");
        return;
      }
      const params = new URLSearchParams(searchParams.toString());
      params.set(URL_KEYS.tab, "managers");
      params.set(URL_KEYS.manager, managerId);
      router.replace(`?${params.toString()}`);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [searchParams, router],
  );

  const selectTab = useCallback(
    (next: OverviewTab) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === "general") {
        params.delete(URL_KEYS.tab);
        params.delete(URL_KEYS.manager);
      } else {
        params.set(URL_KEYS.tab, "managers");
        params.delete(URL_KEYS.manager);
      }
      router.replace(`?${params.toString()}`);
    },
    [searchParams, router],
  );

  const closeManagerDetail = useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete(URL_KEYS.manager);
    router.replace(`?${params.toString()}`);
  }, [searchParams, router]);

  // ─── Supporting data ───
  const { data: managersData } = useManagers();

  const managers = (managersData ?? []) as Manager[];

  const mgrIdsArr = useMemo(() => getMultiFilterValues(managerIds), [managerIds]);

  // AI summary request state — parent owns it so the button lives in scope-bar
  const [summaryRequested, setSummaryRequested] = useState(false);
  const scopeKey = `${dateFrom}|${dateTo}|${managerIds}|${compareWithPrevious}`;
  useEffect(() => {
    setSummaryRequested(false);
  }, [scopeKey]);

  // ─── Scope passed to analytics hooks ───
  const scope: ScopeFilters = useMemo(() => {
    const s: ScopeFilters = {};
    if (dateFrom) s.dateFrom = dateFrom;
    if (dateTo) s.dateTo = dateTo;
    if (mgrIdsArr.length > 0) s.managerIds = mgrIdsArr;
    if (compareWithPrevious) s.compareWithPrevious = true;
    return s;
  }, [dateFrom, dateTo, mgrIdsArr, compareWithPrevious]);

  const isManagerDetail = tab === "managers" && !!selectedManagerId;

  return (
    <div className="space-y-5">
      <TabSwitcher tab={tab} onChange={selectTab} />

      {isManagerDetail ? (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeManagerDetail}
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            До всiх менеджерiв
          </button>
          <PeriodPicker
            dateFrom={dateFrom}
            dateTo={dateTo}
            onChange={(from, to) =>
              setFilters({ dateFrom: from, dateTo: to })
            }
          />
        </div>
      ) : (
        <ScopeBar
          values={values}
          managers={managers.map((m) => ({
            id: m.id,
            fullName: m.fullName,
          }))}
          onFiltersChange={setFilters}
          onReset={resetAll}
          summaryActive={summaryRequested}
          onRequestSummary={() => setSummaryRequested(true)}
        />
      )}


      {tab === "general" ? (
        <>
          <SummaryCard
            scope={scope}
            requested={summaryRequested}
            onDismiss={() => setSummaryRequested(false)}
          />

          {/* Single unified layout — HeroChart + components adapt to selection internally */}
          <RoleSection
            scope={scope}
            highlightedManagerIds={mgrIdsArr}
            onManagerClick={handleManagerClick}
          />
        </>
      ) : selectedManagerId ? (
        <ManagerDetailView managerId={selectedManagerId} scope={scope} />
      ) : (
        <ManagersListView scope={scope} onSelectManager={handleManagerClick} />
      )}
    </div>
  );
}

// ─────────────── Tab switcher ───────────────

function TabSwitcher({
  tab,
  onChange,
}: {
  tab: OverviewTab;
  onChange: (next: OverviewTab) => void;
}) {
  return (
    <div className="inline-flex items-center gap-1 rounded-lg border bg-muted/40 p-1">
      {(["general", "managers"] as const).map((t) => {
        const isActive = tab === t;
        return (
          <button
            key={t}
            type="button"
            onClick={() => onChange(t)}
            className={
              "rounded-md px-4 py-1.5 text-sm font-medium transition-colors cursor-pointer " +
              (isActive
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground")
            }
          >
            {t === "general" ? "Загальна" : "Менеджери"}
          </button>
        );
      })}
    </div>
  );
}
