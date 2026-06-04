import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { compress } from "hono/compress";
import { HTTPException } from "hono/http-exception";
import { authRouter } from "./routes/auth.js";
import { settingsRouter } from "./routes/settings.js";
import { callsRouter } from "./routes/calls.js";
import { criteriaRouter } from "./routes/criteria.js";
import { stagesRouter } from "./routes/stages.js";
import { analyticsRouter } from "./routes/analytics.js";
import { searchRouter } from "./routes/search.js";
import { managersRouter } from "./routes/managers.js";
import { systemRouter } from "./routes/system.js";
import { binotelRouter } from "./routes/binotel.js";

export function createApp(frontendUrl: string) {
  const app = new Hono()
    .use("*", logger())
    .use("*", compress())
    .use(
      "*",
      cors({
        origin: [frontendUrl],
        allowHeaders: ["Content-Type", "Authorization"],
        allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        credentials: true,
      })
    )
    .onError((err, c) => {
      if (err instanceof HTTPException) {
        return c.json(
          { success: false, error: err.message, message: err.message },
          err.status
        );
      }
      console.error("Unhandled error:", err);
      return c.json(
        { success: false, error: "INTERNAL_ERROR", message: "Внутрішня помилка сервера" },
        500
      );
    })
    .get("/api/health", (c) =>
      c.json({ status: "ok", timestamp: new Date().toISOString() })
    )
    .route("/api/auth", authRouter)
    .route("/api/settings", settingsRouter)
    .route("/api/calls", callsRouter)
    .route("/api/criteria", criteriaRouter)
    .route("/api/stages", stagesRouter)
    .route("/api/analytics", analyticsRouter)
    .route("/api/search", searchRouter)
    .route("/api/managers", managersRouter)
    .route("/api/system", systemRouter)
    .route("/api/binotel", binotelRouter);

  return app;
}

// Type for RPC client — use a dummy instance for type inference
const _app = createApp("");
export type AppType = typeof _app;
