"use client";

import { useCallback, useState } from "react";
import { Trash2, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiDownload } from "@/hooks/use-api";
import { useBulkAnalyze, useDeleteCall } from "@/hooks/use-calls";

interface CallsBulkActionsProps {
  total: number;
  selectedIds: string[];
  onClearSelection: () => void;
  exportQueryString: string;
}

// Header action cluster: CSV export (always visible) + bulk analyze/delete
// (only when a selection exists). Owns its own export/mutation state so the
// page stays thin.
export function CallsBulkActions({
  total,
  selectedIds,
  onClearSelection,
  exportQueryString,
}: CallsBulkActionsProps) {
  const [exporting, setExporting] = useState(false);
  const bulkAnalyze = useBulkAnalyze();
  const deleteCall = useDeleteCall();
  const count = selectedIds.length;

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      await apiDownload(`/api/calls/export?${exportQueryString}`, "calls-export.csv");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Помилка експорту");
    } finally {
      setExporting(false);
    }
  }, [exportQueryString]);

  return (
    <>
      <Button
        variant="outline"
        onClick={handleExport}
        disabled={exporting || total === 0}
        className="flex-1 sm:flex-none"
        title="Експортувати поточний список у CSV (з урахуванням фільтрів)"
      >
        <Download className="h-4 w-4" />
        <span className="hidden xs:inline">{exporting ? "Експорт..." : "Експорт"}</span>
      </Button>
      {count > 0 && (
        <>
          <Button
            onClick={() => bulkAnalyze.mutate(selectedIds, { onSuccess: onClearSelection })}
            disabled={bulkAnalyze.isPending}
            className="flex-1 sm:flex-none"
          >
            {bulkAnalyze.isPending ? "Обробка..." : `Аналiзувати (${count})`}
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (confirm(`Видалити ${count} дзвiнкiв?`)) {
                selectedIds.forEach((id) => deleteCall.mutate(id));
                onClearSelection();
              }
            }}
            disabled={deleteCall.isPending}
            className="flex-1 sm:flex-none"
          >
            <Trash2 className="h-4 w-4" />
            <span className="hidden xs:inline">Видалити </span>({count})
          </Button>
        </>
      )}
    </>
  );
}
