import { z } from "zod";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { calls, settings, users } from "@repo/db";
import { db } from "../lib/db.js";
import { BinotelApiClient, type BinotelCall } from "../lib/binotel.js";
import { env } from "../env.js";
import { MIN_CALL_DURATION, MAX_CALLS_PER_POLL } from "@repo/shared";

interface PollingState {
  isEnabled: boolean;
  intervalMinutes: number;
  windowHours: number;
  lastPolledAt: string | null;
  lastError: string | null;
  maxCallsPerPoll: number;
  minCallDuration: number;
}

export async function getPollingState(): Promise<PollingState> {
  const [row] = await db
    .select()
    .from(settings)
    .where(eq(settings.key, "polling"));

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

  return row.value as PollingState;
}

export async function updatePollingState(
  updates: Partial<PollingState>
): Promise<void> {
  const current = await getPollingState();
  const newValue = { ...current, ...updates };

  await db
    .insert(settings)
    .values({ key: "polling", value: newValue, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value: newValue, updatedAt: new Date() },
    });
}

function createBinotelClient(): BinotelApiClient | null {
  const key = env.BINOTEL_KEY;
  const secret = env.BINOTEL_SECRET;

  if (!key || !secret) return null;
  return new BinotelApiClient(key, secret);
}

const BACKPRESSURE_SLOW_THRESHOLD = 20;
const BACKPRESSURE_SKIP_THRESHOLD = 50;
const BACKPRESSURE_SLOW_LIMIT = 2;

