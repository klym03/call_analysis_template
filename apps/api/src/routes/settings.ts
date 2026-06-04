import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { and, eq, isNotNull } from "drizzle-orm";
import { users } from "@repo/db";
import { db } from "../lib/db.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";
import {
  getPollingState,
  updatePollingState,
  poll,
} from "../services/binotel.service.js";
import { BinotelApiClient } from "../lib/binotel.js";
import { env } from "../env.js";

const updatePollingSchema = z.object({
  isEnabled: z.boolean().optional(),
  intervalMinutes: z.number().min(1).max(60).optional(),
  windowHours: z.number().min(1).max(24).optional(),
  maxCallsPerPoll: z.number().min(1).max(200).optional(),
  minCallDuration: z.number().min(0).max(300).optional(),
});

export const settingsRouter = new Hono()
  // Get polling state
  .get(
    "/polling",
    authMiddleware,
    async (c) => {
      const state = await getPollingState();
      return c.json({ success: true, data: state });
    }
  )

  // Update polling config (admin+)
  .put(
    "/polling",
    authMiddleware,
    requireRole("owner", "admin"),
    zValidator("json", updatePollingSchema),
    async (c) => {
      const body = c.req.valid("json");
      await updatePollingState(body);
      const state = await getPollingState();
      return c.json({ success: true, data: state });
    }
  )

  // Trigger manual poll (admin+)
  .post(
    "/polling/test",
    authMiddleware,
    requireRole("owner", "admin"),
    async (c) => {
      const result = await poll();
      return c.json({ success: true, data: result });
    }
  )

  // Test Binotel connection
  .post(
    "/binotel/test",
    authMiddleware,
    requireRole("owner", "admin"),
    async (c) => {
      const key = env.BINOTEL_KEY;
      const secret = env.BINOTEL_SECRET;

      if (!key || !secret) {
        return c.json({
          success: false,
          error: "NOT_CONFIGURED",
          message: "Binotel credentials not set in environment variables",
        }, 400);
      }

      const client = new BinotelApiClient(key, secret);
      const connected = await client.testConnection();

      return c.json({
        success: true,
        data: {
          connected,
          message: connected
            ? "З'єднання з Binotel успішне"
            : "Не вдалося з'єднатися з Binotel",
        },
      });
    }
  )

  // Get operator-extension mappings — operators that have a SIP number
  .get(
    "/extensions",
    authMiddleware,
    async (c) => {
      const rows = await db
        .select({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          binotelExtension: users.sipNumber,
          role: users.role,
        })
        .from(users)
        .where(and(eq(users.role, "manager"), isNotNull(users.sipNumber)))
        .orderBy(users.fullName);

      return c.json({ success: true, data: rows });
    }
  );
