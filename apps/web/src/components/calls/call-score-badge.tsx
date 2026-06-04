import { cn } from "@/lib/utils";
import { formatScore, getScoreZoneLabel } from "@repo/shared";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const zoneClasses: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  yellow: "bg-amber-50 text-amber-700 ring-amber-600/20",
  red: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

const dotClasses: Record<string, string> = {
  green: "bg-emerald-500",
  yellow: "bg-amber-500",
  red: "bg-rose-500",
};

interface CallScoreBadgeProps {
  score: number | null;
  zone: string | null;
}

export function CallScoreBadge({ score, zone }: CallScoreBadgeProps) {
  if (score == null) {
    return <span className="text-sm text-muted-foreground">&mdash;</span>;
  }

  const colorClass = (zone && zoneClasses[zone]) ?? "bg-gray-50 text-gray-700 ring-gray-600/20";
  const dotClass = (zone && dotClasses[zone]) ?? "bg-gray-400";
  const zoneLabel = getScoreZoneLabel(zone as "green" | "yellow" | "red" | null);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset tabular-nums",
            colorClass
          )}
        >
          <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClass)} />
          {formatScore(score)}
        </span>
      </TooltipTrigger>
      <TooltipContent>{zoneLabel}</TooltipContent>
    </Tooltip>
  );
}
