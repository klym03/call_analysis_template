"use client";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

// One-shot guard so concurrent failing requests don't stack toasts/redirects.
let isRedirectingOnAuth = false;

function handleAuthExpiry() {
  if (typeof window === "undefined" || isRedirectingOnAuth) return;
  isRedirectingOnAuth = true;
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  } catch {
    // Storage might be disabled — ignore.
  }
  // Lazy-load toast to avoid a top-level "sonner" dep in a utility module.
  import("sonner")
    .then(({ toast }) => toast.error("Сесiя закiнчилась. Увiйдiть знову."))
    .catch(() => void 0);
  // Preserve the deep link so user returns to the right place after login.
  const next = encodeURIComponent(window.location.pathname + window.location.search);
  window.location.href = `/login?next=${next}`;
}

export async function apiFetch<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    ...(options?.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  if (
    options?.method &&
    ["POST", "PUT", "PATCH"].includes(options.method) &&
    !(options.body instanceof FormData)
  ) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  // Unauthorized → session expired / token invalid → boot user to login.
  if (res.status === 401) {
    handleAuthExpiry();
    throw new Error("Сесiя закiнчилась");
  }

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data.message || `API error: ${res.status}`);
  }

  return data;
}

// Authed file download (e.g. CSV export). Fetches with the bearer token, then
// triggers a browser download of the response body as `filename`.
export async function apiDownload(path: string, filename: string): Promise<void> {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (res.status === 401) {
    handleAuthExpiry();
    throw new Error("Сесiя закiнчилась");
  }
  if (!res.ok) {
    throw new Error(`Помилка експорту: ${res.status}`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
