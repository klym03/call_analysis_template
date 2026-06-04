"use client";

import { useCallback, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  DATE_PRESETS,
  dateFromToApi,
  dateToToApi,
  getMultiFilterValues,
  matchDatePreset,
  toggleMultiFilterValue,
} from "@/lib/filter-utils";
import type { Manager } from "@/hooks/use-managers";

// Score-zone presets + sort options live here so both the filter bar and the
// badge builder share one definition.
export const SCORE_ZONES = [
  { key: "green", emoji: "🟢", label: "85-100", from: "85", to: "100" },
  { key: "yellow", emoji: "🟡", label: "65-84", from: "65", to: "84" },
  { key: "red", emoji: "🔴", label: "0-64", from: "0", to: "64" },
] as const;

export const SORT_OPTIONS = [
  { value: "createdAt-desc", label: "Дата (нові)" },
  { value: "createdAt-asc", label: "Дата (старі)" },
  { value: "overallScore-desc", label: "Вiдсоток (високі)" },
  { value: "overallScore-asc", label: "Вiдсоток (низькі)" },
  { value: "durationSeconds-desc", label: "Тривалість" },
] as const;

export interface CallFilterValues {
  search: string;
  managerFilter: string;
  statusFilter: string;
  directionFilter: string;
  scoreFrom: string;
  scoreTo: string;
  dateFrom: string;
  dateTo: string;
  sortBy: string;
  sortOrder: string;
  page: number;
  datePreset: string | null;
  sortValue: string;
}

export interface CallFilterBadge {
  key: string;
  label: string;
  clear: () => void;
}

export interface UseCallFilters {
  values: CallFilterValues;
  setFilter: (key: string, value: string) => void;
  setFilters: (updates: Record<string, string>) => void;
  resetAll: () => void;
  setPage: (p: number) => void;
  toggleMultiFilter: (key: string, value: string) => void;
  apiParams: Record<string, string | number | undefined>;
  exportQueryString: string;
}

// Single owner of the calls list's URL-encoded filter state. Reads every filter
// from the query string and exposes setters that write back (resetting page to
// 1), plus ready-made params for `useCalls` and the CSV export.
export function useCallFilters(): UseCallFilters {
  const searchParams = useSearchParams();
  const router = useRouter();

  const search = searchParams.get("search") ?? "";
  const managerFilter = searchParams.get("managerId") ?? "";
  const statusFilter = searchParams.get("status") ?? "";
  const directionFilter = searchParams.get("direction") ?? "";
  const scoreFrom = searchParams.get("scoreFrom") ?? "";
  const scoreTo = searchParams.get("scoreTo") ?? "";
  const dateFrom = searchParams.get("dateFrom") ?? "";
  const dateTo = searchParams.get("dateTo") ?? "";
  const sortBy = searchParams.get("sortBy") ?? "createdAt";
  const sortOrder = searchParams.get("sortOrder") ?? "desc";
  const page = Number(searchParams.get("page") ?? "1") || 1;

  const setFilters = useCallback(
    (updates: Record<string, string>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value) params.set(key, value);
        else params.delete(key);
      }
      if (!("page" in updates)) params.delete("page");
      router.replace(`?${params.toString()}`);
    },
    [searchParams, router],
  );

  const setFilter = useCallback(
    (key: string, value: string) => setFilters({ [key]: value }),
    [setFilters],
  );

  const resetAll = useCallback(() => {
    router.replace("?");
  }, [router]);

  const setPage = useCallback(
    (p: number) => {
      const params = new URLSearchParams(searchParams.toString());
      if (p <= 1) params.delete("page");
      else params.set("page", String(p));
      router.replace(`?${params.toString()}`);
    },
    [searchParams, router],
  );

  const toggleMultiFilter = useCallback(
    (key: string, value: string) => {
      const currentParam = searchParams.get(key) ?? "";
      setFilter(key, toggleMultiFilterValue(currentParam, value));
    },
    [searchParams, setFilter],
  );

  const datePreset = useMemo(() => matchDatePreset(dateFrom, dateTo), [dateFrom, dateTo]);
  const sortValue = `${sortBy}-${sortOrder}`;

  const apiParams = useMemo(
    () => ({
      page,
      limit: 20,
      status: statusFilter || undefined,
      managerId: managerFilter || undefined,
      direction: directionFilter || undefined,
      search: search || undefined,
      dateFrom: dateFrom ? dateFromToApi(dateFrom) : undefined,
      dateTo: dateTo ? dateToToApi(dateTo) : undefined,
      scoreFrom: scoreFrom || undefined,
      scoreTo: scoreTo || undefined,
      sortBy: sortBy || undefined,
      sortOrder: sortOrder || undefined,
    }),
    [page, statusFilter, managerFilter, directionFilter, search, dateFrom, dateTo, scoreFrom, scoreTo, sortBy, sortOrder],
  );

  const exportQueryString = useMemo(() => {
    const p = new URLSearchParams();
    if (statusFilter) p.set("status", statusFilter);
    if (managerFilter) p.set("managerId", managerFilter);
    if (directionFilter) p.set("direction", directionFilter);
    if (search) p.set("search", search);
    if (dateFrom) p.set("dateFrom", dateFromToApi(dateFrom));
    if (dateTo) p.set("dateTo", dateToToApi(dateTo));
    if (scoreFrom) p.set("scoreFrom", scoreFrom);
    if (scoreTo) p.set("scoreTo", scoreTo);
    if (sortBy) p.set("sortBy", sortBy);
    if (sortOrder) p.set("sortOrder", sortOrder);
    return p.toString();
  }, [statusFilter, managerFilter, directionFilter, search, dateFrom, dateTo, scoreFrom, scoreTo, sortBy, sortOrder]);

  return {
    values: {
      search, managerFilter, statusFilter, directionFilter,
      scoreFrom, scoreTo, dateFrom, dateTo, sortBy, sortOrder,
      page, datePreset, sortValue,
    },
    setFilter,
    setFilters,
    resetAll,
    setPage,
    toggleMultiFilter,
    apiParams,
    exportQueryString,
  };
}

