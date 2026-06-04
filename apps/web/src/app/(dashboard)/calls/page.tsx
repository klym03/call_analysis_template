"use client";

import { useMemo, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { CallCard, type CallCardItem } from "@/components/calls/call-card";
import { CallsFilterSheet } from "@/components/calls/calls-filter-sheet";
import { CallsFilterBar } from "@/components/calls/calls-filter-bar";
import { CallsTable } from "@/components/calls/calls-table";
import { CallsBulkActions } from "@/components/calls/calls-bulk-actions";
import { useCalls, useDeleteCall } from "@/hooks/use-calls";
import { useManagers, type Manager } from "@/hooks/use-managers";
import { useCallFilters, buildCallFilterBadges } from "@/hooks/use-call-filters";

interface CallsResponse {
  items: CallCardItem[];
  total: number;
  page: number;
  totalPages: number;
}

export default function CallsPage() {
  const { values, setFilter, setFilters, resetAll, setPage, toggleMultiFilter, apiParams, exportQueryString } =
    useCallFilters();

  const { data: rawData, isLoading } = useCalls(apiParams);
  const { data: managersData } = useManagers();
  const allManagers = (managersData as Manager[] | undefined) ?? [];
  const deleteCall = useDeleteCall();

  const callsData = rawData as CallsResponse | undefined;
  const items = callsData?.items ?? [];
  const totalPages = callsData?.totalPages ?? 1;

  const activeFilters = useMemo(
    () => buildCallFilterBadges(values, allManagers, { setFilter, setFilters, toggleMultiFilter }),
    [values, allManagers, setFilter, setFilters, toggleMultiFilter],
  );

  // Selection (local) + mobile filter sheet
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelected((prev) => (prev.size === items.length ? new Set() : new Set(items.map((c) => c.id))));
  };

  const clearSelection = () => setSelected(new Set());

  return (
    <div className="space-y-4">
      <PageHeader title="Дзвiнки" subtitle={`Всього: ${callsData?.total ?? 0}`}>
        <CallsBulkActions
          total={callsData?.total ?? 0}
          selectedIds={Array.from(selected)}
          onClearSelection={clearSelection}
          exportQueryString={exportQueryString}
        />
      </PageHeader>

      {/* ============ Mobile filter bar ============ */}
      <div className="flex items-center gap-2 md:hidden">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Пошук..."
            value={values.search}
            onChange={(e) => setFilter("search", e.target.value)}
            className="h-10 pl-9"
          />
        </div>
        <Button
          variant="outline"
          onClick={() => setMobileFiltersOpen(true)}
          className="relative h-10 shrink-0 px-3"
        >
          <SlidersHorizontal className="h-4 w-4" />
          <span>Фільтри</span>
          {activeFilters.length > 0 && (
            <span className="ml-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-semibold text-primary-foreground">
              {activeFilters.length}
            </span>
          )}
        </Button>
      </div>

      {/* Active filter chips (mobile) */}
      {activeFilters.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 md:hidden">
          {activeFilters.map((f) => (
            <Badge key={f.key} variant="secondary" className="gap-1 pr-1">
              {f.label}
              <X onClick={f.clear} className="h-3 w-3 cursor-pointer hover:text-destructive" />
            </Badge>
          ))}
          <button
            type="button"
            onClick={resetAll}
            className="ml-auto text-xs text-muted-foreground hover:text-foreground"
          >
            Скинути
          </button>
        </div>
      )}

      {/* ============ Desktop filter bar ============ */}
      <CallsFilterBar
        values={values}
        setFilter={setFilter}
        setFilters={setFilters}
        toggleMultiFilter={toggleMultiFilter}
        resetAll={resetAll}
        managers={allManagers}
        activeFilters={activeFilters}
      />

      {/* ============ Mobile cards list ============ */}
      <div className="space-y-2 md:hidden">
        {items.length > 0 && (
          <div className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={selected.size === items.length && items.length > 0}
                onChange={selectAll}
                className="h-4 w-4"
              />
              {selected.size > 0
                ? `Вибрано ${selected.size} з ${items.length}`
                : `Вибрати всі (${items.length})`}
            </label>
          </div>
        )}

        {isLoading ? (
          <div className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
            Завантаження...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-lg border bg-card p-6 text-center text-sm text-muted-foreground">
            Немає дзвiнкiв
          </div>
        ) : (
          items.map((call) => (
            <CallCard
              key={call.id}
              call={call}
              selected={selected.has(call.id)}
              onToggleSelect={toggleSelect}
              onDelete={(id) => deleteCall.mutate(id)}
            />
          ))
        )}
      </div>

      {/* ============ Desktop table ============ */}
      <CallsTable
        items={items}
        isLoading={isLoading}
        selected={selected}
        onToggleSelect={toggleSelect}
        onSelectAll={selectAll}
        onDelete={(id) => deleteCall.mutate(id)}
      />

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(Math.max(1, values.page - 1))}
            disabled={values.page === 1}
          >
            Назад
          </Button>
          <span className="text-sm text-muted-foreground">
            {values.page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(Math.min(totalPages, values.page + 1))}
            disabled={values.page === totalPages}
          >
            Далi
          </Button>
        </div>
      )}

      <CallsFilterSheet
        open={mobileFiltersOpen}
        onClose={() => setMobileFiltersOpen(false)}
        values={{
          managerFilter: values.managerFilter,
          statusFilter: values.statusFilter,
          directionFilter: values.directionFilter,
          scoreFrom: values.scoreFrom,
          scoreTo: values.scoreTo,
          dateFrom: values.dateFrom,
          dateTo: values.dateTo,
          sortBy: values.sortBy,
          sortOrder: values.sortOrder,
        }}
        onApply={setFilters}
        onReset={resetAll}
        managers={allManagers}
        activeCount={activeFilters.length}
      />
    </div>
  );
}
