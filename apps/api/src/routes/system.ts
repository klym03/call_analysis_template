import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { calls, prompts } from "@repo/db";
import { db } from "../lib/db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { env } from "../env.js";
import { SONIOX_MODEL } from "../lib/transcription/soniox.js";

const updatePromptSchema = z.object({
  content: z.string().min(1).max(50_000),
});

export const systemRouter = new Hono()
  .get("/info", authMiddleware, async (c) => {
  // Queue snapshot — quick aggregate counts. Single scan so it's cheap even
  // on a large calls table; we let Postgres do the FILTERed counts in one go.
  // postgres-driver doesn't accept JS Date as a bound param — pass an ISO
  // string and let Postgres cast it to timestamptz.
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const [queue] = await db
    .select({
      pending: sql<number>`count(*) filter (where ${calls.status} = 'pending')::int`,
      processing: sql<number>`count(*) filter (where ${calls.status} = 'processing')::int`,
      failed: sql<number>`count(*) filter (where ${calls.status} = 'failed')::int`,
      completed24h: sql<number>`count(*) filter (where ${calls.status} = 'completed' and ${calls.analyzedAt} >= ${dayAgo}::timestamptz)::int`,
    })
    .from(calls);

  // Prompt versions — surfaced so admins can confirm the right copy is live
  // without going into the DB. We expose updatedAt + length, not full content.
  const promptRows = await db
    .select({
      slug: prompts.slug,
      name: prompts.name,
      updatedAt: prompts.updatedAt,
      length: sql<number>`char_length(${prompts.content})::int`,
    })
    .from(prompts)
    .orderBy(prompts.slug);

  const ai = {
    transcription: {
      provider: env.TRANSCRIPTION_PROVIDER,
      model: SONIOX_MODEL,
      configured: Boolean(env.SONIOX_API_KEY),
    },
    classification: {
      // Light model handles classification + manager-identification —
      // cheap/fast, runs on every analyze.
      model: env.LLM_MODEL_LIGHT,
      stage: "Класифікація · ідентифікація менеджера",
    },
    scoring: {
      // Power model scores criteria against transcripts — main quality lever.
      model: env.LLM_MODEL_POWER,
      stage: "Оцінювання критеріїв · аналітичні резюме",
    },
  };

  return c.json({
    success: true,
    data: {
      ai,
      prompts: promptRows,
      queue,
    },
  });
})
  .get("/prompts/:slug", authMiddleware, async (c) => {
    const slug = c.req.param("slug") ?? "";
    if (!slug) {
      return c.json(
        { success: false, error: "BAD_REQUEST", message: "Slug відсутній" },
        400,
      );
    }
    const [row] = await db
      .select({
        slug: prompts.slug,
        name: prompts.name,
        content: prompts.content,
        updatedAt: prompts.updatedAt,
      })
      .from(prompts)
      .where(eq(prompts.slug, slug));

    if (!row) {
      return c.json(
        { success: false, error: "NOT_FOUND", message: "Промт не знайдено" },
        404,
      );
    }

    return c.json({ success: true, data: row });
  })
  .put(
    "/prompts/:slug",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", updatePromptSchema),
    async (c) => {
      const slug = c.req.param("slug") ?? "";
      if (!slug) {
        return c.json(
          { success: false, error: "BAD_REQUEST", message: "Slug відсутній" },
          400,
        );
      }
      const { content } = c.req.valid("json");

      const [row] = await db
        .update(prompts)
        .set({ content, updatedAt: new Date() })
        .where(eq(prompts.slug, slug))
        .returning({
          slug: prompts.slug,
          name: prompts.name,
          content: prompts.content,
          updatedAt: prompts.updatedAt,
        });

      if (!row) {
        return c.json(
          { success: false, error: "NOT_FOUND", message: "Промт не знайдено" },
          404,
        );
      }

      return c.json({ success: true, data: row });
    },
  );
