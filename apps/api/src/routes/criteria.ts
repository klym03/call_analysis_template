import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, inArray } from "drizzle-orm";
import { criteria, stages } from "@repo/db";
import { db } from "../lib/db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";

const directionSchema = z.enum(["all", "incoming", "outgoing"]);

const createSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  stageId: z.string().uuid().optional(),
  promptHint: z.string().optional(),
  appliesToDirection: directionSchema.default("all"),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

const updateSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().nullable().optional(),
  stageId: z.string().uuid().nullable().optional(),
  promptHint: z.string().nullable().optional(),
  appliesToDirection: directionSchema.optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

const bulkDirectionSchema = z.object({
  ids: z.array(z.string().uuid()).min(1),
  appliesToDirection: directionSchema,
});

const reorderSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().uuid(),
      sortOrder: z.number().int(),
    })
  ),
});

export const criteriaRouter = new Hono()
  // List all criteria with stage info
  .get("/", authMiddleware, async (c) => {
    const allCriteria = await db
      .select({
        id: criteria.id,
        name: criteria.name,
        description: criteria.description,
        stageId: criteria.stageId,
        stageName: stages.name,
        promptHint: criteria.promptHint,
        appliesToDirection: criteria.appliesToDirection,
        isActive: criteria.isActive,
        sortOrder: criteria.sortOrder,
        createdAt: criteria.createdAt,
        updatedAt: criteria.updatedAt,
      })
      .from(criteria)
      .leftJoin(stages, eq(criteria.stageId, stages.id))
      .orderBy(criteria.sortOrder);

    return c.json({ success: true, data: allCriteria });
  })

  // Create criterion
  .post(
    "/",
    authMiddleware,
    requireRole("owner", "admin", "manager"),
    zValidator("json", createSchema),
    async (c) => {
      const body = c.req.valid("json");

      // Validate stageId exists
      if (body.stageId) {
        const stage = await db
          .select({ id: stages.id })
          .from(stages)
          .where(eq(stages.id, body.stageId))
          .limit(1);

        if (!stage.length) {
          return c.json({ success: false, error: "INVALID_STAGE", message: "Етап не знайдено" }, 400);
        }
      }

      const [newCriterion] = await db
        .insert(criteria)
        .values(body)
        .returning();

      return c.json({ success: true, data: newCriterion }, 201);
    }
  )

  // Update criterion
  .patch(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin", "manager"),
    zValidator("json", updateSchema),
    async (c) => {
      const id = c.req.param("id")!;
      const body = c.req.valid("json");

      // Validate stageId exists if provided (and not null)
      if (body.stageId) {
        const stage = await db
          .select({ id: stages.id })
          .from(stages)
          .where(eq(stages.id, body.stageId))
          .limit(1);

        if (!stage.length) {
          return c.json({ success: false, error: "INVALID_STAGE", message: "Етап не знайдено" }, 400);
        }
      }

      const [updated] = await db
        .update(criteria)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(criteria.id, id))
        .returning();

      if (!updated) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Критерій не знайдено" }, 404);
      }

      return c.json({ success: true, data: updated });
    }
  )

  // Delete criterion (admin+ only, restricted by FK)
  .delete(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    async (c) => {
      const id = c.req.param("id")!;

      // Soft-delete: deactivate instead of deleting to preserve history
      const [updated] = await db
        .update(criteria)
        .set({ isActive: false, updatedAt: new Date() })
        .where(eq(criteria.id, id))
        .returning();

      if (!updated) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Критерій не знайдено" }, 404);
      }

      return c.json({ success: true, data: { message: "Критерій деактивовано" } });
    }
  )

  // Batch reorder
  .post(
    "/reorder",
    authMiddleware,
    requireRole("owner", "admin", "manager"),
    zValidator("json", reorderSchema),
    async (c) => {
      const { items } = c.req.valid("json");

      await db.transaction(async (tx) => {
        for (const item of items) {
          await tx
            .update(criteria)
            .set({ sortOrder: item.sortOrder, updatedAt: new Date() })
            .where(eq(criteria.id, item.id));
        }
      });

      return c.json({ success: true, data: { message: "Порядок оновлено" } });
    }
  )

  // Bulk-set direction for many criteria at once
  .post(
    "/bulk-direction",
    authMiddleware,
    requireRole("owner", "admin", "manager"),
    zValidator("json", bulkDirectionSchema),
    async (c) => {
      const { ids, appliesToDirection } = c.req.valid("json");

      const updated = await db
        .update(criteria)
        .set({ appliesToDirection, updatedAt: new Date() })
        .where(inArray(criteria.id, ids))
        .returning({ id: criteria.id });

      return c.json({ success: true, data: { updated: updated.length } });
    }
  );
