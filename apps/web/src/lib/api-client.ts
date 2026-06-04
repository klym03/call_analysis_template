import { hc } from "hono/client";
import type { AppType } from "@repo/api/app";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

export const api = hc<AppType>(
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001",
  {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => {
      const token = getToken();
      const headers = new Headers(init?.headers);
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      return fetch(input, { ...init, headers });
    },
  }
);
