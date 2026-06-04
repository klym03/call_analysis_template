"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CallStatusBadge } from "@/components/calls/call-status-badge";
import { CallScoreBadge } from "@/components/calls/call-score-badge";
import type { CallCardItem } from "@/components/calls/call-card";
import { formatDuration, formatDateTime, formatPhoneNumber } from "@repo/shared";

interface CallsTableProps {
  items: CallCardItem[];
  isLoading: boolean;
  selected: Set<string>;
  onToggleSelect: (id: string) => void;
  onSelectAll: () => void;
  onDelete: (id: string) => void;
}

// Desktop calls table (hidden on mobile — CallCard list is used there).
export function CallsTable({
  items,
  isLoading,
  selected,
  onToggleSelect,
  onSelectAll,
  onDelete,
}: CallsTableProps) {
  const router = useRouter();
  const allSelected = selected.size === items.length && items.length > 0;

  return (
    <Card className="hidden md:block">
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-3">
                  <input type="checkbox" checked={allSelected} onChange={onSelectAll} />
                </th>
                <th className="px-4 py-3">Номер</th>
                <th className="px-4 py-3">Оператор</th>
                <th className="px-4 py-3">Тривалiсть</th>
                <th className="px-4 py-3">Статус</th>
                <th className="px-4 py-3">Вiдсоток</th>
                <th className="px-4 py-3">Дата</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    Завантаження...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    Немає дзвiнкiв
                  </td>
                </tr>
              ) : (
                items.map((call) => (
                  <tr
                    key={call.id}
                    className="hover:bg-muted/50 cursor-pointer"
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("input,button,a")) return;
                      router.push(`/calls/${call.id}`);
                    }}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selected.has(call.id)}
                        onChange={() => onToggleSelect(call.id)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <Link
                        href={`/calls/${call.id}`}
                        className="inline-flex items-center gap-1 font-mono text-xs text-blue-600 hover:underline"
                      >
                        {call.direction === "incoming" ? (
                          <ArrowDownLeft className="h-3.5 w-3.5 text-green-600 shrink-0" />
                        ) : call.direction === "outgoing" ? (
                          <ArrowUpRight className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                        ) : null}
                        {formatPhoneNumber(call.externalNumber) || call.id.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {call.managerName ? (
                        call.managerName
                      ) : call.sipNumber ? (
                        <span className="inline-flex items-center rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700 border border-red-200">
                          Не відомий SIP: {call.sipNumber}
                        </span>
                      ) : (
                        <span className="text-muted-foreground italic">не визначено</span>
                      )}
                    </td>
                    <td className="px-4 py-3">{formatDuration(call.durationSeconds)}</td>
                    <td className="px-4 py-3">
                      <CallStatusBadge status={call.status} />
                    </td>
                    <td className="px-4 py-3">
                      <CallScoreBadge score={call.overallScore} zone={call.scoreZone} />
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatDateTime(call.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => {
                          if (confirm("Видалити дзвiнок?")) onDelete(call.id);
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
