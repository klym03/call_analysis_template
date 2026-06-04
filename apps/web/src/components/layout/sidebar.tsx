"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  LayoutDashboard,
  Phone,
  Settings,
  LogOut,
} from "lucide-react";
import { BRAND } from "@repo/shared";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { USER_ROLE_LABELS } from "@repo/shared";

const navItems = [
  { href: "/", label: "Огляд", icon: LayoutDashboard },
  { href: "/calls", label: "Дзвінки", icon: Phone },
  { href: "/settings", label: "Налаштування", icon: Settings },
];

interface SidebarProps {
  user: {
    fullName: string;
    role: string;
  };
  onLogout: () => void;
  open?: boolean;
  onClose?: () => void;
}

export function Sidebar({ user, onLogout, open = false, onClose }: SidebarProps) {
  const pathname = usePathname();
  const prevPathname = useRef(pathname);

  // Auto-close drawer ONLY when pathname actually changes — not on every render.
  // (onClose is recreated each render, so we must not depend on it here.)
  useEffect(() => {
    if (prevPathname.current !== pathname) {
      prevPathname.current = pathname;
      onClose?.();
    }
  }, [pathname, onClose]);

  // Lock body scroll while drawer is open on mobile
  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  return (
    <>
      {/* Mobile overlay */}
      <div
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity md:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        aria-hidden="true"
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-gray-200 bg-white transition-transform safe-top safe-bottom",
          "md:static md:z-auto md:w-60 md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full md:translate-x-0",
        )}
      >
        <div className="border-b border-gray-200 p-4">
          <h1 className="text-lg font-bold">{BRAND.name}</h1>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm transition-colors",
                  isActive
                    ? "bg-blue-50 font-medium text-blue-700"
                    : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-gray-200 p-4">
          <div className="mb-1 truncate text-sm font-medium">{user.fullName}</div>
          <div className="mb-3 text-xs text-gray-500">
            {USER_ROLE_LABELS[user.role] ?? user.role}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={onLogout}
          >
            <LogOut className="h-4 w-4" />
            Вийти
          </Button>
        </div>
      </aside>
    </>
  );
}
