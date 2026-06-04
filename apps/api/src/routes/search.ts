import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { eq, ilike, or } from "drizzle-orm";
import { calls, criteria, stages, users } from "@repo/db";
import { db } from "../lib/db.js";
import { authMiddleware } from "../middleware/auth.js";

const searchSchema = z.object({
  q: z.string().min(1).max(200),
  limit: z.coerce.number().min(1).max(10).default(5),
});

export const searchRouter = new Hono().get(
  "/",
  authMiddleware,
  zValidator("query", searchSchema),
  async (c) => {
    const { q, limit } = c.req.valid("query");
    const pattern = `%${q}%`;

    const [callResults, criteriaResults, userResults] = await Promise.all([
      db
        .select({
          id: calls.id,
          externalNumber: calls.externalNumber,
          direction: calls.direction,
          overallScore: calls.overallScore,
          createdAt: calls.createdAt,
        })
        .from(calls)
        .where(ilike(calls.externalNumber, pattern))
        .limit(limit),

      db
        .select({
          id: criteria.id,
          name: criteria.name,
          stageName: stages.name,
        })
        .from(criteria)
        .leftJoin(stages, eq(criteria.stageId, stages.id))
        .where(or(ilike(criteria.name, pattern), ilike(criteria.description, pattern)))
        .limit(limit),

      db
        .select({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
        })
        .from(users)
        .where(or(ilike(users.fullName, pattern), ilike(users.email, pattern)))
        .limit(limit),
    ]);

    return c.json({
      success: true,
      data: {
        calls: callResults,
        criteria: criteriaResults,
        users: userResults,
      },
    });
  }
);
