"use client";

/**
 * Per-browser "sticky" default period for the overview dashboard.
 *
 * The overview defaults to "Сьогодні" on a cold visit. Users who live in a
 * different lens ("30 днів", "Увесь час") want that lens to come back after
 * reload — without us writing it into every URL. We persist a tiny preference
 * in localStorage and apply it once on mount when no period params are in the
 * URL.
 *
 * Stored shape:
 *   - `preset` is a DatePresetKey when the user pinned a rolling preset
 *     (e.g. "month") — recomputed every load so "30 днів" stays accurate.
 *   - `from`/`to` are populated only for explicit custom ranges.
 *   - `null` (no entry) means "fall back to today" (existing behaviour).
 */

export type SavedDefaultPeriod =
  | { kind: "preset"; preset: string }
  | { kind: "custom"; from: string; to: string };

const KEY = "overview:default-period";

export function loadDefaultPeriod(): SavedDefaultPeriod | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDefaultPeriod>;
    if (parsed.kind === "preset" && typeof parsed.preset === "string") {
      return { kind: "preset", preset: parsed.preset };
    }
    if (
      parsed.kind === "custom" &&
      typeof parsed.from === "string" &&
      typeof parsed.to === "string"
    ) {
      return { kind: "custom", from: parsed.from, to: parsed.to };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveDefaultPeriod(value: SavedDefaultPeriod | null): void {
  if (typeof window === "undefined") return;
  if (value == null) window.localStorage.removeItem(KEY);
  else window.localStorage.setItem(KEY, JSON.stringify(value));
}
