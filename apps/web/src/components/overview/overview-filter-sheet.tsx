"use client";

import { useEffect, useState } from "react";
import { X, Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DATE_PRESETS,
  getDateRange,
  matchDatePreset,
} from "@/lib/filter-utils";
import type { ScopeFilterValues } from "./scope-bar";

interface ManagerOption {
  id: string;
  fullName: string;
}

interface OverviewFilterSheetProps {
  open: boolean;
  onClose: () => void;
  values: ScopeFilterValues;
  managers: ManagerOption[];
  onChange: (updates: Partial<ScopeFilterValues>) => void;
  onReset: () => void;
}

export function OverviewFilterSheet({
  open,
  onClose,
  values,
  managers,
  onChange,
  onReset,
}: OverviewFilterSheetProps) {
  const [scopeSearch, setScopeSearch] = useState("");

  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  if (!open) return null;

  const datePreset = matchDatePreset(values.dateFrom, values.dateTo);

  const selectedManagerIds = values.managerIds
    ? values.managerIds.split(",").filter(Boolean)
    : [];

  const toggleArray = (csv: string, value: string): string => {
    const arr = csv ? csv.split(",").filter(Boolean) : [];
    const idx = arr.indexOf(value);
    if (idx >= 0) arr.splice(idx, 1);
    else arr.push(value);
    return arr.join(",");
  };

  const filteredManagers = managers
    .filter((m) =>
      scopeSearch
        ? m.fullName.toLowerCase().includes(scopeSearch.toLowerCase())
        : true,
    )
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "uk"));

  const activeCount =
    (values.dateFrom || values.dateTo ? 1 : 0) +
    selectedManagerIds.length;

  return (
    <div className="fixed inset-0 z-50 flex flex-col md:hidden">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        aria-hidden="true"
      />

      <div className="relative ml-auto mt-auto flex max-h-[92vh] w-full flex-col rounded-t-2xl border-t bg-background shadow-2xl safe-bottom">
        <div className="flex justify-center pt-2">
          <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
        </div>

        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-base font-semibold">
            Фільтри{activeCount > 0 ? ` (${activeCount})` : ""}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="-mr-1 inline-flex h-9 w-9 items-center justify-center rounded-md hover:bg-muted"
            aria-label="Закрити"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">
          {/* Період */}
          <Section title="Період">
            <div className="grid grid-cols-2 gap-2">
              {DATE_PRESETS.map((p) => {
                const isActive = datePreset === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => {
                      const range = getDateRange(p.key);
                      onChange({ dateFrom: range.from, dateTo: range.to });
                    }}
                    className={chipBlock(isActive)}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <input
                type="date"
                value={values.dateFrom}
                onChange={(e) => onChange({ dateFrom: e.target.value })}
                className="h-10 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none focus:ring-1 focus:ring-primary"
              />
              <span className="text-xs text-muted-foreground">—</span>
              <input
                type="date"
                value={values.dateTo}
                onChange={(e) => onChange({ dateTo: e.target.value })}
                className="h-10 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </Section>

          {/* Оператор */}
          {filteredManagers.length > 0 && (
            <Section title="Оператор">
              <div className="relative mb-2">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Пошук оператора"
                  value={scopeSearch}
                  onChange={(e) => setScopeSearch(e.target.value)}
                  className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {filteredManagers.map((m) => (
                  <CheckChip
                    key={m.id}
                    active={selectedManagerIds.includes(m.id)}
                    onClick={() =>
                      onChange({
                        managerIds: toggleArray(values.managerIds, m.id),
                      })
                    }
                  >
                    {m.fullName}
                  </CheckChip>
                ))}
              </div>
            </Section>
          )}

        </div>

        <div className="flex items-center gap-2 border-t bg-background p-3">
          <Button
            variant="outline"
            onClick={onReset}
            disabled={activeCount === 0}
            className="flex-1"
          >
            Скинути
          </Button>
          <Button onClick={onClose} className="flex-1">
            Готово
          </Button>
        </div>
      </div>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-5">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </div>
      {children}
    </div>
  );
}

function CheckChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${
        active
          ? "border-primary bg-primary/10 text-primary"
          : "hover:bg-muted"
      }`}
    >
      {active && <Check className="h-3.5 w-3.5" />}
      {children}
    </button>
  );
}

function chipBlock(active: boolean): string {
  return `rounded-md border px-3 py-2 text-sm transition-colors ${
    active
      ? "border-primary bg-primary/10 text-primary font-medium"
      : "hover:bg-muted"
  }`;
}
