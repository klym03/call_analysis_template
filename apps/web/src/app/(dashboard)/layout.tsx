"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { BRAND } from "@repo/shared";
import { Sidebar } from "@/components/layout/sidebar";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [user, setUser] = useState<{
    fullName: string;
    role: string;
  } | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);

  useEffect(() => {
    const token = localStorage.getItem("token");
    const userData = localStorage.getItem("user");
    if (!token || !userData) {
      router.push("/login");
      return;
    }
    setUser(JSON.parse(userData));
  }, [router]);

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    router.push("/login");
  }

  if (!user) return null;

  return (
    <div className="flex min-h-screen md:h-screen">
      <Sidebar
        user={user}
        onLogout={handleLogout}
        open={drawerOpen}
        onClose={closeDrawer}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-gray-200 bg-white/95 px-4 py-3 backdrop-blur safe-top md:hidden">
          <button
            type="button"
            onClick={openDrawer}
            className="-ml-1 inline-flex h-9 w-9 items-center justify-center rounded-md text-gray-700 hover:bg-gray-100"
            aria-label="Відкрити меню"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold">{BRAND.name}</span>
        </header>

        <main className="flex-1 overflow-auto bg-gray-50/50 p-4 safe-bottom md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
