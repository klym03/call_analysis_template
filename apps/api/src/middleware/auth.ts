import { Context, Next } from "hono";
import { verify } from "hono/jwt";
import { HTTPException } from "hono/http-exception";
import { env } from "../env.js";
import type { UserRole } from "@repo/shared";

// Extend Hono context with user info
declare module "hono" {
  interface ContextVariableMap {
    user: {
      id: string;
      email: string;
      role: UserRole;
      fullName: string;
    };
  }
}

export async function authMiddleware(c: Context, next: Next) {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new HTTPException(401, { message: "Missing or invalid token" });
  }

  const token = authHeader.slice(7);

  try {
    const payload = (await verify(token, env.JWT_SECRET, "HS256")) as {
      sub: string;
      email: string;
      role: UserRole;
      fullName: string;
    };

    c.set("user", {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      fullName: payload.fullName,
    });

    await next();
  } catch {
    throw new HTTPException(401, { message: "Invalid or expired token" });
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return async (c: Context, next: Next) => {
    const user = c.get("user");
    if (!user || !allowedRoles.includes(user.role)) {
      throw new HTTPException(403, { message: "Insufficient permissions" });
    }
    await next();
  };
}
