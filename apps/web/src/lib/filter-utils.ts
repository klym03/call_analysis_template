/**
 * Shared filter helpers for URL-persisted filter pills.
 * Used by /calls and /overview (unified dashboard).
 */
import { useEffect } from "react";

// ─────────────── Date helpers ───────────────

/**
 * "YYYY-MM-DD" in the browser's local timezone.
 * Using toISOString() here would silently shift the day for users west of UTC
 * (and especially around midnight in any TZ), so we format from local fields.
 */
export function toISODate(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function todayStr(): string {
  return toISODate(new Date());
}

export function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toISODate(d);
}

/**
 * Convert a "YYYY-MM-DD" date filter into a full ISO timestamp the API can
 * compare against `createdAt` (which is a UTC instant). The user wrote "27-04"
 * meaning "the calendar day 27 April in MY timezone" — so 00:00:00 of that
 * day in the browser's TZ becomes the lower bound.
 */
export function dateFromToApi(dateFromStr: string): string {
  if (!dateFromStr) return "";
  // new Date("YYYY-MM-DDTHH:mm:ss") with no Z = local time
  return new Date(`${dateFromStr}T00:00:00`).toISOString();
}

/** End-of-day in the browser's TZ. Inclusive upper bound. */
export function dateToToApi(dateToStr: string): string {
  if (!dateToStr) return "";
  return new Date(`${dateToStr}T23:59:59.999`).toISOString();
}

// ─────────────── Date presets ───────────────

export const DATE_PRESETS = [
  { key: "today", label: "Сьогодні" },
  { key: "yesterday", label: "Вчора" },
  { key: "week", label: "7 днiв" },
  { key: "month", label: "30 днiв" },
  { key: "prev-month", label: "Мин. місяць" },
  { key: "all", label: "Увесь час" },
] as const;

export type DatePresetKey = (typeof DATE_PRESETS)[number]["key"];

export function getDateRange(preset: string): { from: string; to: string } {
  const today = new Date();
  switch (preset) {
    case "today":
      return { from: todayStr(), to: todayStr() };
    case "yesterday":
      return { from: daysAgo(1), to: daysAgo(1) };
    case "week": {
      // Last 7 days inclusive (rolling window)
      return { from: daysAgo(6), to: todayStr() };
    }
    case "month": {
      // Last 30 days inclusive (rolling window)
      return { from: daysAgo(29), to: todayStr() };
    }
    case "prev-month": {
      const firstPrev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const lastPrev = new Date(today.getFullYear(), today.getMonth(), 0);
      return { from: toISODate(firstPrev), to: toISODate(lastPrev) };
    }
    case "all":
      return { from: "", to: "" };
    default:
      return { from: "", to: "" };
  }
}

/** Match a (from, to) date pair back to a preset key. Returns "custom" if no match. */
export function matchDatePreset(from: string, to: string): string | null {
  if (!from && !to) return "all";
  for (const opt of DATE_PRESETS) {
    if (opt.key === "all") continue;
    const range = getDateRange(opt.key);
    if (range.from === from && range.to === to) return opt.key;
  }
  return "custom";
}

// ─────────────── Multi-select CSV helpers ───────────────

/** Split a CSV param into a non-empty value list. */
export function getMultiFilterValues(param: string): string[] {
  if (!param) return [];
  return param.split(",").filter(Boolean);
}

export function isMultiFilterActive(param: string, value: string): boolean {
  return getMultiFilterValues(param).includes(value);
}

/** Toggle a value in a CSV param. Adds if missing, removes if present. Returns new CSV string. */
export function toggleMultiFilterValue(param: string, value: string): string {
  const values = getMultiFilterValues(param);
  const idx = values.indexOf(value);
  if (idx >= 0) {
    values.splice(idx, 1);
  } else {
    values.push(value);
  }
  return values.join(",");
}

/** Build a pill label: "Локацiя" / "Оболонь" (single) / "Локацiя (3)" (multi). */
export function getMultiFilterLabel(
  defaultLabel: string,
  param: string,
  allOptions: Array<{ value: string; label: string }>,
): string {
  const values = getMultiFilterValues(param);
  if (values.length === 0) return defaultLabel;
  if (values.length === 1) {
    const opt = allOptions.find((o) => o.value === values[0]);
    return opt?.label ?? defaultLabel;
  }
  return `${defaultLabel} (${values.length})`;
}

// ─────────────── Hooks ───────────────

/** Close callback fires when user clicks outside the ref'd element. */
export function useClickOutside(
  ref: React.RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [ref, onClose]);
}
