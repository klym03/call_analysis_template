import { env } from "../env.js";
import { BinotelApiClient } from "./binotel.js";

/**
 * Resolve the audio recording URL for a call.
 *
 * Binotel tokens expire on every request, so we always re-fetch from
 * `getCallRecordUrl` — no stored URL is trustworthy.
 *
 * Returns null when:
 *   - the row has no Binotel call ID (shouldn't happen — `binotel_call_id`
 *     is NOT NULL, but we are defensive)
 *   - Binotel credentials are missing from env
 *   - Binotel has no recording for this call
 */
export async function resolveAudioUrl(call: {
  binotelCallId: string | null;
}): Promise<string | null> {
  if (!call.binotelCallId) return null;
  if (!env.BINOTEL_KEY || !env.BINOTEL_SECRET) return null;
  const client = new BinotelApiClient(env.BINOTEL_KEY, env.BINOTEL_SECRET);
  return client.getCallRecordUrl(call.binotelCallId);
}
