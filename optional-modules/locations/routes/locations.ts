import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, and, count, ne } from "drizzle-orm";
import { locations, sipLines, users } from "@repo/db";
import { db } from "../lib/db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";

const SLUG_REGEX = /^[a-z0-9-]+$/;

const providerSchema = z.enum(["binotel", "ringostat"]);

const createSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(
      SLUG_REGEX,
      "Slug must contain only lowercase letters, numbers, and hyphens"
    ),
  isCallCenter: z.boolean().optional(),
  provider: providerSchema.optional(),
});

const updateSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  slug: z
    .string()
    .min(1)
    .max(100)
    .regex(
      SLUG_REGEX,
      "Slug must contain only lowercase letters, numbers, and hyphens"
    )
    .optional(),
  isCallCenter: z.boolean().optional(),
  isActive: z.boolean().optional(),
  provider: providerSchema.optional(),
});

const addSipLineSchema = z.object({
  sipNumber: z.string().min(1).max(20),
  userId: z.string().uuid().nullable().optional(),
});

const updateSipLineSchema = z.object({
  userId: z.string().uuid().nullable(),
});

export const locationsRouter = new Hono()
  // List all locations with SIP lines and manager count
  .get("/", authMiddleware, async (c) => {
    const allLocations = await db
      .select({
        id: locations.id,
        name: locations.name,
        slug: locations.slug,
        isCallCenter: locations.isCallCenter,
        isActive: locations.isActive,
        provider: locations.provider,
        createdAt: locations.createdAt,
        updatedAt: locations.updatedAt,
      })
      .from(locations)
      .orderBy(locations.name);

    const result = await Promise.all(
      allLocations.map(async (loc) => {
        const locationSips = await db
          .select({
            id: sipLines.id,
            sipNumber: sipLines.sipNumber,
            userId: sipLines.userId,
          })
          .from(sipLines)
          .where(eq(sipLines.locationId, loc.id));

        const [managerCountResult] = await db
          .select({ count: count() })
          .from(users)
          .where(
            and(
              eq(users.locationId, loc.id),
              eq(users.role, "manager")
            )
          );

        return {
          ...loc,
          sipLines: locationSips,
          managerCount: managerCountResult?.count ?? 0,
        };
      })
    );

    return c.json({ success: true, data: result });
  })

  // Create location
  .post(
    "/",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", createSchema),
    async (c) => {
      const body = c.req.valid("json");

      // Validate slug uniqueness
      const [existing] = await db
        .select({ id: locations.id })
        .from(locations)
        .where(eq(locations.slug, body.slug))
        .limit(1);

      if (existing) {
        return c.json(
          {
            success: false,
            error: "CONFLICT",
            message: "Локація з таким slug вже існує",
          },
          409
        );
      }

      const [newLocation] = await db
        .insert(locations)
        .values(body)
        .returning();

      return c.json({ success: true, data: newLocation }, 201);
    }
  )

  // Update location
  .put(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", updateSchema),
    async (c) => {
      const id = c.req.param("id")!;
      const body = c.req.valid("json");

      // Validate slug uniqueness if changing
      if (body.slug) {
        const [existing] = await db
          .select({ id: locations.id })
          .from(locations)
          .where(and(eq(locations.slug, body.slug), ne(locations.id, id)))
          .limit(1);

        if (existing) {
          return c.json(
            {
              success: false,
              error: "CONFLICT",
              message: "Локація з таким slug вже існує",
            },
            409
          );
        }
      }

      const [updated] = await db
        .update(locations)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(locations.id, id))
        .returning();

      if (!updated) {
        return c.json(
          {
            success: false,
            error: "NOT_FOUND",
            message: "Локацію не знайдено",
          },
          404
        );
      }

      return c.json({ success: true, data: updated });
    }
  )

  // Delete location (hard delete — cascades SIP lines, nullifies calls/users locationId)
  .delete(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    async (c) => {
      const id = c.req.param("id")!;

      const [deleted] = await db
        .delete(locations)
        .where(eq(locations.id, id))
        .returning();

      if (!deleted) {
        return c.json(
          {
            success: false,
            error: "NOT_FOUND",
            message: "Локацію не знайдено",
          },
          404
        );
      }

      return c.json({
        success: true,
        data: { message: "Локацію видалено" },
      });
    }
  )

  // Add SIP line to location (optionally bound to an operator)
  .post(
    "/:id/sip-lines",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", addSipLineSchema),
    async (c) => {
      const locationId = c.req.param("id")!;
      const body = c.req.valid("json");

      // Verify location exists
      const [location] = await db
        .select({ id: locations.id })
        .from(locations)
        .where(eq(locations.id, locationId))
        .limit(1);

      if (!location) {
        return c.json(
          { success: false, error: "NOT_FOUND", message: "Локацію не знайдено" },
          404
        );
      }

      // If userId is provided, validate the user exists, is active, and belongs
      // to this location. Cross-location operator bindings are rejected.
      if (body.userId) {
        const [user] = await db
          .select({ id: users.id, locationId: users.locationId, isActive: users.isActive })
          .from(users)
          .where(eq(users.id, body.userId))
          .limit(1);

        if (!user || !user.isActive) {
          return c.json(
            { success: false, error: "NOT_FOUND", message: "Оператора не знайдено" },
            404
          );
        }
        if (user.locationId !== locationId) {
          return c.json(
            {
              success: false,
              error: "BAD_REQUEST",
              message: "Оператор належить іншій локації",
            },
            400
          );
        }
      }

      // Check SIP number uniqueness
      const [existingSip] = await db
        .select({ id: sipLines.id })
        .from(sipLines)
        .where(eq(sipLines.sipNumber, body.sipNumber))
        .limit(1);

      if (existingSip) {
        return c.json(
          { success: false, error: "CONFLICT", message: "SIP-номер вже використовується" },
          409
        );
      }

      // Unique user_id at DB level — if this operator already owns a SIP, 409.
      if (body.userId) {
        const [existingForUser] = await db
          .select({ id: sipLines.id })
          .from(sipLines)
          .where(eq(sipLines.userId, body.userId))
          .limit(1);

        if (existingForUser) {
          return c.json(
            {
              success: false,
              error: "CONFLICT",
              message: "Оператор уже привʼязаний до іншої SIP-лінії",
            },
            409
          );
        }
      }

      const [newSipLine] = await db
        .insert(sipLines)
        .values({
          locationId,
          sipNumber: body.sipNumber,
          userId: body.userId ?? null,
        })
        .returning();

      return c.json({ success: true, data: newSipLine }, 201);
    }
  )

  // Bind/unbind the operator on an existing SIP line
  .patch(
    "/:id/sip-lines/:sipLineId",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", updateSipLineSchema),
    async (c) => {
      const locationId = c.req.param("id")!;
      const sipLineId = c.req.param("sipLineId")!;
      const { userId } = c.req.valid("json");

      if (userId) {
        const [user] = await db
          .select({ id: users.id, locationId: users.locationId, isActive: users.isActive })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);

        if (!user || !user.isActive) {
          return c.json(
            { success: false, error: "NOT_FOUND", message: "Оператора не знайдено" },
            404
          );
        }
        if (user.locationId !== locationId) {
          return c.json(
            {
              success: false,
              error: "BAD_REQUEST",
              message: "Оператор належить іншій локації",
            },
            400
          );
        }

        // Reject if this operator already owns a *different* SIP line
        const [existingForUser] = await db
          .select({ id: sipLines.id })
          .from(sipLines)
          .where(and(eq(sipLines.userId, userId), ne(sipLines.id, sipLineId)))
          .limit(1);

        if (existingForUser) {
          return c.json(
            {
              success: false,
              error: "CONFLICT",
              message: "Оператор уже привʼязаний до іншої SIP-лінії",
            },
            409
          );
        }
      }

      const [updated] = await db
        .update(sipLines)
        .set({ userId: userId ?? null })
        .where(and(eq(sipLines.id, sipLineId), eq(sipLines.locationId, locationId)))
        .returning();

      if (!updated) {
        return c.json(
          { success: false, error: "NOT_FOUND", message: "SIP-лінію не знайдено" },
          404
        );
      }

      return c.json({ success: true, data: updated });
    }
  )

  // Remove SIP line from location
  .delete(
    "/:id/sip-lines/:sipLineId",
    authMiddleware,
    requireRole("owner", "admin"),
    async (c) => {
      const locationId = c.req.param("id")!;
      const sipLineId = c.req.param("sipLineId")!;

      const [deleted] = await db
        .delete(sipLines)
        .where(
          and(
            eq(sipLines.id, sipLineId),
            eq(sipLines.locationId, locationId)
          )
        )
        .returning();

      if (!deleted) {
        return c.json(
          { success: false, error: "NOT_FOUND", message: "SIP-лінію не знайдено" },
          404
        );
      }

      return c.json({
        success: true,
        data: { message: "SIP-лінію видалено" },
      });
    }
  );
