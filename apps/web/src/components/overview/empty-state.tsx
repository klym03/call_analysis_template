"use client";

import { Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface EmptyStateProps {
  title?: string;
  message?: string;
  onReset?: () => void;
  resetLabel?: string;
}

export function EmptyState({
  title = "Немає даних",
  message = "За обраними фільтрами дзвінків не знайдено.",
  onReset,
  resetLabel = "Скинути фільтри",
}: EmptyStateProps) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
        <div className="rounded-full bg-muted p-3">
          <Inbox className="h-5 w-5 text-muted-foreground" />
        </div>
        <div>
          <div className="text-sm font-semibold">{title}</div>
          <div className="mt-1 text-sm text-muted-foreground">{message}</div>
        </div>
        {onReset && (
          <Button variant="outline" size="sm" onClick={onReset}>
            {resetLabel}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
