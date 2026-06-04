import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, desc, asc, and, sql, inArray } from "drizzle-orm";
import { calls, callCriteriaResults, criteria, stages, users, type TranscriptSegment } from "@repo/db";
import { db } from "../lib/db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { createSonioxProvider } from "../lib/transcription/soniox.js";
import { resolveAudioUrl } from "../lib/audio-resolver.js";
import { buildCallConditions } from "./calls-conditions.js";
import { formatCallsCsv } from "./calls-csv.js";

const listSchema = z.object({
  status: z.string().optional(),
  managerId: z.string().optional(),
  direction: z.enum(["incoming", "outgoing"]).optional(),
  dateFrom: z.string().optional().refine(v => !v || !isNaN(Date.parse(v)), "Invalid date"),
  dateTo: z.string().optional().refine(v => !v || !isNaN(Date.parse(v)), "Invalid date"),
  scoreFrom: z.coerce.number().min(0).optional(),
  scoreTo: z.coerce.number().max(100).optional(),
  search: z.string().optional(),
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  sortBy: z.enum(["createdAt", "overallScore", "durationSeconds"]).default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
});

const transcriptUpdateSchema = z.object({
  transcript: z.array(
    z.object({
      text: z.string(),
      start_time: z.number(),
      end_time: z.number(),
      speaker: z.enum(["agent", "customer"]),
    })
  ),
});

const bulkAnalyzeSchema = z.object({
  callIds: z.array(z.string().uuid()).min(1).max(50),
});

