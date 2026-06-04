"use client";

import { useEffect } from "react";
import { X, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DATE_PRESETS,
  getDateRange,
  isMultiFilterActive,
  matchDatePreset,
  toggleMultiFilterValue,
} from "@/lib/filter-utils";

const SCORE_ZONES = [
  { key: "green", emoji: "🟢", label: "85–100", from: "85", to: "100" },
  { key: "yellow", emoji: "🟡", label: "65–84", from: "65", to: "84" },
  { key: "red", emoji: "🔴", label: "0–64", from: "0", to: "64" },
] as const;

const SORT_OPTIONS = [
  { value: "createdAt-desc", label: "Дата (нові)" },
  { value: "createdAt-asc", label: "Дата (старі)" },
  { value: "overallScore-desc", label: "Вiдсоток (високі)" },
  { value: "overallScore-asc", label: "Вiдсоток (низькі)" },
  { value: "durationSeconds-desc", label: "Тривалість" },
] as const;

const STATUS_OPTIONS = [
  { value: "pending", label: "Очікує" },
  { value: "processing", label: "Обробка" },
  { value: "completed", label: "Завершено" },
  { value: "failed", label: "Помилка" },
] as const;

interface FilterValues {
  managerFilter: string;
  statusFilter: string;
  directionFilter: string;
  scoreFrom: string;
  scoreTo: string;
  dateFrom: string;
  dateTo: string;
  sortBy: string;
  sortOrder: string;
}

interface CallsFilterSheetProps {
  open: boolean;
  onClose: () => void;
  values: FilterValues;
  onApply: (updates: Record<string, string>) => void;
  onReset: () => void;
  managers: Array<{ id: string; fullName: string }>;
  activeCount: number;
}

export function CallsFilterSheet({
  open,
  onClose,
  values,
  onApply,
  onReset,
  managers,
  activeCount,
}: CallsFilterSheetProps) {
  // Lock body scroll while open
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
  const sortValue = `${values.sortBy}-${values.sortOrder}`;

  const toggleMulti = (key: string, value: string) => {
    const current =
      key === "managerId" ? values.managerFilter
      : key === "status" ? values.statusFilter
      : "";
    const next = toggleMultiFilterValue(current, value);
    onApply({ [key]: next });
  };

  const filteredManagers = managers;

  return (
    <div className="fixed inset-0 z-50 flex flex-col md:hidden">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        aria-hidden="true"
      />

      <div className="relative ml-auto mt-auto flex max-h-[92vh] w-full flex-col rounded-t-2xl border-t bg-background shadow-2xl safe-bottom">
        {/* Drag handle */}
        <div className="flex justify-center pt-2">
          <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
        </div>

        {/* Header */}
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {/* Дата */}
          <Section title="Дата">
            <div className="grid grid-cols-2 gap-2">
              {DATE_PRESETS.map((p) => {
                const isActive = datePreset === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => {
                      const range = getDateRange(p.key);
                      onApply({ dateFrom: range.from, dateTo: range.to });
                    }}
                    className={chip(isActive)}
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
                onChange={(e) => onApply({ dateFrom: e.target.value })}
                className="h-10 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none focus:ring-1 focus:ring-primary"
              />
              <span className="text-xs text-muted-foreground">—</span>
              <input
                type="date"
                value={values.dateTo}
                onChange={(e) => onApply({ dateTo: e.target.value })}
                className="h-10 flex-1 rounded-md border border-input bg-background px-2 text-sm outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </Section>

          {/* Оператор */}
          <Section title="Оператор">
            <div className="flex flex-wrap gap-2">
              <CheckChip
                active={isMultiFilterActive(values.managerFilter, "__null__")}
                onClick={() => toggleMulti("managerId", "__null__")}
              >
                <span className="italic text-muted-foreground">Не визначено</span>
              </CheckChip>
              {filteredManagers.map((m) => (
                <CheckChip
                  key={m.id}
                  active={isMultiFilterActive(values.managerFilter, m.id)}
                  onClick={() => toggleMulti("managerId", m.id)}
                >
                  {m.fullName}
                </CheckChip>
              ))}
            </div>
          </Section>

          {/* Статус */}
          <Section title="Статус">
            <div className="flex flex-wrap gap-2">
              {STATUS_OPTIONS.map((s) => (
                <CheckChip
                  key={s.value}
                  active={isMultiFilterActive(values.statusFilter, s.value)}
                  onClick={() => toggleMulti("status", s.value)}
                >
                  {s.label}
                </CheckChip>
              ))}
            </div>
          </Section>

          {/* Напрямок */}
          <Section title="Напрямок">
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: "incoming", label: "Вхідний" },
                { value: "outgoing", label: "Вихідний" },
              ].map((d) => {
                const isActive = values.directionFilter === d.value;
                return (
                  <button
                    key={d.value}
                    type="button"
                    onClick={() =>
                      onApply({ direction: isActive ? "" : d.value })
                    }
                    className={chip(isActive)}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </Section>

          {/* Вiдсоток */}
          <Section title="Вiдсоток">
            <div className="grid grid-cols-3 gap-2">
              {SCORE_ZONES.map((z) => {
                const isActive =
                  values.scoreFrom === z.from && values.scoreTo === z.to;
                return (
                  <button
                    key={z.key}
                    type="button"
                    onClick={() =>
                      onApply(
                        isActive
                          ? { scoreFrom: "", scoreTo: "" }
                          : { scoreFrom: z.from, scoreTo: z.to },
                      )
                    }
                    className={chip(isActive)}
                  >
                    {z.emoji} {z.label}
                  </button>
                );
              })}
            </div>
          </Section>

          {/* Сортування */}
          <Section title="Сортування">
            <div className="flex flex-col gap-2">
              {SORT_OPTIONS.map((opt) => {
                const [field, order] = opt.value.split("-");
                const isActive = sortValue === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onApply({ sortBy: field, sortOrder: order })}
                    className={`flex items-center justify-between rounded-md border px-3 py-2.5 text-sm transition-colors ${
                      isActive
                        ? "border-primary bg-primary/10 text-primary"
                        : "hover:bg-muted"
                    }`}
                  >
                    {opt.label}
                    {isActive && <Check className="h-4 w-4" />}
                  </button>
                );
              })}
            </div>
          </Section>
        </div>

        {/* Footer */}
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

function chip(active: boolean): string {
  return `rounded-md border px-3 py-2 text-sm transition-colors ${
    active
      ? "border-primary bg-primary/10 text-primary font-medium"
      : "hover:bg-muted"
  }`;
}
