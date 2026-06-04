"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, Check, ChevronDown, Pin, PinOff } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DATE_PRESETS,
  getDateRange,
  matchDatePreset,
  useClickOutside,
} from "@/lib/filter-utils";
import {
  loadDefaultPeriod,
  saveDefaultPeriod,
  type SavedDefaultPeriod,
} from "@/lib/default-period";

interface PeriodPickerProps {
  dateFrom: string;
  dateTo: string;
  onChange: (from: string, to: string) => void;
}

/**
 * Standalone Period dropdown — same visual as the one inside ScopeBar but usable
 * as an independent control (e.g. on manager detail view where the full scope
 * bar is hidden).
 */
export function PeriodPicker({ dateFrom, dateTo, onChange }: PeriodPickerProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));

  const preset = useMemo(() => matchDatePreset(dateFrom, dateTo), [dateFrom, dateTo]);

  // Pinned default — read once on mount, refresh after toggling to keep the
  // 📌 indicator in sync with localStorage.
  const [pinned, setPinned] = useState<SavedDefaultPeriod | null>(null);
  useEffect(() => {
    setPinned(loadDefaultPeriod());
  }, []);

  const isPinnedNow =
    pinned != null &&
    ((pinned.kind === "preset" && preset === pinned.preset) ||
      (pinned.kind === "custom" &&
        pinned.from === dateFrom &&
        pinned.to === dateTo));

  const togglePin = () => {
    if (isPinnedNow) {
      saveDefaultPeriod(null);
      setPinned(null);
      return;
    }
    const next: SavedDefaultPeriod =
      preset && preset !== "custom"
        ? { kind: "preset", preset }
        : { kind: "custom", from: dateFrom, to: dateTo };
    saveDefaultPeriod(next);
    setPinned(next);
  };

  const label = useMemo(() => {
    if (!dateFrom && !dateTo) return "Увесь час";
    if (preset && preset !== "custom") {
      return DATE_PRESETS.find((p) => p.key === preset)?.label ?? "Перiод";
    }
    return `${dateFrom || "..."} — ${dateTo || "..."}`;
  }, [dateFrom, dateTo, preset]);

  const isActive = Boolean(dateFrom || dateTo);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer shadow-sm",
          open
            ? "bg-muted border-primary/60"
            : isActive
              ? "bg-primary/5 border-primary/40 text-primary hover:bg-primary/10"
              : "bg-background border-border hover:bg-muted",
        )}
      >
        <CalendarDays className="h-3.5 w-3.5" />
        <span className="font-medium">{label}</span>
        <ChevronDown className="h-3 w-3 opacity-60" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1.5 z-50 max-h-[70vh] w-[calc(100vw-2rem)] min-w-[240px] overflow-y-auto rounded-lg border bg-white p-2 shadow-lg sm:w-auto">
          {DATE_PRESETS.map((p) => {
            const isPresetActive = preset === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  const range = getDateRange(p.key);
                  onChange(range.from, range.to);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-3 py-1.5 text-sm cursor-pointer",
                  isPresetActive
                    ? "bg-primary/10 text-primary font-medium"
                    : "hover:bg-muted",
                )}
              >
                {p.label}
                {isPresetActive && <Check className="h-3.5 w-3.5" />}
              </button>
            );
          })}
          <div className="border-t mt-1 pt-2">
            <div className="text-xs text-muted-foreground mb-1.5 px-1">Довiльний перiод</div>
            <div className="flex items-center gap-2 px-1">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => onChange(e.target.value, dateTo)}
                className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
              />
              <span className="text-xs text-muted-foreground">—</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => onChange(dateFrom, e.target.value)}
                className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  onChange("", "");
                  setOpen(false);
                }}
                className="mt-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer px-1"
              >
                Очистити перiод
              </button>
            )}
          </div>
          <div className="border-t mt-2 pt-2">
            <button
              type="button"
              onClick={togglePin}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
            >
              {isPinnedNow ? (
                <>
                  <PinOff className="h-3.5 w-3.5" />
                  Скинути дефолтний період
                </>
              ) : (
                <>
                  <Pin className="h-3.5 w-3.5" />
                  Зробити цей період дефолтним
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
