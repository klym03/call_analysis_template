"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CallStatusBadge } from "@/components/calls/call-status-badge";
import { CallScoreBadge } from "@/components/calls/call-score-badge";
import {
  formatDuration,
  formatPhoneNumber,
} from "@repo/shared";

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = String(d.getFullYear()).slice(2);
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}.${mm}.${yy} ${hh}:${mi}`;
}

export interface CallCardItem {
  id: string;
  externalNumber: string | null;
  direction: string | null;
  durationSeconds: number | null;
  status: string;
  sipNumber: string | null;
  overallScore: number | null;
  scoreZone: string | null;
  createdAt: string;
  managerName: string | null;
}

interface CallCardProps {
  call: CallCardItem;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onDelete: (id: string) => void;
}

export function CallCard({
  call,
  selected,
  onToggleSelect,
  onDelete,
}: CallCardProps) {
  const phoneLabel =
    formatPhoneNumber(call.externalNumber) || call.id.slice(0, 8);

  return (
    <div
      className={`relative rounded-lg border bg-card p-3 transition-colors ${
        selected ? "border-primary/60 bg-primary/5" : "hover:bg-muted/30"
      }`}
    >
      <div className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(call.id)}
          onClick={(e) => e.stopPropagation()}
          className="mt-1 h-4 w-4 shrink-0"
          aria-label="Вибрати дзвінок"
        />

        <Link
          href={`/calls/${call.id}`}
          className="flex min-w-0 flex-1 flex-col gap-2"
        >
          {/* Top row — number + date stacked, score on the right */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex items-center gap-1.5">
                {call.direction === "incoming" ? (
                  <ArrowDownLeft className="h-4 w-4 shrink-0 text-green-600" />
                ) : call.direction === "outgoing" ? (
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-blue-600" />
                ) : null}
                <span className="truncate font-mono text-sm font-medium text-blue-600">
                  {phoneLabel}
                </span>
              </div>
              <span className="pl-[22px] text-[11px] tabular-nums text-muted-foreground">
                {formatShortDate(call.createdAt)}
              </span>
            </div>
            <CallScoreBadge score={call.overallScore} zone={call.scoreZone} />
          </div>

          {/* Operator */}
          <div className="text-sm text-foreground">
            {call.managerName ?? (
              <span className="italic text-muted-foreground">не визначено</span>
            )}
            {!call.managerName && call.sipNumber && (
              <span className="ml-1 inline-flex items-center rounded-full border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                SIP: {call.sipNumber}
              </span>
            )}
          </div>

          {/* Bottom row — status / duration */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted-foreground">
            <CallStatusBadge status={call.status} />
            <span className="tabular-nums">{formatDuration(call.durationSeconds)}</span>
          </div>
        </Link>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
          onClick={(e) => {
            e.stopPropagation();
            if (confirm("Видалити дзвiнок?")) onDelete(call.id);
          }}
          aria-label="Видалити"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
