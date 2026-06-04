import { Badge } from "@/components/ui/badge";
import { CALL_STATUS_LABELS } from "@repo/shared";

const statusVariantMap: Record<
  string,
  "warning" | "default" | "success" | "destructive"
> = {
  pending: "warning",
  processing: "default",
  completed: "success",
  failed: "destructive",
};

interface CallStatusBadgeProps {
  status: string;
}

export function CallStatusBadge({ status }: CallStatusBadgeProps) {
  const variant = statusVariantMap[status] ?? "secondary";
  const label = CALL_STATUS_LABELS[status] ?? status;

  return <Badge variant={variant}>{label}</Badge>;
}
