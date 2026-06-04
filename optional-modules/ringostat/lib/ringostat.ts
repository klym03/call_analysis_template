import { z } from "zod";

/**
 * Ringostat REST `/calls/list` row shape (subset we care about).
 *
 * Note: webhooks and REST use DIFFERENT field names for the same concept.
 * This client targets REST — verified field names by probing the live API
 * against a real account on 2026-05-12:
 *   uniqueid     — REST equivalent of webhook `call_id`
 *   calldate     — ISO timestamp with TZ ("2026-05-11T10:35:48+0300")
 *   call_type    — "in" | "out"
 *   disposition  — ANSWERED / NO ANSWER / VOICEMAIL / BUSY / FAILED
 *   billsec      — talk seconds (REST equivalent of webhook call_duration)
 *   caller / dst — external numbers; caller may be "name <ext>" for outgoing
 *   employee_number — integer extension; -1 when unassigned
 *
 * Reference:
 *   https://help.ringostat.com/en/articles/6312678-ringostat-api-export-of-statistics-from-the-call-log
 */
const ringostatCallSchema = z.object({
  uniqueid: z.string(),
  calldate: z.string().optional(),
  call_type: z.string().optional(),
  disposition: z.string().optional(),
  caller: z.string().optional(),
  dst: z.string().optional(),
  billsec: z.coerce.number().optional(),
  employee_number: z.union([z.string(), z.number()]).optional(),
  employee_fio: z.string().optional(),
  department: z.string().optional(),
  recording: z.string().optional(),
});

export type RingostatCall = z.infer<typeof ringostatCallSchema>;

/** Default field set we request — enough for ingestion and audio refresh. */
const DEFAULT_FIELDS = [
  "uniqueid",
  "calldate",
  "call_type",
  "disposition",
  "caller",
  "dst",
  "billsec",
  "employee_number",
  "employee_fio",
  "department",
  "recording",
].join(",");

/** Minimal field set when we only need to refresh the audio URL. */
const AUDIO_REFRESH_FIELDS = ["uniqueid", "recording"].join(",");

/** Hard timeout on each Ringostat REST request — see request() for rationale. */
const REQUEST_TIMEOUT_MS = 30_000;

export class RingostatApiClient {
  private baseUrl = "https://api.ringostat.net";

  constructor(
    private authKey: string,
    private projectId?: string,
  ) {}

