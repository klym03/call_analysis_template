"use client";

import { useCallback, useRef, useState } from "react";
import { Search, ChevronDown, ArrowDownUp, CalendarDays, Check, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { Manager } from "@/hooks/use-managers";
import {
  SCORE_ZONES,
  SORT_OPTIONS,
  type CallFilterValues,
  type CallFilterBadge,
} from "@/hooks/use-call-filters";
import {
  DATE_PRESETS,
  getDateRange,
  getMultiFilterLabel,
  isMultiFilterActive,
  useClickOutside,
} from "@/lib/filter-utils";

interface CallsFilterBarProps {
  values: CallFilterValues;
  setFilter: (key: string, value: string) => void;
  setFilters: (updates: Record<string, string>) => void;
  toggleMultiFilter: (key: string, value: string) => void;
  resetAll: () => void;
  managers: Manager[];
  activeFilters: CallFilterBadge[];
}

// Desktop "Linear-style" filter pill bar (hidden on mobile — CallsFilterSheet
// handles mobile). Owns only its own dropdown open/search UI state; all filter
// values flow in via props from useCallFilters.
export function CallsFilterBar({
  values,
  setFilter,
  setFilters,
  toggleMultiFilter,
  resetAll,
  managers,
  activeFilters,
}: CallsFilterBarProps) {
  const {
    search,
    managerFilter,
    statusFilter,
    directionFilter,
    scoreFrom,
    scoreTo,
    dateFrom,
    dateTo,
    sortBy,
    sortOrder,
    datePreset,
    sortValue,
  } = values;

  const [openFilter, setOpenFilter] = useState<string | null>(null);
  const [managerSearch, setManagerSearch] = useState("");
  const filterBarRef = useRef<HTMLDivElement>(null);

  const toggleFilter = useCallback((name: string) => {
    setOpenFilter((prev) => (prev === name ? null : name));
    setManagerSearch("");
  }, []);

  const closeDropdown = useCallback(() => {
    setOpenFilter(null);
    setManagerSearch("");
  }, []);

  useClickOutside(filterBarRef, closeDropdown);

  return (
    <div ref={filterBarRef} className="hidden rounded-lg border bg-card md:block">
      {/* Row 1 — pill buttons */}
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        {/* Search input */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Пошук..."
            value={search}
            onChange={(e) => setFilter("search", e.target.value)}
            className="h-8 w-48 rounded-full pl-8 text-xs"
          />
        </div>

        {/* Оператор pill — multi-select */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleFilter("manager")}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
              managerFilter ? "bg-primary/10 border-primary text-primary" : "hover:bg-muted"
            }`}
          >
            {getMultiFilterLabel(
              "Менеджер",
              managerFilter,
              managers.map((m) => ({ value: m.id, label: m.fullName })),
            )}
            <ChevronDown className="h-3 w-3" />
          </button>
          {openFilter === "manager" && (
            <div className="absolute left-0 top-full mt-1 z-50 min-w-[220px] rounded-lg border bg-white p-2 shadow-lg">
              <input
                type="text"
                placeholder="Пошук..."
                value={managerSearch}
                onChange={(e) => setManagerSearch(e.target.value)}
                className="mb-2 w-full rounded-md border border-input bg-background px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-primary"
                autoFocus
              />
              <div className="max-h-[200px] overflow-y-auto">
                {/* "Не визначено" sentinel — matches managerId IS NULL */}
                <div
                  onClick={() => toggleMultiFilter("managerId", "__null__")}
                  className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded-md cursor-pointer ${
                    isMultiFilterActive(managerFilter, "__null__")
                      ? "bg-primary/10 text-primary font-medium"
                      : "hover:bg-muted"
                  }`}
                >
                  <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    isMultiFilterActive(managerFilter, "__null__")
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-muted-foreground/30"
                  }`}>
                    {isMultiFilterActive(managerFilter, "__null__") && <Check className="h-3 w-3" />}
                  </div>
                  <span className="italic text-muted-foreground">Не визначено</span>
                </div>
                {managers
                  .filter((m) => m.fullName.toLowerCase().includes(managerSearch.toLowerCase()))
                  .map((m) => (
                    <div
                      key={m.id}
                      onClick={() => toggleMultiFilter("managerId", m.id)}
                      className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded-md cursor-pointer ${
                        isMultiFilterActive(managerFilter, m.id)
                          ? "bg-primary/10 text-primary font-medium"
                          : "hover:bg-muted"
                      }`}
                    >
                      <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        isMultiFilterActive(managerFilter, m.id)
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-muted-foreground/30"
                      }`}>
                        {isMultiFilterActive(managerFilter, m.id) && <Check className="h-3 w-3" />}
                      </div>
                      {m.fullName}
                    </div>
                  ))}
                {managers.filter((m) =>
                  m.fullName.toLowerCase().includes(managerSearch.toLowerCase()),
                ).length === 0 && (
                  <div className="px-3 py-1.5 text-sm text-muted-foreground">Не знайдено</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Статус pill — multi-select */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleFilter("status")}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
              statusFilter ? "bg-primary/10 border-primary text-primary" : "hover:bg-muted"
            }`}
          >
            {getMultiFilterLabel(
              "Статус",
              statusFilter,
              [
                { value: "pending", label: "Очікує" },
                { value: "processing", label: "Обробка" },
                { value: "completed", label: "Завершено" },
                { value: "failed", label: "Помилка" },
              ],
            )}
            <ChevronDown className="h-3 w-3" />
          </button>
          {openFilter === "status" && (
            <div className="absolute left-0 top-full mt-1 z-50 min-w-[160px] rounded-lg border bg-white p-2 shadow-lg">
              {[
                { value: "pending", label: "Очікує" },
                { value: "processing", label: "Обробка" },
                { value: "completed", label: "Завершено" },
                { value: "failed", label: "Помилка" },
              ].map((s) => (
                <div
                  key={s.value}
                  onClick={() => toggleMultiFilter("status", s.value)}
                  className={`flex items-center gap-2 px-3 py-1.5 text-sm rounded-md cursor-pointer ${
                    isMultiFilterActive(statusFilter, s.value)
                      ? "bg-primary/10 text-primary font-medium"
                      : "hover:bg-muted"
                  }`}
                >
                  <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    isMultiFilterActive(statusFilter, s.value)
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-muted-foreground/30"
                  }`}>
                    {isMultiFilterActive(statusFilter, s.value) && <Check className="h-3 w-3" />}
                  </div>
                  {s.label}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Напрямок pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleFilter("direction")}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
              directionFilter ? "bg-primary/10 border-primary text-primary" : "hover:bg-muted"
            }`}
          >
            {directionFilter
              ? directionFilter === "incoming" ? "Вхідний" : "Вихідний"
              : "Напрямок"}
            <ChevronDown className="h-3 w-3" />
          </button>
          {openFilter === "direction" && (
            <div className="absolute left-0 top-full mt-1 z-50 min-w-[150px] rounded-lg border bg-white p-2 shadow-lg">
              {[
                { value: "incoming", label: "Вхідний" },
                { value: "outgoing", label: "Вихідний" },
              ].map((dir) => (
                <div
                  key={dir.value}
                  onClick={() => {
                    setFilter("direction", directionFilter === dir.value ? "" : dir.value);
                    closeDropdown();
                  }}
                  className={`px-3 py-1.5 text-sm rounded-md cursor-pointer ${
                    directionFilter === dir.value
                      ? "bg-primary/10 text-primary font-medium"
                      : "hover:bg-muted"
                  }`}
                >
                  {dir.label}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Вiдсоток pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleFilter("score")}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
              scoreFrom || scoreTo ? "bg-primary/10 border-primary text-primary" : "hover:bg-muted"
            }`}
          >
            {scoreFrom || scoreTo
              ? (() => {
                  const zone = SCORE_ZONES.find((z) => z.from === scoreFrom && z.to === scoreTo);
                  return zone ? `${zone.emoji} ${zone.label}` : `${scoreFrom || "0"}-${scoreTo || "100"}`;
                })()
              : "Вiдсоток"}
            <ChevronDown className="h-3 w-3" />
          </button>
          {openFilter === "score" && (
            <div className="absolute left-0 top-full mt-1 z-50 min-w-[200px] rounded-lg border bg-white p-2 shadow-lg">
              <div className="flex flex-col gap-1 mb-2">
                {SCORE_ZONES.map((zone) => {
                  const isActive = scoreFrom === zone.from && scoreTo === zone.to;
                  return (
                    <div
                      key={zone.key}
                      onClick={() => {
                        if (isActive) setFilters({ scoreFrom: "", scoreTo: "" });
                        else setFilters({ scoreFrom: zone.from, scoreTo: zone.to });
                        closeDropdown();
                      }}
                      className={`px-3 py-1.5 text-sm rounded-md cursor-pointer ${
                        isActive ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted"
                      }`}
                    >
                      {zone.emoji} {zone.label}
                    </div>
                  );
                })}
              </div>
              <div className="border-t pt-2 mt-1">
                <div className="text-xs text-muted-foreground mb-1 px-1">Довільний діапазон</div>
                <div className="flex items-center gap-2 px-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="від"
                    value={scoreFrom}
                    onChange={(e) => setFilter("scoreFrom", e.target.value)}
                    className="h-7 w-16 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
                  />
                  <span className="text-xs text-muted-foreground">—</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="до"
                    value={scoreTo}
                    onChange={(e) => setFilter("scoreTo", e.target.value)}
                    className="h-7 w-16 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Дата pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleFilter("date")}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
              dateFrom || dateTo ? "bg-primary/10 border-primary text-primary" : "hover:bg-muted"
            }`}
          >
            <CalendarDays className="h-3 w-3" />
            {datePreset && datePreset !== "custom"
              ? DATE_PRESETS.find((p) => p.key === datePreset)?.label ?? "Дата"
              : dateFrom || dateTo
                ? `${dateFrom || "..."} — ${dateTo || "..."}`
                : "Дата"}
            <ChevronDown className="h-3 w-3" />
          </button>
          {openFilter === "date" && (
            <div className="absolute left-0 top-full mt-1 z-50 min-w-[220px] rounded-lg border bg-white p-2 shadow-lg">
              {DATE_PRESETS.map((p) => {
                const isActive = datePreset === p.key;
                return (
                  <div
                    key={p.key}
                    onClick={() => {
                      if (isActive) {
                        setFilters({ dateFrom: "", dateTo: "" });
                      } else {
                        const range = getDateRange(p.key);
                        setFilters({ dateFrom: range.from, dateTo: range.to });
                      }
                      closeDropdown();
                    }}
                    className={`px-3 py-1.5 text-sm rounded-md cursor-pointer ${
                      isActive ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted"
                    }`}
                  >
                    {p.label}
                  </div>
                );
              })}
              <div className="border-t pt-2 mt-1">
                <div className="text-xs text-muted-foreground mb-1 px-1">Довільний період</div>
                <div className="flex items-center gap-2 px-1">
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setFilter("dateFrom", e.target.value)}
                    className="h-7 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
                  />
                  <span className="text-xs text-muted-foreground">—</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setFilter("dateTo", e.target.value)}
                    className="h-7 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Spacer to push sort to the right */}
        <div className="flex-1" />

        {/* Sort pill */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleFilter("sort")}
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer ${
              sortBy !== "createdAt" || sortOrder !== "desc"
                ? "bg-primary/10 border-primary text-primary"
                : "hover:bg-muted"
            }`}
          >
            <ArrowDownUp className="h-3 w-3" />
            {SORT_OPTIONS.find((o) => o.value === sortValue)?.label ?? "Дата (нові)"}
            <ChevronDown className="h-3 w-3" />
          </button>
          {openFilter === "sort" && (
            <div className="absolute right-0 top-full mt-1 z-50 min-w-[180px] rounded-lg border bg-white p-2 shadow-lg">
              {SORT_OPTIONS.map((opt) => {
                const [field, order] = opt.value.split("-") as [string, string];
                const isActive = sortBy === field && sortOrder === order;
                return (
                  <div
                    key={opt.value}
                    onClick={() => {
                      setFilters({ sortBy: field, sortOrder: order });
                      closeDropdown();
                    }}
                    className={`px-3 py-1.5 text-sm rounded-md cursor-pointer ${
                      isActive ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted"
                    }`}
                  >
                    {opt.label}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Row 2 — active filter badges */}
      {activeFilters.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap px-4 pb-3">
          {activeFilters.map((f) => (
            <Badge key={f.key} variant="secondary" className="gap-1 pr-1">
              {f.label}
              <X onClick={f.clear} className="h-3 w-3 cursor-pointer hover:text-destructive" />
            </Badge>
          ))}
          <button
            type="button"
            onClick={resetAll}
            className="ml-auto text-xs text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
          >
            Скинути все
          </button>
        </div>
      )}
    </div>
  );
}
