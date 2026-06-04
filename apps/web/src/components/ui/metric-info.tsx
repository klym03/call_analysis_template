"use client";

import { useEffect, useRef, useState } from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

interface MetricInfoProps {
  title?: string;
  children: React.ReactNode;
  className?: string;
  /** Where the popover should open relative to the icon */
  side?: "top" | "bottom";
}

/**
 * Small inline info icon that toggles a rich popover explaining an analytics
 * metric. Click-to-open (mobile-friendly); closes on outside click or Escape.
 */
export function MetricInfo({
  title,
  children,
  className,
  side = "bottom",
}: MetricInfoProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className={cn("relative inline-flex align-middle", className)}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label="Як це рахується"
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground/60 transition-colors hover:text-foreground"
      >
        <Info className="h-3.5 w-3.5" />
      </button>
      {open && (
        <div
          className={cn(
            "absolute z-50 w-72 rounded-lg border border-border/60 bg-popover p-3 text-[12px] leading-relaxed text-popover-foreground shadow-lg",
            side === "bottom" ? "left-0 top-5" : "left-0 bottom-5",
          )}
          onClick={(e) => e.stopPropagation()}
        >
          {title && (
            <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {title}
            </div>
          )}
          <div className="space-y-1.5 text-foreground/90">{children}</div>
        </div>
      )}
    </span>
  );
}
