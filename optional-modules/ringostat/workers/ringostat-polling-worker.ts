import {
  getRingostatPollingState,
  pollRingostat,
} from "../services/ringostat.service.js";

const CHECK_INTERVAL_MS = 30_000; // Same cadence as the Binotel worker.
let isRunning = false;

export async function startRingostatPollingWorker(): Promise<void> {
  if (isRunning) return;
  isRunning = true;
  console.log("Ringostat polling worker started");

  while (isRunning) {
    try {
      const state = await getRingostatPollingState();

      if (state.isEnabled) {
        const lastPolled = state.lastPolledAt
          ? new Date(state.lastPolledAt).getTime()
          : 0;
        const nextPollAt = lastPolled + state.intervalMinutes * 60_000;

        if (Date.now() >= nextPollAt) {
          console.log("Polling Ringostat for new calls...");
          const result = await pollRingostat();
          console.log(
            `Ringostat poll complete: ${result.newCalls} new, ${result.skipped} duplicates, ${result.filtered} filtered, ${result.errors.length} errors`,
          );
          if (result.errors.length > 0) {
            console.error("Ringostat poll errors:", result.errors);
          }
        }
      }
    } catch (err) {
      console.error("Ringostat polling worker error:", err);
    }

    await sleep(CHECK_INTERVAL_MS);
  }
}

export function stopRingostatPollingWorker(): void {
  isRunning = false;
  console.log("Ringostat polling worker stopped");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
