import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { sign } from "hono/jwt";
import { hash, compare } from "bcryptjs";
import { eq } from "drizzle-orm";
import { users } from "@repo/db";
import { db } from "../lib/db.js";
import { env } from "../env.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  fullName: z.string().min(1),
  role: z.enum(["owner", "admin", "manager", "analyst"]).default("analyst"),
});

const updateUserSchema = z.object({
  fullName: z.string().min(1).optional(),
  role: z.enum(["owner", "admin", "manager", "analyst"]).optional(),
  isActive: z.boolean().optional(),
});

export const authRouter = new Hono()
  // Login
  .post("/login", zValidator("json", loginSchema), async (c) => {
    const { email, password } = c.req.valid("json");

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, email));

    if (!user || !(await compare(password, user.passwordHash))) {
      return c.json({ success: false, error: "INVALID_CREDENTIALS", message: "Невірний email або пароль" }, 401);
    }

    if (!user.isActive) {
      return c.json({ success: false, error: "USER_INACTIVE", message: "Обліковий запис деактивовано" }, 403);
    }

    const token = await sign(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        fullName: user.fullName,
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7, // 7d
      },
      env.JWT_SECRET
    );

    return c.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        },
      },
    });
  })

  // Get current user
  .get("/me", authMiddleware, async (c) => {
    const currentUser = c.get("user");
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, currentUser.id));

    if (!user) {
      return c.json({ success: false, error: "USER_NOT_FOUND", message: "Користувача не знайдено" }, 404);
    }

    return c.json({ success: true, data: user });
  })

  // List users (admin+)
  .get("/users", authMiddleware, requireRole("owner", "admin"), async (c) => {
    const allUsers = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(users.createdAt);

    return c.json({ success: true, data: allUsers });
  })

  // Create user (admin+)
  .post(
    "/users",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", createUserSchema),
    async (c) => {
      const body = c.req.valid("json");

      // Check if email already exists
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, body.email));

      if (existing.length > 0) {
        return c.json({ success: false, error: "EMAIL_EXISTS", message: "Користувач з таким email вже існує" }, 409);
      }

      const passwordHash = await hash(body.password, 10);
      const [newUser] = await db
        .insert(users)
        .values({
          email: body.email,
          passwordHash,
          fullName: body.fullName,
          role: body.role,
        })
        .returning({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
        });

      return c.json({ success: true, data: newUser }, 201);
    }
  )

  // Update user (admin+)
  .patch(
    "/users/:id",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", updateUserSchema),
    async (c) => {
      const userId = c.req.param("id");
      const body = c.req.valid("json");

      const [updated] = await db
        .update(users)
        .set({ ...body, updatedAt: new Date() })
        .where(eq(users.id, userId))
        .returning({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          isActive: users.isActive,
        });

      if (!updated) {
        return c.json({ success: false, error: "USER_NOT_FOUND", message: "Користувача не знайдено" }, 404);
      }

      return c.json({ success: true, data: updated });
    }
  );
