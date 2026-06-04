"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  SlidersHorizontal,
  Users,
  X,
  Check,
  Sparkles,
  Pin,
  PinOff,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { OverviewFilterSheet } from "./overview-filter-sheet";
import {
  DATE_PRESETS,
  getDateRange,
  getMultiFilterValues,
  matchDatePreset,
  toggleMultiFilterValue,
  useClickOutside,
} from "@/lib/filter-utils";
import {
  loadDefaultPeriod,
  saveDefaultPeriod,
  type SavedDefaultPeriod,
} from "@/lib/default-period";

// ─────────────── Types ───────────────

export interface ScopeFilterValues {
  dateFrom: string;
  dateTo: string;
  /** CSV string */
  managerIds: string;
  compareWithPrevious: boolean;
}

interface ManagerOption {
  id: string;
  fullName: string;
}

interface ScopeBarProps {
  values: ScopeFilterValues;
  managers: ManagerOption[];
  onFiltersChange: (updates: Partial<ScopeFilterValues>) => void;
  onReset: () => void;
  /** AI summary trigger — rendered inline on the right so it sits at filter level. */
  summaryActive?: boolean;
  onRequestSummary?: () => void;
}

// ─────────────── Component ───────────────

export function ScopeBar({
  values,
  managers,
  onFiltersChange,
  onReset,
  summaryActive = false,
  onRequestSummary,
}: ScopeBarProps) {
  const {
    dateFrom,
    dateTo,
    managerIds,
    compareWithPrevious,
  } = values;

  const [openControl, setOpenControl] = useState<null | "period" | "scope">(null);
  const [scopeSearch, setScopeSearch] = useState("");
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);

  useClickOutside(barRef, () => {
    setOpenControl(null);
    setScopeSearch("");
  });

  const toggleControl = useCallback((which: "period" | "scope") => {
    setOpenControl((prev) => (prev === which ? null : which));
    setScopeSearch("");
  }, []);

  const toggleMulti = useCallback(
    (key: "managerIds", value: string) => {
      const current = values[key];
      const next = toggleMultiFilterValue(current, value);
      onFiltersChange({ [key]: next });
    },
    [values, onFiltersChange],
  );

  // ── Period label ──
  const datePreset = useMemo(() => matchDatePreset(dateFrom, dateTo), [dateFrom, dateTo]);
  const periodLabel = useMemo(() => {
    if (!dateFrom && !dateTo) return "Увесь час";
    if (datePreset && datePreset !== "custom") {
      return DATE_PRESETS.find((p) => p.key === datePreset)?.label ?? "Період";
    }
    return `${dateFrom || "..."} — ${dateTo || "..."}`;
  }, [dateFrom, dateTo, datePreset]);

  // ── Scope summary ──
  const selectedManagerIds = useMemo(
    () => getMultiFilterValues(managerIds),
    [managerIds],
  );

  const scopeLabel = useMemo(() => {
    const mgrCount = selectedManagerIds.length;
    if (mgrCount === 0) return "Усі оператори";
    if (mgrCount === 1) {
      const mgr = managers.find((m) => m.id === selectedManagerIds[0]);
      if (mgr) return mgr.fullName;
    }
    return `${mgrCount} операторiв`;
  }, [selectedManagerIds, managers]);

  // ── Managers filter ──
  const filteredManagers = useMemo(() => {
    if (!scopeSearch) return managers;
    const q = scopeSearch.toLowerCase();
    return managers.filter((m) => m.fullName.toLowerCase().includes(q));
  }, [managers, scopeSearch]);

  const mobileActiveCount =
    (dateFrom || dateTo ? 1 : 0) +
    selectedManagerIds.length;

  return (
    <div ref={barRef} className="space-y-3">
      {/* ── Mobile bar: single Filters button + AI ── */}
      <div className="flex items-center gap-2 md:hidden">
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="flex h-10 flex-1 items-center justify-between gap-2 rounded-lg border bg-background px-3 text-sm shadow-sm hover:bg-muted"
        >
          <span className="flex items-center gap-2 truncate">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
            <span className="truncate font-medium">
              {periodLabel}
              {mobileActiveCount > 0 && ` · ${scopeLabel}`}
            </span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
        </button>
        {onRequestSummary && (
          <button
            type="button"
            onClick={onRequestSummary}
            disabled={summaryActive}
            className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium shadow-sm transition-colors ${
              summaryActive
                ? "border-primary/30 bg-primary/10 text-primary"
                : "border-primary/40 bg-primary text-primary-foreground hover:bg-primary/90"
            }`}
            aria-label="AI-висновок"
          >
            <Sparkles className="h-4 w-4" />
            <span>AI</span>
          </button>
        )}
      </div>

      <OverviewFilterSheet
        open={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        values={values}
        managers={managers}
        onChange={onFiltersChange}
        onReset={() => {
          onReset();
          setMobileSheetOpen(false);
        }}
      />

      {/* ── Desktop bar (hidden on mobile) ── */}
      <div className="hidden flex-wrap items-center gap-2 md:flex">
        {/* Period dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleControl("period")}
            className={controlClass(true, openControl === "period")}
          >
            <CalendarDays className="h-4 w-4" />
            <span className="font-medium">{periodLabel}</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </button>
          {openControl === "period" && (
            <PeriodPanel
              dateFrom={dateFrom}
              dateTo={dateTo}
              preset={datePreset}
              onSelect={(from, to) => {
                onFiltersChange({ dateFrom: from, dateTo: to });
                setOpenControl(null);
              }}
              onClear={() => {
                onFiltersChange({ dateFrom: "", dateTo: "" });
              }}
              onChangeCustom={(from, to) =>
                onFiltersChange({ dateFrom: from, dateTo: to })
              }
            />
          )}
        </div>

        {/* Scope dropdown (Single mode only — Compare is its own button) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleControl("scope")}
            className={controlClass(
              selectedManagerIds.length > 0,
              openControl === "scope",
            )}
          >
            <Users className="h-4 w-4" />
            <span className="font-medium">{scopeLabel}</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-60" />
          </button>
          {openControl === "scope" && (
            <ScopePanel
              managers={filteredManagers}
              selectedManagerIds={selectedManagerIds}
              search={scopeSearch}
              onSearchChange={setScopeSearch}
              onToggleManager={(id) => toggleMulti("managerIds", id)}
            />
          )}
        </div>


        {/* Right side — spacer + actions */}
        <div className="ml-auto flex items-center gap-3">
          {(selectedManagerIds.length > 0 ||
            compareWithPrevious) && (
            <button
              type="button"
              onClick={onReset}
              className="text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer flex items-center gap-1"
            >
              <X className="h-3 w-3" />
              Скинути
            </button>
          )}

          {onRequestSummary && (
            <Tooltip delayDuration={250}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={onRequestSummary}
                  disabled={summaryActive}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all shadow-sm ${
                    summaryActive
                      ? "border-primary/30 bg-primary/10 text-primary cursor-not-allowed"
                      : "border-primary/40 bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-md cursor-pointer"
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">AI-висновок</span>
                  <span className="sm:hidden">AI</span>
                </button>
              </TooltipTrigger>
              <TooltipContent
                side="bottom"
                sideOffset={6}
                className="max-w-[260px] bg-popover text-popover-foreground border"
              >
                <p className="font-medium mb-1">Короткий AI-аналiз</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  AI проаналiзує обраний перiод: головну динамiку, лiдера, слабку зону. ~5 секунд.
                </p>
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────── Helpers ───────────────

function controlClass(active: boolean, open: boolean): string {
  return [
    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors cursor-pointer shadow-sm",
    open
      ? "bg-muted border-primary/60 text-foreground"
      : active
        ? "bg-primary/5 border-primary/40 text-primary hover:bg-primary/10"
        : "bg-background border-border text-foreground hover:bg-muted",
  ].join(" ");
}

// ─────────────── Period panel ───────────────

function PeriodPanel({
  dateFrom,
  dateTo,
  preset,
  onSelect,
  onClear,
  onChangeCustom,
}: {
  dateFrom: string;
  dateTo: string;
  preset: string | null;
  onSelect: (from: string, to: string) => void;
  onClear: () => void;
  onChangeCustom: (from: string, to: string) => void;
}) {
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

  return (
    <div className="absolute left-0 top-full mt-1.5 z-50 max-h-[70vh] w-[calc(100vw-2rem)] min-w-[240px] overflow-y-auto rounded-lg border bg-white p-2 shadow-lg sm:w-auto">
      {DATE_PRESETS.map((p) => {
        const isActive = preset === p.key;
        const isPinnedHere = pinned?.kind === "preset" && pinned.preset === p.key;
        return (
          <button
            key={p.key}
            type="button"
            onClick={() => {
              const range = getDateRange(p.key);
              onSelect(range.from, range.to);
            }}
            className={`flex w-full items-center justify-between rounded-md px-3 py-1.5 text-sm cursor-pointer ${
              isActive ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted"
            }`}
          >
            <span className="flex items-center gap-1.5">
              {p.label}
              {isPinnedHere && <Pin className="h-3 w-3 text-primary/60" />}
            </span>
            {isActive && <Check className="h-3.5 w-3.5" />}
          </button>
        );
      })}
      <div className="border-t mt-1 pt-2">
        <div className="text-xs text-muted-foreground mb-1.5 px-1">Довiльний перiод</div>
        <div className="flex items-center gap-2 px-1">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => onChangeCustom(e.target.value, dateTo)}
            className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
          />
          <span className="text-xs text-muted-foreground">—</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => onChangeCustom(dateFrom, e.target.value)}
            className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        {(dateFrom || dateTo) && (
          <button
            type="button"
            onClick={onClear}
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
  );
}

// ─────────────── Scope panel ───────────────

function ScopePanel({
  managers,
  selectedManagerIds,
  search,
  onSearchChange,
  onToggleManager,
}: {
  managers: ManagerOption[];
  selectedManagerIds: string[];
  search: string;
  onSearchChange: (v: string) => void;
  onToggleManager: (id: string) => void;
}) {
  return (
    <div className="absolute left-0 top-full mt-1.5 z-50 w-[calc(100vw-2rem)] rounded-lg border bg-white shadow-lg sm:min-w-[340px] sm:max-w-[380px]">
      {/* Search */}
      <div className="p-2 border-b">
        <input
          type="text"
          placeholder="Пошук оператора..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
          autoFocus
        />
      </div>

      {/* Body */}
      <div className="max-h-[300px] overflow-y-auto p-2">
        {managers.map((m) => (
          <PickItem
            key={m.id}
            label={m.fullName}
            active={selectedManagerIds.includes(m.id)}
            onClick={() => onToggleManager(m.id)}
          />
        ))}
        {managers.length === 0 && (
          <div className="px-2 py-2 text-xs text-muted-foreground">Немає операторiв</div>
        )}
      </div>
    </div>
  );
}

function PickItem({
  label,
  badge,
  active,
  onClick,
}: {
  label: string;
  badge?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors cursor-pointer ${
        active ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted"
      }`}
    >
      <div
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
          active
            ? "border-primary bg-primary text-primary-foreground"
            : "border-muted-foreground/30"
        }`}
      >
        {active && <Check className="h-3 w-3" />}
      </div>
      <span className="flex-1 truncate text-left">{label}</span>
      {badge && (
        <Badge variant="secondary" className="h-5 px-1.5 text-[10px] font-medium">
          {badge}
        </Badge>
      )}
    </button>
  );
}

