import { Hono } from "hono";
import { env } from "../env.js";
import { ingestCompletedCall } from "../services/binotel.service.js";

/**
 * Public Binotel webhook. Binotel's tech support installs a webhook on the
 * "API CALL COMPLETED" method pointing at:
 *   POST {API_URL}/api/binotel/call-completed?secret=<BINOTEL_WEBHOOK_SECRET>
 *
 * The payload arrives as application/x-www-form-urlencoded with fields like
 * generalCallID, callType, externalNumber, internalNumber, disposition,
 * billsec, startTime. We MUST reply {"status":"success"} so Binotel marks the
 * call delivered (otherwise it retries).
 *
 * No JWT here — Binotel can't authenticate. The optional shared secret (in the
 * URL Binotel calls) is the guard.
 */
export const binotelRouter = new Hono().post("/call-completed", async (c) => {
  if (env.BINOTEL_WEBHOOK_SECRET) {
    const provided = c.req.query("secret") ?? c.req.header("x-webhook-secret");
    if (provided !== env.BINOTEL_WEBHOOK_SECRET) {
      return c.json({ status: "error", message: "forbidden" }, 403);
    }
  } else {
    console.warn(
      "Binotel webhook called but BINOTEL_WEBHOOK_SECRET is not set — endpoint is unprotected.",
    );
  }

  let body: Record<string, string | File>;
  try {
    body = await c.req.parseBody();
  } catch {
    return c.json({ status: "error", message: "invalid body" }, 400);
  }

  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(body)) {
    if (typeof v === "string") fields[k] = v;
  }

  try {
    const { result, reason } = await ingestCompletedCall(fields);
    console.log(
      `Binotel webhook: ${result}${reason ? ` (${reason})` : ""} ` +
        `[callID=${fields.generalCallID ?? "?"}]`,
    );
  } catch (err) {
    // Never fail the ack — log and still return success so Binotel doesn't
    // retry-storm. The call is simply not ingested on transient errors.
    console.error(
      "Binotel webhook ingest error:",
      err instanceof Error ? err.message : err,
    );
  }

  return c.json({ status: "success" });
});