export const callsRouter = new Hono()
  // List calls with filters
  .get(
    "/",
    authMiddleware,
    zValidator("query", listSchema),
    async (c) => {
      const { status, managerId, direction, dateFrom, dateTo, scoreFrom, scoreTo, search, page, limit, sortBy, sortOrder } =
        c.req.valid("query");

      const conditions = buildCallConditions({ status, managerId, direction, dateFrom, dateTo, scoreFrom, scoreTo, search });
      const where = conditions.length > 0 ? and(...conditions) : undefined;

      const orderColumn =
        sortBy === "overallScore" ? calls.overallScore :
        sortBy === "durationSeconds" ? calls.durationSeconds :
        calls.createdAt;
      const orderFn = sortOrder === "asc" ? asc : desc;

      const [items, countResult] = await Promise.all([
        db
          .select({
            id: calls.id,
            binotelCallId: calls.binotelCallId,
            externalNumber: calls.externalNumber,
            direction: calls.direction,
            durationSeconds: calls.durationSeconds,
            status: calls.status,
            overallScore: calls.overallScore,
            scoreZone: calls.scoreZone,
            createdAt: calls.createdAt,
            analyzedAt: calls.analyzedAt,
            errorMessage: calls.errorMessage,
            managerName: users.fullName,
            // Internal extension: Binotel writes `internalNumber`.
            sipNumber: sql<string | null>`${calls.binotelMetadata}->>'internalNumber'`,
          })
          .from(calls)
          .leftJoin(users, eq(calls.managerId, users.id))
          .where(where)
          .orderBy(orderFn(orderColumn))
          .limit(limit)
          .offset((page - 1) * limit),
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(calls)
          .where(where),
      ]);

      const total = countResult[0]?.count || 0;

      return c.json({
        success: true,
        data: {
          items,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      });
    }
  )

  // Export the (filtered) call list as CSV. Same filters as the list endpoint.
  .get("/export", authMiddleware, zValidator("query", listSchema), async (c) => {
    const q = c.req.valid("query");
    const conditions = buildCallConditions(q);
    const where = conditions.length > 0 ? and(...conditions) : undefined;
    const orderColumn =
      q.sortBy === "overallScore" ? calls.overallScore :
      q.sortBy === "durationSeconds" ? calls.durationSeconds :
      calls.createdAt;
    const orderFn = q.sortOrder === "asc" ? asc : desc;

    const rows = await db
      .select({
        createdAt: calls.createdAt,
        externalNumber: calls.externalNumber,
        direction: calls.direction,
        durationSeconds: calls.durationSeconds,
        status: calls.status,
        overallScore: calls.overallScore,
        scoreZone: calls.scoreZone,
        managerName: users.fullName,
        sipNumber: sql<string | null>`${calls.binotelMetadata}->>'internalNumber'`,
      })
      .from(calls)
      .leftJoin(users, eq(calls.managerId, users.id))
      .where(where)
      .orderBy(orderFn(orderColumn))
      .limit(5000);

    const csv = formatCallsCsv(rows);

    c.header("Content-Type", "text/csv; charset=utf-8");
    c.header("Content-Disposition", 'attachment; filename="calls-export.csv"');
    return c.body(csv);
  })

  // Get call detail with criteria results
  .get("/:id", authMiddleware, async (c) => {
    const callId = c.req.param("id")!;

    const [call] = await db
      .select()
      .from(calls)
      .where(eq(calls.id, callId));

    if (!call) {
      return c.json({ success: false, error: "NOT_FOUND", message: "Дзвінок не знайдено" }, 404);
    }

    const results = await db
      .select({
        id: callCriteriaResults.id,
        criteriaId: callCriteriaResults.criteriaId,
        criteriaName: criteria.name,
        stageName: stages.name,
        score: callCriteriaResults.score,
        passed: callCriteriaResults.passed,
        evidence: callCriteriaResults.evidence,
        aiComment: callCriteriaResults.aiComment,
      })
      .from(callCriteriaResults)
      .leftJoin(criteria, eq(callCriteriaResults.criteriaId, criteria.id))
      .leftJoin(stages, eq(criteria.stageId, stages.id))
      .where(eq(callCriteriaResults.callId, callId))
      .orderBy(stages.sortOrder, criteria.sortOrder);

    const [manager] = call.managerId
      ? await db
          .select({ id: users.id, fullName: users.fullName, email: users.email })
          .from(users)
          .where(eq(users.id, call.managerId))
      : [null];

    // Always re-fetch from Binotel — recording URLs expire (~1h).
    const audioUrl = await resolveAudioUrl(call);

    const metadata = call.binotelMetadata as Record<string, unknown> | null;
    const transcriptProvider = (metadata?.transcriptProvider as string) || "soniox";
    const transcriptAlt = (metadata?.transcriptAlt as TranscriptSegment[] | undefined) || null;
    const transcriptAltProvider = (metadata?.transcriptAltProvider as string) || null;

    return c.json({
      success: true,
      data: {
        ...call,
        audioUrl,
        criteriaResults: results,
        manager,
        transcriptProvider,
        transcriptAlt,
        transcriptAltProvider,
      },
    });
  })

  // Assign / clear the operator for a call. Pass managerId=null to clear.
  .patch("/:id/manager", authMiddleware, requireRole("owner", "admin"),
    zValidator("json", z.object({ managerId: z.string().uuid().nullable() })),
    async (c) => {
      const callId = c.req.param("id")!;
      const { managerId } = c.req.valid("json");

      const [updated] = await db
        .update(calls)
        .set({ managerId })
        .where(eq(calls.id, callId))
        .returning({
          id: calls.id,
          managerId: calls.managerId,
        });

      if (!updated) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Дзвінок не знайдено" }, 404);
      }

      return c.json({ success: true, data: updated });
    }
  )

  // Update transcript speaker roles + re-analyze
  .patch(
    "/:id/transcript",
    authMiddleware,
    requireRole("owner", "admin", "manager"),
    zValidator("json", transcriptUpdateSchema),
    async (c) => {
      const callId = c.req.param("id")!;
      const { transcript } = c.req.valid("json");

      const [call] = await db
        .select()
        .from(calls)
        .where(eq(calls.id, callId));

      if (!call) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Дзвінок не знайдено" }, 404);
      }

      // Save updated transcript
      await db
        .update(calls)
        .set({ transcript, status: "pending", overallScore: null, scoreZone: null })
        .where(eq(calls.id, callId));

      return c.json({ success: true, data: { message: "Транскрипт оновлено, дзвінок поставлено в чергу на повторний аналіз" } });
    }
  )

  // Re-transcribe and optionally re-analyze
  .post(
    "/:id/retranscribe",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", z.object({
      runAnalysis: z.boolean().default(true),
    })),
    async (c) => {
      const callId = c.req.param("id")!;
      const { runAnalysis } = c.req.valid("json");

      const [call] = await db
        .select()
        .from(calls)
        .where(eq(calls.id, callId));

      if (!call) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Дзвінок не знайдено" }, 404);
      }

      const audioUrl = await resolveAudioUrl(call);

      if (!audioUrl) {
        return c.json({ success: false, error: "NO_AUDIO", message: "Немає аудіозапису" }, 400);
      }

      try {
        const provider = createSonioxProvider();
        const transcript = await provider.transcribeFromUrl(audioUrl);
        const metadata = (call.binotelMetadata as Record<string, unknown>) || {};

        await db
          .update(calls)
          .set({
            transcript,
            status: runAnalysis ? "pending" : "completed",
            overallScore: runAnalysis ? null : call.overallScore,
            scoreZone: runAnalysis ? null : call.scoreZone,
            retryCount: 0,
            errorMessage: null,
            binotelMetadata: { ...metadata, transcriptProvider: "soniox" },
          })
          .where(eq(calls.id, callId));

        const message = runAnalysis
          ? "Транскрипцію виконано, аналіз запущено"
          : "Транскрипцію виконано";

        return c.json({
          success: true,
          data: { message, segments: transcript.length },
        });
      } catch (err) {
        console.error(`Retranscribe error (call ${callId}):`, err);
        const msg = err instanceof Error ? err.message : "Помилка транскрипції";
        return c.json({ success: false, error: "TRANSCRIPTION_ERROR", message: msg }, 500);
      }
    }
  )

  // Trigger re-analysis (skip transcription if transcript exists)
  .post(
    "/:id/analyze",
    authMiddleware,
    requireRole("owner", "admin", "manager"),
    async (c) => {
      const callId = c.req.param("id")!;

      const [call] = await db
        .select()
        .from(calls)
        .where(eq(calls.id, callId));

      if (!call) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Дзвінок не знайдено" }, 404);
      }

      if (!call.transcript || !Array.isArray(call.transcript) || call.transcript.length === 0) {
        return c.json({ success: false, error: "NO_TRANSCRIPT", message: "Дзвінок ще не транскрибований" }, 400);
      }

      // Set back to pending so queue processor picks it up
      await db
        .update(calls)
        .set({ status: "pending", retryCount: 0, errorMessage: null })
        .where(eq(calls.id, callId));

      return c.json({ success: true, data: { message: "Дзвінок поставлено в чергу на аналіз" } });
    }
  )

  // Bulk analyze
  .post(
    "/bulk-analyze",
    authMiddleware,
    requireRole("owner", "admin", "manager"),
    zValidator("json", bulkAnalyzeSchema),
    async (c) => {
      const { callIds } = c.req.valid("json");

      // Allow re-running analysis on calls that are completed OR failed.
      // Skip pending/processing — they're already in the queue.
      const result = await db
        .update(calls)
        .set({ status: "pending", retryCount: 0, errorMessage: null })
        .where(
          and(
            inArray(calls.id, callIds),
            inArray(calls.status, ["completed", "failed"])
          )
        )
        .returning({ id: calls.id });

      return c.json({
        success: true,
        data: { queued: result.length, message: `${result.length} дзвінків поставлено в чергу` },
      });
    }
  )

  // Delete call
  .delete(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    async (c) => {
      const callId = c.req.param("id")!;

      const [deleted] = await db
        .delete(calls)
        .where(eq(calls.id, callId))
        .returning({ id: calls.id });

      if (!deleted) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Дзвінок не знайдено" }, 404);
      }

      return c.json({ success: true, data: { message: "Дзвінок видалено" } });
    }
  );
