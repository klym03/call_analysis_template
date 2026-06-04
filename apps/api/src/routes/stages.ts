import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, and, sql, count } from "drizzle-orm";
import { stages, criteria } from "@repo/db";
import { db } from "../lib/db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import { recomputeAllCallScores } from "../services/score-recompute.service.js";

const SLUG_REGEX = /^[a-z0-9-]+$/;

const createSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(100).regex(SLUG_REGEX, "Slug must contain only lowercase letters, numbers, and hyphens"),
  description: z.string().optional(),
  weight: z.number().min(0).max(100).optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  slug: z.string().min(1).max(100).regex(SLUG_REGEX, "Slug must contain only lowercase letters, numbers, and hyphens").optional(),
  description: z.string().nullable().optional(),
  weight: z.number().min(0).max(100).optional(),
});

const reorderSchema = z.object({
  orderedIds: z.array(z.string().uuid()),
});

export const stagesRouter = new Hono()
  // List all active stages with criteria count
  .get("/", authMiddleware, async (c) => {
    const allStages = await db
      .select({
        id: stages.id,
        name: stages.name,
        slug: stages.slug,
        description: stages.description,
        weight: stages.weight,
        sortOrder: stages.sortOrder,
        isActive: stages.isActive,
        createdAt: stages.createdAt,
        updatedAt: stages.updatedAt,
        criteriaCount: count(criteria.id),
      })
      .from(stages)
      .leftJoin(
        criteria,
        and(eq(criteria.stageId, stages.id), eq(criteria.isActive, true))
      )
      .where(eq(stages.isActive, true))
      .groupBy(stages.id)
      .orderBy(stages.sortOrder);

    return c.json({ success: true, data: allStages });
  })

  // Get single stage with its active criteria
  .get("/:id", authMiddleware, async (c) => {
    const id = c.req.param("id")!;

    const [stage] = await db
      .select()
      .from(stages)
      .where(eq(stages.id, id));

    if (!stage) {
      return c.json({ success: false, error: "NOT_FOUND", message: "Етап не знайдено" }, 404);
    }

    const stageCriteria = await db
      .select()
      .from(criteria)
      .where(and(eq(criteria.stageId, id), eq(criteria.isActive, true)))
      .orderBy(criteria.sortOrder);

    return c.json({ success: true, data: { ...stage, criteria: stageCriteria } });
  })

  // Create stage
  .post(
    "/",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", createSchema),
    async (c) => {
      const body = c.req.valid("json");

      // Validate slug uniqueness
      const [existing] = await db
        .select({ id: stages.id })
        .from(stages)
        .where(eq(stages.slug, body.slug));

      if (existing) {
        return c.json({ success: false, error: "CONFLICT", message: "Етап з таким slug вже існує" }, 409);
      }

      // Auto-set sortOrder to max+1
      const [maxResult] = await db
        .select({ max: sql<number>`COALESCE(MAX(${stages.sortOrder}), -1)` })
        .from(stages);

      const sortOrder = (maxResult?.max ?? -1) + 1;

      const [newStage] = await db
        .insert(stages)
        .values({ ...body, sortOrder })
        .returning();

      return c.json({ success: true, data: newStage }, 201);
    }
  )

  // Update stage
  .patch(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", updateSchema),
    async (c) => {
      const id = c.req.param("id")!;
      const body = c.req.valid("json");

      // If slug provided, validate uniqueness excluding current
      if (body.slug) {
        const [existing] = await db
          .select({ id: stages.id })
          .from(stages)
          .where(and(eq(stages.slug, body.slug), sql`${stages.id} != ${id}`));

        if (existing) {
          return c.json({ success: false, error: "CONFLICT", message: "Етап з таким slug вже існує" }, 409);
        }
      }

      const [updated] = await db
        .update(stages)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(stages.id, id))
        .returning();

      if (!updated) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Етап не знайдено" }, 404);
      }

      // A weight change alters the scoring formula → re-derive every existing
      // call's score from stored results so history stays consistent. Cheap,
      // set-based, no GPT. Non-fatal: the weight is already saved either way.
      let recomputed: number | undefined;
      if (body.weight !== undefined) {
        try {
          recomputed = await recomputeAllCallScores();
        } catch (err) {
          console.error("Score recompute after weight change failed:", err);
        }
      }

      return c.json({ success: true, data: updated, recomputed });
    }
  )

  // Soft-delete stage
  .delete(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    async (c) => {
      const id = c.req.param("id")!;

      // Check if any active criteria reference this stage
      const [activeCriteria] = await db
        .select({ count: count() })
        .from(criteria)
        .where(and(eq(criteria.stageId, id), eq(criteria.isActive, true)));

      if (activeCriteria && activeCriteria.count > 0) {
        return c.json({
          success: false,
          error: "HAS_DEPENDENCIES",
          message: `Неможливо деактивувати етап: ${activeCriteria.count} активних критеріїв посилаються на нього`,
        }, 400);
      }

      const [updated] = await db
        .update(stages)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(stages.id, id))
        .returning();

      if (!updated) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Етап не знайдено" }, 404);
      }

      return c.json({
        success: true,
        data: { message: "Етап деактивовано" },
      });
    }
  )

  // Batch reorder
  .post(
    "/reorder",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", reorderSchema),
    async (c) => {
      const { orderedIds } = c.req.valid("json");

      await db.transaction(async (tx) => {
        for (let i = 0; i < orderedIds.length; i++) {
          await tx
            .update(stages)
            .set({ sortOrder: i, updatedAt: new Date() })
            .where(eq(stages.id, orderedIds[i]));
        }
      });

      return c.json({ success: true, data: { message: "Порядок оновлено" } });
    }
  );
