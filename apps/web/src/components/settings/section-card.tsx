"use client";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Shared layout primitive for the System / Binotel panels — guarantees both
 * tabs use the same section header pattern (small icon, uppercase title,
 * optional subtitle) and the same card chrome (rounded, subtle shadow,
 * overflow-hidden so internal dividers reach the edges).
 */
export function SectionCard({
  icon,
  title,
  subtitle,
  bodyClassName,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  /** Optional override for the body wrapper — set to `p-0` for full-bleed lists. */
  bodyClassName?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="overflow-hidden shadow-sm">
      <div className="flex items-baseline gap-3 border-b bg-muted/30 px-4 py-2.5">
        <span className="flex h-5 w-5 shrink-0 translate-y-0.5 items-center justify-center rounded-md bg-primary/10 text-primary">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide">{title}</h3>
          {subtitle && (
            <p className="text-[11px] text-muted-foreground">{subtitle}</p>
          )}
        </div>
      </div>
      <CardContent className={cn("p-4", bodyClassName)}>{children}</CardContent>
    </Card>
  );
}