  private buildHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      "Auth-key": this.authKey,
      "Content-Type": "application/json",
    };
    // x-project-id is required by some Ringostat endpoints; harmless when not.
    if (this.projectId) headers["x-project-id"] = this.projectId;
    return headers;
  }

  private async request<T>(path: string, query: Record<string, string>): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);

    // Node 20's fetch has no default socket timeout. Without this, a hung
    // Ringostat connection would block the entire polling worker indefinitely.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let res: Response;
    try {
      res = await fetch(url.toString(), {
        method: "GET",
        headers: this.buildHeaders(),
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new RingostatApiError(
          `Ringostat API timeout after ${REQUEST_TIMEOUT_MS}ms`,
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      // Intentionally do NOT include the response body in the public error
      // message — upstream bodies on 4xx/5xx can echo the Auth-key/projectId
      // in their text, and this error flows into `settings.lastError` which
      // is visible to every admin in the UI. Status code + statusText is
      // enough to triage; the full body goes to server logs only.
      const body = await res.text().catch(() => "");
      if (body) {
        console.error(
          `Ringostat API ${res.status} ${res.statusText} body:`,
          body.slice(0, 500),
        );
      }
      throw new RingostatApiError(
        `Ringostat API error: ${res.status} ${res.statusText}`,
        res.status,
      );
    }

    return (await res.json()) as T;
  }

  /** Returns calls whose start time falls between [from, to]. */
  async getCallsForPeriod(
    from: Date,
    to: Date,
    fields: string = DEFAULT_FIELDS,
  ): Promise<RingostatCall[]> {
    const data = await this.request<unknown>("/calls/list", {
      export_type: "json",
      from: formatDateTime(from),
      to: formatDateTime(to),
      fields,
    });

    // Response shape varies by Ringostat plan: sometimes wrapped in `data`,
    // sometimes a bare array, sometimes under `calls`. Be defensive.
    const rows = extractRows(data);

    const parsed: RingostatCall[] = [];
    for (const row of rows) {
      const result = ringostatCallSchema.safeParse(row);
      if (result.success) parsed.push(result.data);
    }
    return parsed;
  }

  /**
   * Re-resolve the recording URL for a single call. Queries a narrow window
   * around the original call timestamp so we don't pull the whole day.
   * Matches by `call_id`. Returns null when no match or no recording.
   */
  async getCallRecordUrl(
    callId: string,
    callStartedAt: Date,
  ): Promise<string | null> {
    const WINDOW_MS = 2 * 60 * 1000; // ±2 minutes
    const from = new Date(callStartedAt.getTime() - WINDOW_MS);
    const to = new Date(callStartedAt.getTime() + WINDOW_MS);

    try {
      const list = await this.getCallsForPeriod(from, to, AUDIO_REFRESH_FIELDS);
      const match = list.find((c) => c.uniqueid === callId);
      if (!match) return null;
      return match.recording ?? null;
    } catch {
      return null;
    }
  }

  /** Lightweight credential probe — request 1h of recent calls, ignore body. */
  async testConnection(): Promise<boolean> {
    const now = new Date();
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    try {
      await this.getCallsForPeriod(hourAgo, now, "uniqueid");
      return true;
    } catch {
      return false;
    }
  }
}

export class RingostatApiError extends Error {
  constructor(
    message: string,
    public code?: number,
  ) {
    super(message);
    this.name = "RingostatApiError";
  }
}

// ─────────────── helpers ───────────────

/**
 * Format a Date as "YYYY-MM-DD HH:mm:ss" in Europe/Kyiv local time.
 *
 * Ringostat's `/calls/list` interprets `from`/`to` in the company's
 * timezone (per their docs), which for us is Kyiv. Verified empirically
 * on 2026-05-12: querying a known call's UTC timestamp returned 0 rows,
 * but sending the same wall-clock time as Kyiv local returned the match.
 *
 * Intl handles DST automatically (UTC+2 winter, UTC+3 summer).
 */
const RINGOSTAT_TZ = "Europe/Kyiv";
const RINGOSTAT_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: RINGOSTAT_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function formatDateTime(d: Date): string {
  const parts = Object.fromEntries(
    RINGOSTAT_DATE_FORMATTER.formatToParts(d).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

function extractRows(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    const r = data as Record<string, unknown>;

    // Detect error envelopes returned with HTTP 200 — e.g. {success:false,
    // message:"rate limit"} or {error:"invalid auth key"}. Without this we
    // would silently return [] and the poll would look "healthy" while
    // ingestion is actually broken.
    if (
      r.success === false ||
      typeof r.error === "string" ||
      (typeof r.error === "object" && r.error !== null)
    ) {
      const msg =
        typeof r.message === "string"
          ? r.message
          : typeof r.error === "string"
          ? r.error
          : "Ringostat API returned an error envelope";
      // Don't echo the message verbatim — vendor errors can include the
      // Auth-key or projectId. Status code only; full payload goes to logs.
      console.error("Ringostat error envelope:", JSON.stringify(r).slice(0, 500));
      throw new RingostatApiError(
        `Ringostat API error envelope: ${msg.slice(0, 80)}`,
      );
    }

    if (Array.isArray(r.data)) return r.data;
    if (Array.isArray(r.calls)) return r.calls;
    // Some payloads keyed by call_id like {"<id>": {...}, "<id>": {...}}.
    // Tighten the heuristic so metadata objects (pagination/summary/etc.)
    // don't get mistaken for call rows — at least one value must look like
    // a real call row (have `uniqueid`).
    const values = Object.values(r);
    if (
      values.length > 0 &&
      values.every((v) => v && typeof v === "object") &&
      values.some((v) => "uniqueid" in (v as Record<string, unknown>))
    ) {
      return values;
    }
  }
  return [];
}

