import { and, eq, sql } from "drizzle-orm";
import { calls, settings, locations } from "@repo/db";
import { db } from "../lib/db.js";
import { RingostatApiClient, type RingostatCall } from "../lib/ringostat.js";
import { env } from "../env.js";
import { MIN_CALL_DURATION, MAX_CALLS_PER_POLL } from "@repo/shared";
import {
  buildSipLocationMap,
  type SipLocationEntry,
} from "./binotel.service.js";

interface RingostatPollingState {
  isEnabled: boolean;
  intervalMinutes: number;
  windowHours: number;
  lastPolledAt: string | null;
  lastError: string | null;
  maxCallsPerPoll: number;
  minCallDuration: number;
}

const SETTINGS_KEY = "ringostat-polling";

// REST `/calls/list` reports outcomes as `disposition` (verified against the
// live API 2026-05-12). Webhooks use a different vocabulary (`status`).
const SUCCESSFUL_DISPOSITIONS = new Set(["ANSWERED", "PROPER"]);

// Mirror Binotel thresholds. Filtered by provider so the two pollers
// cannot starve each other.
const BACKPRESSURE_SLOW_THRESHOLD = 20;
const BACKPRESSURE_SKIP_THRESHOLD = 50;
const BACKPRESSURE_SLOW_LIMIT = 2;

export async function getRingostatPollingState(): Promise<RingostatPollingState> {
  const [row] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, SETTINGS_KEY));

  if (!row) {
    return {
      isEnabled: false,
      intervalMinutes: 5,
      windowHours: 6,
      lastPolledAt: null,
      lastError: null,
      maxCallsPerPoll: MAX_CALLS_PER_POLL,
      minCallDuration: MIN_CALL_DURATION,
    };
  }

  return row.value as RingostatPollingState;
}

export async function updateRingostatPollingState(
  updates: Partial<RingostatPollingState>,
): Promise<void> {
  const current = await getRingostatPollingState();
  const newValue = { ...current, ...updates };

  await db
    .insert(settings)
    .values({ key: SETTINGS_KEY, value: newValue, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: newValue, updatedAt: new Date() },
    });
}

export function createRingostatClient(): RingostatApiClient | null {
  const key = env.RINGOSTAT_API_KEY;
  if (!key) return null;
  return new RingostatApiClient(key, env.RINGOSTAT_PROJECT_ID);
}

