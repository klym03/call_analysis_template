import { eq } from "drizzle-orm";
import { calls, type TranscriptSegment } from "@repo/db";
import { db } from "../lib/db.js";
import { getTranscriptionProvider } from "../lib/transcription/index.js";
import { resolveAudioUrl } from "../lib/audio-resolver.js";

const SONIOX_RETRIES = 3;
const RETRY_DELAYS = [5_000, 15_000, 45_000]; // Exponential backoff for Soniox calls

export async function transcribeCall(callId: string): Promise<TranscriptSegment[]> {
  const [call] = await db
    .select()
    .from(calls)
    .where(eq(calls.id, callId));

  if (!call) {
    throw new Error(`Call ${callId} not found`);
  }

  // If transcript already exists, skip (resume support)
  if (call.transcript && Array.isArray(call.transcript) && call.transcript.length > 0) {
    console.log(`Call ${callId}: transcript already exists, skipping transcription`);
    return call.transcript;
  }

  // Always re-fetch from Binotel — their URLs expire and a stored one
  // cannot be trusted at transcribe time.
  const audioUrl = (await resolveAudioUrl(call)) ?? undefined;

  if (!audioUrl) {
    throw new Error(`Call ${callId}: no audio URL available`);
  }

  // Retry loop is for transient Soniox errors only.
  // Queue-processor owns call status/retryCount — we just throw on failure.
  let transcript: TranscriptSegment[] | null = null;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt < SONIOX_RETRIES; attempt++) {
    try {
      const provider = getTranscriptionProvider();
      transcript = await provider.transcribeFromUrl(audioUrl);
      break;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      console.error(
        `Transcription attempt ${attempt + 1}/${SONIOX_RETRIES} failed for call ${callId}:`,
        lastError.message
      );

      if (attempt < SONIOX_RETRIES - 1) {
        await sleep(RETRY_DELAYS[attempt] || 45_000);
      }
    }
  }

  if (!transcript) {
    throw new Error(
      `Transcription failed after ${SONIOX_RETRIES} Soniox attempts: ${lastError?.message}`
    );
  }

  await db
    .update(calls)
    .set({
      transcript,
      durationSeconds: call.durationSeconds || estimateDuration(transcript),
    })
    .where(eq(calls.id, callId));

  console.log(
    `Call ${callId}: transcription complete (${transcript.length} segments)`
  );

  return transcript;
}

function estimateDuration(segments: TranscriptSegment[]): number {
  if (segments.length === 0) return 0;
  const lastSegment = segments[segments.length - 1];
  return Math.ceil(lastSegment?.end_time || 0);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