export async function poll(): Promise<{
  newCalls: number;
  skipped: number;
  filtered: number;
  errors: string[];
}> {
  const state = await getPollingState();
  const client = createBinotelClient();

  if (!client) {
    await updatePollingState({ lastError: "Binotel credentials not configured" });
    return { newCalls: 0, skipped: 0, filtered: 0, errors: ["No Binotel credentials"] };
  }

  // Tiered backpressure based on pending call count.
  const [pendingCount] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(calls)
    .where(eq(calls.status, "pending"));

  const pending = pendingCount?.count ?? 0;

  if (pending > BACKPRESSURE_SKIP_THRESHOLD) {
    const reason = `Backpressure: ${pending} pending Binotel calls exceeds skip threshold (${BACKPRESSURE_SKIP_THRESHOLD}); poll skipped`;
    console.log(reason);
    // Surface in UI + advance lastPolledAt so the next-poll cadence keeps
    // moving (otherwise the worker re-checks every 30s and re-hits this
    // path immediately).
    await updatePollingState({
      lastPolledAt: new Date().toISOString(),
      lastError: reason,
    });
    return { newCalls: 0, skipped: 0, filtered: 0, errors: [] };
  }

  let effectiveMaxCalls = state.maxCallsPerPoll || MAX_CALLS_PER_POLL;
  if (pending > BACKPRESSURE_SLOW_THRESHOLD) {
    effectiveMaxCalls = BACKPRESSURE_SLOW_LIMIT;
    console.log(
      `Backpressure active: ${pending} pending calls, limiting to ${effectiveMaxCalls} imports`
    );
  }

  const now = Math.floor(Date.now() / 1000);
  // Always look back N hours — duplicates are protected by binotelCallId unique index
  const windowHours = Math.min(state.windowHours || 6, 24);
  const startTime = now - windowHours * 60 * 60;

  let newCalls = 0;
  let skipped = 0;
  let filtered = 0;
  let totalFromBinotel = 0;
  const errors: string[] = [];

  try {
    const binotelCalls = await client.getCallsForPeriod(startTime, now);
    totalFromBinotel = binotelCalls.length;

    console.log(
      `Poll: window ${new Date(startTime * 1000).toISOString()} → ${new Date(now * 1000).toISOString()}, ` +
      `Binotel returned ${binotelCalls.length} calls`
    );

    // Sort by startTime ascending so oldest calls are processed first
    binotelCalls.sort((a, b) => a.startTime - b.startTime);

    // Pre-load SIP → operator mappings
    const sipMap = await buildSipOperatorMap();

    const minDuration = state.minCallDuration ?? MIN_CALL_DURATION;

    // Process all calls from Binotel — duplicates are cheap (ON CONFLICT DO NOTHING)
    // Stop importing new calls when we hit the limit (backpressure)
    for (const binotelCall of binotelCalls) {
      if (newCalls >= effectiveMaxCalls) {
        skipped += binotelCalls.length - binotelCalls.indexOf(binotelCall);
        break;
      }

      try {
        const result = await processCall(binotelCall, client, sipMap, minDuration);
        if (result === "imported") {
          newCalls++;
        } else if (result === "duplicate") {
          skipped++;
        } else if (result === "filtered") {
          filtered++;
        }
      } catch (err) {
        errors.push(
          `Call ${binotelCall.generalCallID}: ${err instanceof Error ? err.message : "Unknown error"}`
        );
      }
    }

    await updatePollingState({
      lastPolledAt: new Date(now * 1000).toISOString(),
      lastError: errors.length > 0 ? errors.join("; ") : null,
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Unknown polling error";
    await updatePollingState({ lastError: errMsg });
    errors.push(errMsg);
  }

  console.log(
    `Poll complete: ${totalFromBinotel} from Binotel, ${newCalls} new, ${skipped} duplicates, ${filtered} filtered, ${errors.length} errors`
  );

  return { newCalls, skipped, filtered, errors };
}

type ProcessCallResult = "imported" | "duplicate" | "filtered";

async function processCall(
  binotelCall: BinotelCall,
  client: BinotelApiClient,
  sipMap: Map<string, string>,
  minCallDuration: number
): Promise<ProcessCallResult> {
  // Skip unanswered calls
  if (binotelCall.disposition !== "ANSWER") {
    return "filtered";
  }

  // Skip very short calls
  const duration = binotelCall.billsec || 0;
  if (duration < minCallDuration) {
    return "filtered";
  }

  // Get audio record URL
  const recordUrl = await client.getCallRecordUrl(
    binotelCall.generalCallID
  );

  // Resolve the operator who answered from the internal extension.
  const managerId = binotelCall.internalNumber
    ? sipMap.get(binotelCall.internalNumber) ?? null
    : null;

  // Insert call (ON CONFLICT skip duplicates)
  const result = await db
    .insert(calls)
    .values({
      binotelCallId: binotelCall.generalCallID,
      managerId,
      externalNumber: binotelCall.externalNumber,
      direction: binotelCall.callType === 0 ? "incoming" : "outgoing",
      durationSeconds: duration,
      status: "pending",
      createdAt: new Date(binotelCall.startTime * 1000),
      binotelMetadata: {
        ...(binotelCall as unknown as Record<string, unknown>),
        recordUrl: recordUrl,
      },
    })
    .onConflictDoNothing({ target: calls.binotelCallId })
    .returning({ id: calls.id });

  return result.length > 0 ? "imported" : "duplicate";
}

/**
 * Build a map from SIP number (Binotel internal extension) → operator user id,
 * over all active users that have a `sipNumber` set. Used to attribute a call
 * to the operator who answered.
 */
export async function buildSipOperatorMap(): Promise<Map<string, string>> {
  const rows = await db
    .select({ sipNumber: users.sipNumber, userId: users.id })
    .from(users)
    .where(and(isNotNull(users.sipNumber), eq(users.isActive, true)));

  const map = new Map<string, string>();
  for (const row of rows) {
    if (row.sipNumber) map.set(row.sipNumber, row.userId);
  }
  return map;
}

// ── Webhook ingestion (Binotel "API CALL COMPLETED") ──

const webhookPayloadSchema = z.object({
  generalCallID: z.string().min(1),
  callType: z.coerce.number().optional(),
  startTime: z.coerce.number().optional(),
  disposition: z.string().optional(),
  externalNumber: z.string().optional(),
  internalNumber: z.string().optional(),
  billsec: z.coerce.number().optional(),
});

export type IngestResult = "imported" | "duplicate" | "filtered" | "invalid";

/**
 * Ingest a completed-call webhook payload (the x-www-form-urlencoded fields
 * Binotel POSTs on its "CALL COMPLETED" method). Inserts a `pending` call;
 * the queue processor then fetches the recording (by generalCallID),
 * transcribes, classifies and scores it.
 *
 * The recording URL is intentionally NOT fetched here so the webhook can
 * acknowledge with {"status":"success"} immediately. Duplicates are ignored
 * via the unique binotel_call_id index, so re-delivered webhooks are safe.
 */
export async function ingestCompletedCall(
  raw: Record<string, string>,
): Promise<{ result: IngestResult; reason?: string }> {
  const parsed = webhookPayloadSchema.safeParse(raw);
  if (!parsed.success) {
    return { result: "invalid", reason: parsed.error.issues[0]?.message };
  }
  const call = parsed.data;

  // Only answered calls above the minimum duration are worth analysing.
  if (call.disposition && call.disposition !== "ANSWER") {
    return { result: "filtered", reason: `disposition=${call.disposition}` };
  }
  const duration = call.billsec ?? 0;
  if (duration < MIN_CALL_DURATION) {
    return { result: "filtered", reason: `duration ${duration}s < ${MIN_CALL_DURATION}s` };
  }

  // Resolve the operator who answered from the internal extension.
  let managerId: string | null = null;
  if (call.internalNumber) {
    const sipMap = await buildSipOperatorMap();
    managerId = sipMap.get(call.internalNumber) ?? null;
  }

  const createdAt = call.startTime ? new Date(call.startTime * 1000) : new Date();

  const inserted = await db
    .insert(calls)
    .values({
      binotelCallId: call.generalCallID,
      managerId,
      externalNumber: call.externalNumber ?? null,
      direction:
        call.callType === undefined ? null : call.callType === 0 ? "incoming" : "outgoing",
      durationSeconds: duration,
      status: "pending",
      createdAt,
      binotelMetadata: { ...raw },
    })
    .onConflictDoNothing({ target: calls.binotelCallId })
    .returning({ id: calls.id });

  return { result: inserted.length > 0 ? "imported" : "duplicate" };
}
