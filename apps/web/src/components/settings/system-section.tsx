"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { SystemTab } from "./system-tab";
import { ConnectionTab } from "./connection-tab";

type SubTab = "system" | "binotel";

const SUB_TABS: Array<{ key: SubTab; label: string }> = [
  { key: "system", label: "Система" },
  { key: "binotel", label: "Binotel" },
];

export function SystemSection() {
  const [active, setActive] = useState<SubTab>("system");

  return (
    <div className="space-y-5">
      <div className="inline-flex items-center gap-1 overflow-x-auto rounded-lg border bg-muted/40 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {SUB_TABS.map((t) => {
          const isActive = active === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActive(t.key)}
              className={cn(
                "whitespace-nowrap rounded-md px-3.5 py-1 text-sm font-medium transition-colors cursor-pointer",
                isActive
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {active === "system" && <SystemTab />}
      {active === "binotel" && <ConnectionTab />}
    </div>
  );
}
