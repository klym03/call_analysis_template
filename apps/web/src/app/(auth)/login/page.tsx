"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PhoneCall } from "lucide-react";
import { BRAND } from "@repo/shared";
import { api } from "@/lib/api-client";

function isSafeRedirect(path: string | null): string {
  if (!path) return "/";
  // Only allow internal same-origin relative paths to avoid open-redirect vector.
  if (!path.startsWith("/") || path.startsWith("//")) return "/";
  return path;
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = isSafeRedirect(searchParams.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await api.api.auth.login.$post({
        json: { email, password },
      });
      const data = await res.json();

      if (!res.ok || !("data" in data)) {
        setError("message" in data ? data.message : "Помилка авторизації");
        return;
      }

      localStorage.setItem("token", data.data.token);
      localStorage.setItem("user", JSON.stringify(data.data.user));
      router.push(nextPath);
    } catch {
      setError("Не вдалося з'єднатися з сервером");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-blue-50/70 px-4">
      <div className="w-full max-w-sm">
        {/* Brand */}
        <div className="mb-7 flex flex-col items-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/25">
            <PhoneCall className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">{BRAND.name}</h1>
          <p className="mt-1 text-sm text-gray-500">Аналізатор дзвінків</p>
        </div>

        <div className="rounded-2xl border border-gray-100 bg-white p-7 shadow-xl shadow-gray-900/5">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg border border-red-100 bg-red-50 p-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="mb-1.5 block text-sm font-medium text-gray-700"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3.5 text-sm transition-colors placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                placeholder={BRAND.loginEmailPlaceholder}
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-1.5 block text-sm font-medium text-gray-700"
              >
                Пароль
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-11 w-full rounded-lg border border-gray-300 bg-white px-3.5 text-sm transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-11 w-full rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-60"
            >
              {loading ? "Вхід..." : "Увійти"}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-xs text-gray-400">
          {BRAND.name} — {BRAND.tagline}
        </p>
      </div>
    </div>
  );
}
