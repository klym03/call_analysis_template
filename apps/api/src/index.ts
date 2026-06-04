import { serve } from "@hono/node-server";
import { env } from "./env.js";
import { createApp } from "./app.js";
import { startPollingWorker, stopPollingWorker } from "./workers/polling-worker.js";
import {
  startQueueProcessor,
  stopQueueProcessor,
} from "./workers/queue-processor.js";

const app = createApp(env.FRONTEND_URL);

console.log(`Starting API server on port ${env.PORT}...`);

const server = serve(
  {
    fetch: app.fetch,
    port: env.PORT,
  },
  (info) => {
    console.log(`API server running on http://localhost:${info.port}`);
    // Start background workers: Binotel poller + analysis queue processor.
    startPollingWorker();
    startQueueProcessor();
  }
);

// Graceful shutdown — Docker sends SIGTERM, then waits ~10s before SIGKILL.
// Without these handlers, in-flight calls get stuck in `status='processing'`
// and only recover after the 30-minute stuck-job reset.
let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, shutting down...`);
  // Stop background loops so they don't pick up new work mid-shutdown.
  stopPollingWorker();
  stopQueueProcessor();
  // Close the HTTP server so in-flight HTTP requests can drain.
  server.close((err) => {
    if (err) {
      console.error("Error during shutdown:", err);
      process.exit(1);
    }
    console.log("Shutdown complete.");
    process.exit(0);
  });
  // Fallback hard-exit if anything hangs past Docker's grace window.
  setTimeout(() => {
    console.error("Shutdown timed out, forcing exit.");
    process.exit(1);
  }, 8_000).unref();
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
