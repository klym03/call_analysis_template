import { eq, and, lt, sql } from "drizzle-orm";
import { calls } from "@repo/db";
import { db } from "../lib/db.js";
import { transcribeCall } from "../services/transcription.service.js";
import { identifySpeakers } from "../services/classification.service.js";
import { analyzeCall } from "../services/analysis.service.js";
import { identifyManager } from "../services/manager-identification.service.js";
import { buildSipOperatorMap } from "../services/binotel.service.js";
import { remapSpeakers } from "../lib/transcription/speaker-map.js";
import { MAX_RETRY_COUNT } from "@repo/shared";

const POLL_INTERVAL_MS = 5_000; // Check for work every 5s
const BACKOFF_MAX_MS = 30_000; // Max backoff when idle
let isRunning = false;
let currentInterval = POLL_INTERVAL_MS;

const STUCK_RESET_INTERVAL_MS = 5 * 60 * 1000; // Reset stuck jobs every 5 minutes

export async function startQueueProcessor(): Promise<void> {
  if (isRunning) return;
  isRunning = true;
  console.log("Queue processor started");

  // On startup, reset any stuck "processing" jobs
  await resetStuckJobs();
  let lastResetTime = Date.now();

  while (isRunning) {
    try {
      // Periodically reset stuck jobs (not only on startup)
      if (Date.now() - lastResetTime > STUCK_RESET_INTERVAL_MS) {
        await resetStuckJobs();
        lastResetTime = Date.now();
      }

      const processed = await processNextCall();
      if (processed) {
        currentInterval = POLL_INTERVAL_MS; // Reset backoff on work found
      } else {
        // Exponential backoff when idle
        currentInterval = Math.min(currentInterval * 1.5, BACKOFF_MAX_MS);
      }
    } catch (err) {
      console.error("Queue processor error:", err);
      currentInterval = BACKOFF_MAX_MS;
    }

    await sleep(currentInterval);
  }
}

export function stopQueueProcessor(): void {
  isRunning = false;
  console.log("Queue processor stopped");
}

async function resetStuckJobs(): Promise<void> {
  // Reset calls stuck in "processing" for > 30 minutes (likely crashed)
  const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);

  const result = await db
    .update(calls)
    .set({ status: "pending" })
    .where(
      and(
        eq(calls.status, "processing"),
        lt(calls.createdAt, thirtyMinAgo)
      )
    )
    .returning({ id: calls.id });

  if (result.length > 0) {
    console.log(`Reset ${result.length} stuck processing jobs`);
  }
}

async function processNextCall(): Promise<boolean> {
  // Atomic dequeue using FOR UPDATE SKIP LOCKED
  const [nextCall] = await db.execute(sql`
    UPDATE calls SET status = 'processing'
    WHERE id = (
      SELECT id FROM calls
      WHERE status = 'pending'
        AND retry_count < ${MAX_RETRY_COUNT}
      ORDER BY created_at ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, binotel_call_id, transcript, manager_id, binotel_metadata
  `) as unknown as Array<{
    id: string;
    binotel_call_id: string | null;
    transcript: unknown;
    manager_id: string | null;
    binotel_metadata: Record<string, unknown> | null;
  }>;

  if (!nextCall) return false;

  console.log(`Processing call ${nextCall.id}...`);

  // Re-resolve the operator from the SIP extension on every pick-up, so an
  // operator's sipNumber added after ingestion is applied on re-analyze
  // without manual backfill. Only fills a NULL managerId — never overrides a
  // manually assigned operator. Binotel writes the answered internal number to
  // `metadata.internalNumber`.
  const extension =
    typeof nextCall.binotel_metadata?.internalNumber === "string" &&
    nextCall.binotel_metadata.internalNumber.length > 0
      ? nextCall.binotel_metadata.internalNumber
      : null;

  if (extension && !nextCall.manager_id) {
    const sipMap = await buildSipOperatorMap();
    const operatorId = sipMap.get(extension);
    if (operatorId) {
      await db.update(calls).set({ managerId: operatorId }).where(eq(calls.id, nextCall.id));
      nextCall.manager_id = operatorId;
      console.log(`Call ${nextCall.id}: re-resolved SIP ${extension} → operator ${operatorId}`);
    }
  }

  try {
    // Step 1: Transcribe (skip if transcript exists)
    const transcript = await transcribeCall(nextCall.id);

    // Step 2: Identify the operator speaker (only needed before speakers are
    // remapped to agent/customer). Skip the LLM call if already remapped.
    const needsRemap = transcript.length > 0 && transcript[0].speaker.startsWith("speaker_");
    const speakers = needsRemap
      ? await identifySpeakers(transcript)
      : { agent_speaker: "agent", speaker_fixes: [] as Array<{ segment_index: number; correct_speaker: string; reason: string }> };

    // Step 2.5: Remap speakers based on identification.
    const mappedTranscript = needsRemap
      ? remapSpeakers(transcript, speakers.agent_speaker)
      : transcript;

    // Step 2.6: Apply speaker fixes AFTER remap (correct_speaker = "agent" or "customer")
    if (speakers.speaker_fixes && speakers.speaker_fixes.length > 0) {
      for (const fix of speakers.speaker_fixes) {
        if (fix.segment_index >= 0 && fix.segment_index < mappedTranscript.length) {
          const corrected = fix.correct_speaker.toLowerCase().includes("agent") ? "agent" : "customer";
          mappedTranscript[fix.segment_index] = {
            ...mappedTranscript[fix.segment_index],
            speaker: corrected,
          };
        }
      }
    }
    if (needsRemap) {
      await db
        .update(calls)
        .set({ transcript: mappedTranscript })
        .where(eq(calls.id, nextCall.id));
    }

    // Step 2.7: Manager identification (non-blocking). Runs only when the
    // operator wasn't already resolved from the SIP extension, and AFTER
    // speakers are remapped so the LLM sees clean agent/customer labels.
    if (!nextCall.manager_id) {
      try {
        await identifyManager(nextCall.id, mappedTranscript);
      } catch (err) {
        console.error(
          `Call ${nextCall.id}: manager identification failed (non-fatal):`,
          err instanceof Error ? err.message : err
        );
      }
    }

    // Step 3: Analyze (score against the criteria for this call's direction)
    await analyzeCall(nextCall.id, mappedTranscript);

    console.log(`Call ${nextCall.id}: pipeline complete`);
    return true;
  } catch (err) {
    const errorMessage =
      err instanceof Error ? err.message : "Unknown processing error";
    console.error(`Call ${nextCall.id} failed:`, errorMessage);

    // Increment retry count, set back to pending or failed
    const [call] = await db
      .select({ retryCount: calls.retryCount })
      .from(calls)
      .where(eq(calls.id, nextCall.id));

    const newRetryCount = (call?.retryCount || 0) + 1;
    const newStatus = newRetryCount >= MAX_RETRY_COUNT ? "failed" : "pending";

    await db
      .update(calls)
      .set({
        status: newStatus,
        retryCount: newRetryCount,
        errorMessage,
      })
      .where(eq(calls.id, nextCall.id));

    return true; // We did work (even though it failed)
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
