import { z } from "zod";

const binotelCallSchema = z.object({
  generalCallID: z.string(),
  callType: z.coerce.number(),
  startTime: z.coerce.number(),
  disposition: z.string(),
  externalNumber: z.string(),
  internalNumber: z.string().optional(),
  waitsec: z.coerce.number().optional(),
  billsec: z.coerce.number().optional(),
});

export type BinotelCall = z.infer<typeof binotelCallSchema>;

const callRecordResponseSchema = z.object({
  status: z.string(),
  url: z.string().optional(),
});

export class BinotelApiClient {
  private baseUrl = "https://api.binotel.com/api/4.0";

  constructor(
    private key: string,
    private secret: string
  ) {}

  private async request<T>(
    endpoint: string,
    params: Record<string, unknown> = {}
  ): Promise<T> {
    const url = `${this.baseUrl}/${endpoint}.json`;
    const body = { key: this.key, secret: this.secret, ...params };

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new BinotelApiError(
        `Binotel API error: ${res.status} ${res.statusText}`,
        res.status
      );
    }

    const data = (await res.json()) as Record<string, unknown>;

    if (data["status"] === "error") {
      throw new BinotelApiError(
        `Binotel API error: ${(data["message"] as string) || "Unknown error"}`,
        data["code"] as number | undefined
      );
    }

    return data as T;
  }

  async getCallsForPeriod(
    startTime: number,
    endTime: number
  ): Promise<BinotelCall[]> {
    const data = await this.request<Record<string, unknown>>(
      "stats/list-of-calls-for-period",
      { startTime, stopTime: endTime }
    );

    const callDetails = (data.callDetails ?? data) as Record<string, unknown>;
    const calls: BinotelCall[] = [];
    for (const [, value] of Object.entries(callDetails)) {
      if (typeof value === "object" && value !== null && "generalCallID" in value) {
        const parsed = binotelCallSchema.safeParse(value);
        if (parsed.success) {
          calls.push(parsed.data);
        }
      }
    }
    return calls;
  }

  async getCallRecordUrl(generalCallID: string): Promise<string | null> {
    try {
      const data = await this.request<unknown>("stats/call-record", {
        generalCallID,
      });
      const parsed = callRecordResponseSchema.safeParse(data);
      if (parsed.success && parsed.data.url) {
        return parsed.data.url;
      }
      return null;
    } catch {
      return null;
    }
  }

  async testConnection(): Promise<boolean> {
    try {
      await this.request("settings/list-of-employees");
      return true;
    } catch {
      return false;
    }
  }
}

export class BinotelApiError extends Error {
  constructor(
    message: string,
    public code?: number
  ) {
    super(message);
    this.name = "BinotelApiError";
  }
}
