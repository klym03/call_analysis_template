"use client";

import { useEffect } from "react";
import { Sparkles, RefreshCw, AlertCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useAnalyticsSummary,
  type ScopeFilters,
} from "@/hooks/use-analytics";

interface SummaryCardProps {
  scope: ScopeFilters;
  /** Parent owns "requested" state — summary starts collapsed; parent sets to true on button click. */
  requested: boolean;
  onDismiss: () => void;
}

/**
 * Expanded AI-insight card. Only rendered when `requested` is true. Sits below
 * the scope bar, above the KPIs. Scope change → parent collapses us via
 * `onDismiss` + resetting `requested`.
 */
export function SummaryCard({ scope, requested, onDismiss }: SummaryCardProps) {
  const { data, isLoading, isFetching, isError, refetch } = useAnalyticsSummary(
    scope,
    { enabled: requested },
  );

  // Scope change while open → reset to collapsed
  useEffect(() => {
    if (!requested) return;
    // intentionally depending on deep scope state via stringify
  }, [requested]);

  const loading = requested && (isLoading || isFetching);
  const summary = data?.summary;
  const hasResult = requested && !loading && !isError && !!summary;

  if (!requested) return null;

  return (
    <div className="rounded-xl border border-primary/20 bg-card p-4 shadow-sm animate-ai-reveal">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Sparkles className="h-[18px] w-[18px]" />
        </div>

        <div className="flex-1 min-w-0 pt-0.5">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h2 className="text-sm font-semibold text-foreground">AI-висновок</h2>
            <div className="flex items-center gap-1">
              {hasResult && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => refetch()}
                  disabled={loading}
                  className="h-7 px-2 text-xs"
                >
                  <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
                  Оновити
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                onClick={onDismiss}
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                title="Згорнути"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {loading ? (
            <ShimmerBody />
          ) : isError ? (
            <ErrorState onRetry={() => refetch()} />
          ) : summary ? (
            <SummaryText text={summary} />
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ─────────────── Subviews ───────────────

function ShimmerBody() {
  return (
    <div className="space-y-2">
      <div className="h-3.5 w-full rounded bg-gradient-to-r from-muted via-muted/30 to-muted bg-[length:200%_100%] animate-shimmer" />
      <div className="h-3.5 w-[94%] rounded bg-gradient-to-r from-muted via-muted/30 to-muted bg-[length:200%_100%] animate-shimmer" />
      <div className="h-3.5 w-[82%] rounded bg-gradient-to-r from-muted via-muted/30 to-muted bg-[length:200%_100%] animate-shimmer" />
    </div>
  );
}

function SummaryText({ text }: { text: string }) {
  return (
    <p className="text-[15px] leading-relaxed text-foreground whitespace-pre-wrap animate-ai-reveal">
      {text}
    </p>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex items-center gap-2 text-sm text-destructive">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span className="flex-1">Не вдалося згенерувати висновок.</span>
      <button
        type="button"
        onClick={onRetry}
        className="text-xs underline hover:no-underline cursor-pointer"
      >
        Спробувати знову
      </button>
    </div>
  );
}