// Build the "active filter" chips shown above the list. Needs the managers list
// to label manager filters; kept pure so the page can memoize it.
export function buildCallFilterBadges(
  v: CallFilterValues,
  managers: Manager[],
  helpers: {
    setFilter: (key: string, value: string) => void;
    setFilters: (updates: Record<string, string>) => void;
    toggleMultiFilter: (key: string, value: string) => void;
  },
): CallFilterBadge[] {
  const badges: CallFilterBadge[] = [];
  const statusLabels: Record<string, string> = {
    pending: "Очікує",
    processing: "Обробка",
    completed: "Завершено",
    failed: "Помилка",
  };

  for (const mgrId of getMultiFilterValues(v.managerFilter)) {
    if (mgrId === "__null__") {
      badges.push({ key: "manager-__null__", label: "Не визначено", clear: () => helpers.toggleMultiFilter("managerId", "__null__") });
      continue;
    }
    const mgr = managers.find((m) => m.id === mgrId);
    badges.push({ key: `manager-${mgrId}`, label: mgr?.fullName ?? "Менеджер", clear: () => helpers.toggleMultiFilter("managerId", mgrId) });
  }
  for (const st of getMultiFilterValues(v.statusFilter)) {
    badges.push({ key: `status-${st}`, label: statusLabels[st] ?? st, clear: () => helpers.toggleMultiFilter("status", st) });
  }
  if (v.directionFilter) {
    badges.push({ key: "direction", label: v.directionFilter === "incoming" ? "Вхідний" : "Вихідний", clear: () => helpers.setFilter("direction", "") });
  }
  if (v.scoreFrom || v.scoreTo) {
    const zone = SCORE_ZONES.find((z) => z.from === v.scoreFrom && z.to === v.scoreTo);
    badges.push({ key: "score", label: zone ? `${zone.emoji} ${zone.label}` : `${v.scoreFrom || "0"}-${v.scoreTo || "100"}`, clear: () => helpers.setFilters({ scoreFrom: "", scoreTo: "" }) });
  }
  if (v.dateFrom || v.dateTo) {
    const preset = DATE_PRESETS.find((p) => p.key === v.datePreset);
    badges.push({ key: "date", label: preset ? preset.label : `${v.dateFrom || "..."} — ${v.dateTo || "..."}`, clear: () => helpers.setFilters({ dateFrom: "", dateTo: "" }) });
  }
  if (v.sortBy !== "createdAt" || v.sortOrder !== "desc") {
    const opt = SORT_OPTIONS.find((o) => o.value === v.sortValue);
    badges.push({ key: "sort", label: opt?.label ?? "Сортування", clear: () => helpers.setFilters({ sortBy: "", sortOrder: "" }) });
  }
  return badges;
}
