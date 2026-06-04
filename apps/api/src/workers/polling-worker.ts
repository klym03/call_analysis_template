import { getPollingState, poll } from "../services/binotel.service.js";

const CHECK_INTERVAL_MS = 30_000; // Check every 30s if it's time to poll
let isRunning = false;

export async function startPollingWorker(): Promise<void> {
  if (isRunning) return;
  isRunning = true;
  console.log("Polling worker started");

  while (isRunning) {
    try {
      const state = await getPollingState();

      if (state.isEnabled) {
        const lastPolled = state.lastPolledAt
          ? new Date(state.lastPolledAt).getTime()
          : 0;
        const nextPollAt = lastPolled + state.intervalMinutes * 60_000;

        if (Date.now() >= nextPollAt) {
          console.log("Polling Binotel for new calls...");
          const result = await poll();
          console.log(
            `Poll complete: ${result.newCalls} new, ${result.skipped} duplicates, ${result.filtered} filtered, ${result.errors.length} errors`
          );
          if (result.errors.length > 0) {
            console.error("Poll errors:", result.errors);
          }
        }
      }
    } catch (err) {
      console.error("Polling worker error:", err);
    }

    await sleep(CHECK_INTERVAL_MS);
  }
}

export function stopPollingWorker(): void {
  isRunning = false;
  console.log("Polling worker stopped");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