export async function pollRingostat(): Promise<{
  newCalls: number;
  skipped: number;
  filtered: number;
  errors: string[];
}> {
  const state = await getRingostatPollingState();
  const client = createRingostatClient();

  if (!client) {
    await updateRingostatPollingState({
      lastError: "Ringostat credentials not configured",
    });
    return {
      newCalls: 0,
      skipped: 0,
      filtered: 0,
      errors: ["No Ringostat credentials"],
    };
  }

  // Per-provider backpressure: count only Ringostat pending so a Binotel
  // backlog (or vice versa) does not pause our intake.
  const [pendingCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(calls)
    .where(and(eq(calls.status, "pending"), eq(calls.provider, "ringostat")));

  const pending = pendingCount?.count ?? 0;

  if (pending > BACKPRESSURE_SKIP_THRESHOLD) {
    const reason = `Backpressure: ${pending} pending Ringostat calls exceeds skip threshold (${BACKPRESSURE_SKIP_THRESHOLD}); poll skipped`;
    console.log(`Ringostat: ${reason}`);
    // Surface the skip in the settings UI so it's not silent — and bump
    // lastPolledAt so the next-poll cadence still progresses (otherwise the
    // worker re-checks every 30s and hammers this code path).
    await updateRingostatPollingState({
      lastPolledAt: new Date().toISOString(),
      lastError: reason,
    });
    return { newCalls: 0, skipped: 0, filtered: 0, errors: [] };
  }

  let effectiveMaxCalls = state.maxCallsPerPoll || MAX_CALLS_PER_POLL;
  if (pending > BACKPRESSURE_SLOW_THRESHOLD) {
    effectiveMaxCalls = BACKPRESSURE_SLOW_LIMIT;
    console.log(
      `Ringostat: backpressure active, ${pending} pending, limiting to ${effectiveMaxCalls} imports`,
    );
  }

  const now = new Date();
  const windowHours = Math.min(state.windowHours || 6, 24);
  const from = new Date(now.getTime() - windowHours * 60 * 60 * 1000);

  let newCalls = 0;
  let skipped = 0;
  let filtered = 0;
  let totalFromRingostat = 0;
  const errors: string[] = [];

  try {
    const ringostatCalls = await client.getCallsForPeriod(from, now);
    totalFromRingostat = ringostatCalls.length;

    console.log(
      `Ringostat poll: window ${from.toISOString()} → ${now.toISOString()}, returned ${ringostatCalls.length} calls`,
    );

    // Oldest first so backpressure cuts at the newest end, not the oldest.
    ringostatCalls.sort((a, b) => {
      const ta = a.calldate ? Date.parse(a.calldate) : 0;
      const tb = b.calldate ? Date.parse(b.calldate) : 0;
      return ta - tb;
    });

    const sipLocationMap = await buildSipLocationMap("ringostat");
    const minDuration = state.minCallDuration ?? MIN_CALL_DURATION;

    for (const ringCall of ringostatCalls) {
      if (newCalls >= effectiveMaxCalls) {
        skipped += ringostatCalls.length - ringostatCalls.indexOf(ringCall);
        break;
      }

      try {
        const result = await processRingostatCall(
          ringCall,
          sipLocationMap,
          minDuration,
        );
        if (result === "imported") newCalls++;
        else if (result === "duplicate") skipped++;
        else if (result === "filtered") filtered++;
      } catch (err) {
        errors.push(
          `Call ${ringCall.uniqueid}: ${err instanceof Error ? err.message : "Unknown error"}`,
        );
      }
    }

    await updateRingostatPollingState({
      lastPolledAt: now.toISOString(),
      lastError: errors.length > 0 ? errors.join("; ") : null,
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unknown polling error";
    await updateRingostatPollingState({ lastError: errMsg });
    errors.push(errMsg);
  }

  console.log(
    `Ringostat poll complete: ${totalFromRingostat} from API, ${newCalls} new, ${skipped} duplicates, ${filtered} filtered, ${errors.length} errors`,
  );

  return { newCalls, skipped, filtered, errors };
}

type ProcessResult = "imported" | "duplicate" | "filtered";

async function processRingostatCall(
  ringCall: RingostatCall,
  sipLocationMap: Map<string, SipLocationEntry>,
  minCallDuration: number,
): Promise<ProcessResult> {
  // Filter to actually-completed conversations only.
  const disposition = (ringCall.disposition ?? "").toUpperCase();
  if (!SUCCESSFUL_DISPOSITIONS.has(disposition)) return "filtered";

  const duration = ringCall.billsec ?? 0;
  if (duration < minCallDuration) return "filtered";

  // SIP extension to location/manager. employee_number is the canonical
  // extension; Ringostat returns it as an integer (e.g. 103) or -1 when
  // the call had no internal endpoint.
  const extRaw = ringCall.employee_number;
  const extension =
    extRaw == null || extRaw === -1 || extRaw === "-1"
      ? null
      : String(extRaw);
  const sipEntry = extension ? (sipLocationMap.get(extension) ?? null) : null;
  const locationId = sipEntry?.locationId ?? null;
  const managerId = sipEntry?.managerId ?? null;

  // Verification-only: warn when Ringostat's department label disagrees with
  // our location.isCallCenter routing. Does not change behaviour.
  if (locationId && ringCall.department) {
    const isCallCenterDept = /call.?center/i.test(ringCall.department);
    const locRow = await db
      .select({ isCallCenter: locations.isCallCenter })
      .from(locations)
      .where(eq(locations.id, locationId));
    const loc = locRow[0];
    if (loc && isCallCenterDept !== loc.isCallCenter) {
      console.warn(
        `Ringostat: department "${ringCall.department}" disagrees with location.isCallCenter=${loc.isCallCenter} for call ${ringCall.uniqueid}`,
      );
    }
  }

  // Direction comes from REST `call_type` ("in" | "out").
  const direction: "incoming" | "outgoing" =
    ringCall.call_type === "out" ? "outgoing" : "incoming";

  // External number. For outgoing the `dst` column holds the dialled
  // external number; for incoming the `caller` column does. Strip the
  // "name <ext>" wrapper Ringostat sometimes prepends to caller.
  const externalNumber = extractExternalNumber(ringCall, direction);

  // `calldate` is an ISO string with TZ offset, e.g. "2026-05-11T10:35:48+0300".
  // Date.parse handles it directly.
  const createdAt = ringCall.calldate
    ? new Date(ringCall.calldate)
    : new Date();

  const recordUrl = ringCall.recording ?? null;

  const result = await db
    .insert(calls)
    .values({
      provider: "ringostat",
      ringostatCallId: ringCall.uniqueid,
      managerId,
      locationId,
      externalNumber,
      direction,
      durationSeconds: duration,
      status: "pending",
      createdAt,
      ringostatMetadata: {
        ...(ringCall as unknown as Record<string, unknown>),
        recordUrl,
      },
    })
    .onConflictDoNothing({ target: calls.ringostatCallId })
    .returning({ id: calls.id });

  return result.length > 0 ? "imported" : "duplicate";
}

/**
 * Pull a clean external phone number out of a Ringostat row.
 *
 * - Outgoing: `dst` is the dialled number; `caller` is the internal endpoint
 *   wrapped as `"krainamriyfun_bohatyrets_rspmob" <…>` — useless to us here.
 * - Incoming: `caller` is the external number; `dst` is the internal endpoint.
 *
 * Numbers come through as plain digits; the `"name" <ext>` form only
 * appears when an internal endpoint is on that side of the call.
 */
function extractExternalNumber(
  ringCall: RingostatCall,
  direction: "incoming" | "outgoing",
): string | null {
  const raw =
    (direction === "outgoing" ? ringCall.dst : ringCall.caller) ?? null;
  if (!raw) return null;
  // Reject wrapped internal-endpoint placeholders.
  if (raw.startsWith("\"") || raw.includes("<")) return null;
  // Sometimes a leading digit-string is followed by something else — keep digits.
  const digits = raw.replace(/[^\d+]/g, "");
  return digits || null;
}
