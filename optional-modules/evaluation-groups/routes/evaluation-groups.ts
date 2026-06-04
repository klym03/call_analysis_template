import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, and, ne } from "drizzle-orm";
import { evaluationGroups, evaluationGroupStages, stages } from "@repo/db";
import { db } from "../lib/db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";

const SLUG_REGEX = /^[a-z0-9-]+$/;
const CONDITION_TYPE_REGEX = /^[a-z0-9_]+$/;

const roleSchema = z.enum(["bm", "kc"]);

const createSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(100).regex(SLUG_REGEX, "Slug must be lowercase alphanumeric with hyphens"),
  description: z.string().optional(),
  role: roleSchema.default("bm"),
  sortOrder: z.number().int().default(0),
});

const updateSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  slug: z.string().min(1).max(100).regex(SLUG_REGEX, "Slug must be lowercase alphanumeric with hyphens").optional(),
  description: z.string().nullable().optional(),
  role: roleSchema.optional(),
  sortOrder: z.number().int().optional(),
});

const stageMappingSchema = z.object({
  stages: z.array(
    z.object({
      stageId: z.string().uuid(),
      isAlways: z.boolean(),
      conditionType: z.string().regex(CONDITION_TYPE_REGEX, "Must be lowercase alphanumeric with underscores").optional(),
      conditionDescription: z.string().optional(),
    }).refine(
      (data) => !data.conditionType || data.conditionDescription,
      { message: "conditionDescription is required when conditionType is provided" }
    )
  ),
});

async function fetchGroupWithStages(groupId: string) {
  const group = await db
    .select()
    .from(evaluationGroups)
    .where(and(eq(evaluationGroups.id, groupId), eq(evaluationGroups.isActive, true)))
    .limit(1);

  if (!group.length) return null;

  const groupStages = await db
    .select({
      stageId: evaluationGroupStages.stageId,
      stageName: stages.name,
      stageSlug: stages.slug,
      isAlways: evaluationGroupStages.isAlways,
      conditionType: evaluationGroupStages.conditionType,
      conditionDescription: evaluationGroupStages.conditionDescription,
    })
    .from(evaluationGroupStages)
    .innerJoin(stages, eq(evaluationGroupStages.stageId, stages.id))
    .where(eq(evaluationGroupStages.groupId, groupId));

  return { ...group[0], stages: groupStages };
}

export const evaluationGroupsRouter = new Hono()
  // List all active groups with stage mappings
  .get("/", authMiddleware, async (c) => {
    const allGroups = await db
      .select()
      .from(evaluationGroups)
      .orderBy(evaluationGroups.sortOrder);

    const result = await Promise.all(
      allGroups.map(async (group) => {
        const groupStages = await db
          .select({
            stageId: evaluationGroupStages.stageId,
            stageName: stages.name,
            stageSlug: stages.slug,
            isAlways: evaluationGroupStages.isAlways,
            conditionType: evaluationGroupStages.conditionType,
            conditionDescription: evaluationGroupStages.conditionDescription,
          })
          .from(evaluationGroupStages)
          .innerJoin(stages, eq(evaluationGroupStages.stageId, stages.id))
          .where(eq(evaluationGroupStages.groupId, group.id));

        return { ...group, stages: groupStages };
      })
    );

    return c.json({ success: true, data: result });
  })

  // Get single group with stages
  .get("/:id", authMiddleware, async (c) => {
    const id = c.req.param("id")!;
    const group = await fetchGroupWithStages(id);

    if (!group) {
      return c.json({ success: false, error: "NOT_FOUND", message: "Групу оцінювання не знайдено" }, 404);
    }

    return c.json({ success: true, data: group });
  })

  // Create group
  .post(
    "/",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", createSchema),
    async (c) => {
      const body = c.req.valid("json");

      // Validate slug uniqueness
      const existingSlug = await db
        .select({ id: evaluationGroups.id })
        .from(evaluationGroups)
        .where(eq(evaluationGroups.slug, body.slug))
        .limit(1);

      if (existingSlug.length) {
        return c.json({ success: false, error: "SLUG_EXISTS", message: "Група з таким slug вже існує" }, 409);
      }

      const [newGroup] = await db
        .insert(evaluationGroups)
        .values(body)
        .returning();

      return c.json({ success: true, data: newGroup }, 201);
    }
  )

  // Update group
  .patch(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", updateSchema),
    async (c) => {
      const id = c.req.param("id")!;
      const body = c.req.valid("json");

      // Validate slug uniqueness if changing
      if (body.slug) {
        const existingSlug = await db
          .select({ id: evaluationGroups.id })
          .from(evaluationGroups)
          .where(and(eq(evaluationGroups.slug, body.slug), ne(evaluationGroups.id, id)))
          .limit(1);

        if (existingSlug.length) {
          return c.json({ success: false, error: "SLUG_EXISTS", message: "Група з таким slug вже існує" }, 409);
        }
      }

      const [updated] = await db
        .update(evaluationGroups)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(evaluationGroups.id, id))
        .returning();

      if (!updated) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Групу оцінювання не знайдено" }, 404);
      }

      return c.json({ success: true, data: updated });
    }
  )

  // Hard-delete group
  .delete(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    async (c) => {
      const id = c.req.param("id")!;

      const [existing] = await db
        .select({ id: evaluationGroups.id })
        .from(evaluationGroups)
        .where(eq(evaluationGroups.id, id))
        .limit(1);

      if (!existing) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Групу оцінювання не знайдено" }, 404);
      }

      await db.transaction(async (tx) => {
        await tx
          .delete(evaluationGroupStages)
          .where(eq(evaluationGroupStages.groupId, id));
        await tx
          .delete(evaluationGroups)
          .where(eq(evaluationGroups.id, id));
      });

      return c.json({ success: true, data: { message: "Групу оцінювання видалено" } });
    }
  )

  // Replace all stage mappings for a group
  .put(
    "/:id/stages",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", stageMappingSchema),
    async (c) => {
      const id = c.req.param("id")!;
      const { stages: stageMappings } = c.req.valid("json");

      // Verify group exists
      const group = await db
        .select({ id: evaluationGroups.id })
        .from(evaluationGroups)
        .where(eq(evaluationGroups.id, id))
        .limit(1);

      if (!group.length) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Групу оцінювання не знайдено" }, 404);
      }

      // Validate all stageIds exist
      if (stageMappings.length > 0) {
        const stageIds = stageMappings.map((s) => s.stageId);
        const existingStages = await db
          .select({ id: stages.id })
          .from(stages)
          .where(eq(stages.isActive, true));

        const existingIds = new Set(existingStages.map((s) => s.id));
        const invalidIds = stageIds.filter((id) => !existingIds.has(id));

        if (invalidIds.length) {
          return c.json({
            success: false,
            error: "INVALID_STAGE_IDS",
            message: `Етапи не знайдено: ${invalidIds.join(", ")}`,
          }, 400);
        }
      }

      // Transaction: delete existing, insert new
      await db.transaction(async (tx) => {
        await tx
          .delete(evaluationGroupStages)
          .where(eq(evaluationGroupStages.groupId, id));

        if (stageMappings.length > 0) {
          await tx.insert(evaluationGroupStages).values(
            stageMappings.map((s) => ({
              groupId: id,
              stageId: s.stageId,
              isAlways: s.isAlways,
              conditionType: s.conditionType ?? null,
              conditionDescription: s.conditionDescription ?? null,
            }))
          );
        }
      });

      // Return updated group with stages
      const result = await fetchGroupWithStages(id);
      return c.json({ success: true, data: result });
    }
  );
