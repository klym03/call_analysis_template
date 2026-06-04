import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, asc, and, ne, inArray } from "drizzle-orm";
import { hash } from "bcryptjs";
import { randomUUID } from "crypto";
import { users } from "@repo/db";
import { db } from "../lib/db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";

const SALT_ROUNDS = 10;

// An operator is a `manager` user with an optional Binotel SIP extension.
const createManagerSchema = z.object({
  fullName: z.string().min(1).max(255),
  role: z.literal("manager"),
  sipNumber: z.string().min(1).max(20).optional(),
});

const createAdminSchema = z.object({
  fullName: z.string().min(1).max(255),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["admin", "analyst"]),
});

const createSchema = z.union([createManagerSchema, createAdminSchema]);

const updateSchema = z.object({
  email: z.string().email().optional(),
  fullName: z.string().min(1).max(255).optional(),
  role: z.enum(["admin", "manager", "analyst"]).optional(),
  password: z.string().min(6).optional(),
  sipNumber: z.string().max(20).nullable().optional(),
  isActive: z.boolean().optional(),
});

const userColumns = {
  id: users.id,
  fullName: users.fullName,
  email: users.email,
  role: users.role,
  sipNumber: users.sipNumber,
  isActive: users.isActive,
};

export const managersRouter = new Hono()
  // List users — filterable by role query param
  .get("/", authMiddleware, requireRole("owner", "admin"), async (c) => {
    const roleFilter = c.req.query("role");

    let whereClause;
    if (roleFilter === "manager") {
      whereClause = eq(users.role, "manager");
    } else if (roleFilter === "admin") {
      // "admin" filter returns all non-manager roles
      whereClause = inArray(users.role, ["owner", "admin", "analyst"]);
    }

    const allUsers = await db
      .select(userColumns)
      .from(users)
      .where(whereClause)
      .orderBy(asc(users.fullName));

    return c.json({ success: true, data: allUsers });
  })

  // Get single user
  .get("/:id", authMiddleware, requireRole("owner", "admin"), async (c) => {
    const id = c.req.param("id")!;

    const [user] = await db
      .select(userColumns)
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!user) {
      return c.json({ success: false, error: "NOT_FOUND", message: "Користувача не знайдено" }, 404);
    }

    return c.json({ success: true, data: user });
  })

  // Create user (operator or admin)
  .post(
    "/",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", createSchema),
    async (c) => {
      const body = c.req.valid("json");

      if (body.role === "manager") {
        // Operator: auto-generate email and password (they never log in)
        const autoEmail = `operator-${randomUUID().slice(0, 8)}@internal`;
        const autoPasswordHash = await hash(randomUUID(), SALT_ROUNDS);

        const [newUser] = await db
          .insert(users)
          .values({
            email: autoEmail,
            fullName: body.fullName,
            role: "manager",
            passwordHash: autoPasswordHash,
            sipNumber: body.sipNumber ?? null,
          })
          .returning(userColumns);

        return c.json({ success: true, data: newUser }, 201);
      }

      // Admin/analyst: require email and password
      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, body.email))
        .limit(1);

      if (existing) {
        return c.json({ success: false, error: "EMAIL_EXISTS", message: "Користувач з таким email вже існує" }, 409);
      }

      const passwordHash = await hash(body.password, SALT_ROUNDS);

      const [newUser] = await db
        .insert(users)
        .values({
          email: body.email,
          fullName: body.fullName,
          role: body.role,
          passwordHash,
        })
        .returning(userColumns);

      return c.json({ success: true, data: newUser }, 201);
    }
  )

  // Update user
  .patch(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", updateSchema),
    async (c) => {
      const id = c.req.param("id")!;
      const body = c.req.valid("json");

      // Validate email uniqueness excluding current user
      if (body.email) {
        const [existing] = await db
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.email, body.email), ne(users.id, id)))
          .limit(1);

        if (existing) {
          return c.json({ success: false, error: "EMAIL_EXISTS", message: "Користувач з таким email вже існує" }, 409);
        }
      }

      const { password, ...rest } = body;
      const updateData: Record<string, unknown> = { ...rest, updatedAt: new Date() };

      if (password) {
        updateData.passwordHash = await hash(password, SALT_ROUNDS);
      }

      const [updated] = await db
        .update(users)
        .set(updateData)
        .where(eq(users.id, id))
        .returning(userColumns);

      if (!updated) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Користувача не знайдено" }, 404);
      }

      return c.json({ success: true, data: updated });
    }
  )

  // Hard-delete user
  .delete(
    "/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    async (c) => {
      const id = c.req.param("id")!;
      const currentUser = c.get("user");

      if (currentUser.id === id) {
        return c.json({ success: false, error: "SELF_DELETE", message: "Не можна видалити самого себе" }, 400);
      }

      const [deleted] = await db
        .delete(users)
        .where(eq(users.id, id))
        .returning();

      if (!deleted) {
        return c.json({ success: false, error: "NOT_FOUND", message: "Користувача не знайдено" }, 404);
      }

      return c.json({ success: true, data: { message: "Користувача видалено" } });
    }
  );
