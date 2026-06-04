"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, RefreshCw, ThumbsUp, ThumbsDown, Lightbulb, ChevronDown, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  CardDescription,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import { CallStatusBadge } from "@/components/calls/call-status-badge";
import { AudioPlayer } from "@/components/calls/audio-player";
import { TranscriptViewer } from "@/components/calls/transcript-viewer";
import { useCall, useAnalyzeCall, useUpdateTranscript, useRetranscribe, useUpdateCallManager } from "@/hooks/use-calls";
import { useManagers } from "@/hooks/use-managers";
import {
  formatDuration,
  formatDateTime,
  formatScore,
  getScoreZoneLabel,
} from "@repo/shared";
import type { TranscriptSegment, CallSummary } from "@repo/shared";

interface CriteriaResult {
  id: string;
  criteriaName: string;
  stageName: string | null;
  score: number | null;
  passed: boolean | null;
  evidence: string | null;
  aiComment: string | null;
}

interface Violation {
  type: string;
  word: string;
  timestamp: number;
}

export default function CallDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: rawData, isLoading } = useCall(id);
  const analyzeCall = useAnalyzeCall();
  const updateTranscript = useUpdateTranscript();
  const retranscribe = useRetranscribe();
  const updateCallManager = useUpdateCallManager();
  const { data: allManagers } = useManagers();
  const [isEditingTranscript, setIsEditingTranscript] = useState(false);
  const [runTranscript, setRunTranscript] = useState(true);
  const [runAnalysis, setRunAnalysis] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [seekTo, setSeekTo] = useState<{ time: number; ts: number } | undefined>();

  const call = rawData as {
    id: string;
    externalNumber: string | null;
    direction: string | null;
    durationSeconds: number | null;
    status: string;
    overallScore: number | null;
    scoreZone: string | null;
    transcript: TranscriptSegment[] | null;
    violations: Violation[] | null;
    errorMessage: string | null;
    createdAt: string;
    analyzedAt: string | null;
    audioUrl: string | null;
    criteriaResults: CriteriaResult[];
    manager: { id: string; fullName: string; email: string } | null;
    analysisResult: { summary?: CallSummary } | null;
    binotelMetadata: { internalNumber?: string } | null;
  } | undefined;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  if (!call) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        Дзвiнок не знайдено
      </div>
    );
  }

  const scoreColor =
    call.scoreZone === "green"
      ? "text-green-600"
      : call.scoreZone === "yellow"
        ? "text-yellow-600"
        : call.scoreZone === "red"
          ? "text-red-600"
          : "text-muted-foreground";

  const summary = call.analysisResult?.summary;

  const handleTranscriptSave = (transcript: TranscriptSegment[]) => {
    updateTranscript.mutate(
      { id: call.id, transcript },
      {
        onSuccess: () => setIsEditingTranscript(false),
      }
    );
  };

  const handleSegmentClick = (time: number) => {
    setSeekTo({ time, ts: Date.now() });
  };

  return (
    <div className="max-w-6xl space-y-4">
      {/* Top bar: back + actions */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            // Use browser back so any filters/pagination on /calls are preserved.
            // Fallback to /calls if there's no history (deep-linked entry).
            if (typeof window !== "undefined" && window.history.length > 1) {
              router.back();
            } else {
              router.push("/calls");
            }
          }}
          className="inline-flex min-w-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span className="truncate">
            <span className="hidden sm:inline">Назад до дзвiнкiв</span>
            <span className="sm:hidden">Назад</span>
          </span>
        </button>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-8 items-center gap-1.5 rounded-md border bg-background px-3 text-xs font-medium shadow-sm hover:bg-muted"
          >
            <RefreshCw className={`h-3 w-3 ${(retranscribe.isPending || analyzeCall.isPending) ? "animate-spin" : ""}`} />
            Перезапустити
            <svg className="h-3 w-3 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-9 z-50 w-48 rounded-md border border-gray-200 bg-white p-3 shadow-lg space-y-3">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={runTranscript}
                  onChange={(e) => setRunTranscript(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Транскрипцiя
              </label>

              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={runAnalysis}
                  onChange={(e) => setRunAnalysis(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Аналiз
              </label>

              <Button
                size="sm"
                className="w-full h-8 text-xs"
                disabled={(!runTranscript && !runAnalysis) || retranscribe.isPending || analyzeCall.isPending || call.status === "processing"}
                onClick={() => {
                  setMenuOpen(false);
                  if (runTranscript) {
                    retranscribe.mutate({ id: call.id, runAnalysis });
                  } else if (runAnalysis) {
                    analyzeCall.mutate(call.id);
                  }
                }}
              >
                Запустити
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Header card */}
      <Card>
        <CardContent className="py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              {/* Row 1: Number + badges */}
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-semibold">
                  {call.externalNumber || "Дзвiнок"}
                </h1>
                <CallStatusBadge status={call.status} />
              </div>

              {/* Row 2: Operator — inline editable */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                {(() => {
                  const sipUnknown =
                    !call.manager &&
                    typeof (call.binotelMetadata as { internalNumber?: string } | null)?.internalNumber === "string";
                  const unknownSip = sipUnknown
                    ? (call.binotelMetadata as { internalNumber?: string }).internalNumber
                    : null;
                  return unknownSip ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                      Не відомий SIP: {unknownSip}
                    </span>
                  ) : null;
                })()}
                <EditablePill
                  icon={<User className="h-3.5 w-3.5" />}
                  value={call.manager?.id ?? ""}
                  placeholder="оператор не визначений"
                  onChange={(managerId) =>
                    updateCallManager.mutate({ id: call.id, managerId })
                  }
                  options={(allManagers as Array<{ id: string; fullName: string }> ?? [])
                    .sort((a, b) => a.fullName.localeCompare(b.fullName, "uk"))
                    .map((m) => ({ value: m.id, label: m.fullName }))}
                />
              </div>

              {/* Row 3: Date, duration, direction */}
              <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                <span>{formatDateTime(call.createdAt)}</span>
                <span>&middot;</span>
                <span>{formatDuration(call.durationSeconds)}</span>
                <span>&middot;</span>
                <span>{call.direction === "incoming" ? "Вхiдний" : "Вихiдний"}</span>
              </div>
            </div>

            {call.overallScore != null && (
              <div className="shrink-0 text-right">
                <div className={`text-2xl font-bold sm:text-3xl ${scoreColor}`}>
                  {formatScore(call.overallScore)}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {getScoreZoneLabel(call.scoreZone as "green" | "yellow" | "red" | null)}
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Error message */}
      {call.errorMessage && (
        <Card className="border-destructive bg-destructive/10">
          <CardContent className="py-3 text-sm text-destructive">
            {call.errorMessage}
          </CardContent>
        </Card>
      )}

      {/* Audio + Summary row */}
      <Card>
        <CardContent className="py-4 space-y-4">
          <AudioPlayer
            src={call.audioUrl ?? null}
            onTimeUpdate={setCurrentTime}
            seekTo={seekTo?.time}
          />

          {summary && (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              <div className="rounded-md border border-green-200 bg-green-50/50 px-3 py-2.5">
                <div className="mb-1 flex items-center gap-1.5">
                  <ThumbsUp className="h-3.5 w-3.5 text-green-600" />
                  <span className="text-[11px] font-semibold uppercase text-green-700">Добре</span>
                </div>
                <p className="text-[13px] leading-snug text-green-900">{summary.positives}</p>
              </div>
              <div className="rounded-md border border-red-200 bg-red-50/50 px-3 py-2.5">
                <div className="mb-1 flex items-center gap-1.5">
                  <ThumbsDown className="h-3.5 w-3.5 text-red-600" />
                  <span className="text-[11px] font-semibold uppercase text-red-700">Проблеми</span>
                </div>
                <p className="text-[13px] leading-snug text-red-900">{summary.negatives}</p>
              </div>
              <div className="rounded-md border border-amber-200 bg-amber-50/50 px-3 py-2.5">
                <div className="mb-1 flex items-center gap-1.5">
                  <Lightbulb className="h-3.5 w-3.5 text-amber-600" />
                  <span className="text-[11px] font-semibold uppercase text-amber-700">Рекомендацiя</span>
                </div>
                <p className="text-[13px] leading-snug text-amber-900">{summary.recommendation}</p>
              </div>
            </div>
          )}

          {!summary && call.overallScore != null && (
            <p className="text-xs text-muted-foreground">
              Перезапустiть аналiз для генерацiї резюме
            </p>
          )}
        </CardContent>
      </Card>

      {/* Two columns: Transcript + Criteria */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_400px]">
        {/* Left: Transcript */}
        <Card>
          <CardContent className="py-4">
            <TranscriptViewer
              transcript={call.transcript || []}
              isEditing={isEditingTranscript}
              onToggleEdit={() => setIsEditingTranscript((v) => !v)}
              onSave={handleTranscriptSave}
              isSaving={updateTranscript.isPending}
              currentTime={currentTime}
              onSegmentClick={handleSegmentClick}
            />
          </CardContent>
        </Card>

        {/* Right: Criteria Results + Violations */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Оцiнка за критерiями</CardTitle>
              <CardDescription>
                {call.criteriaResults.length > 0
                  ? `${call.criteriaResults.length} критерiїв оцiнено`
                  : "Оцiнка ще не проведена"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {call.criteriaResults.length > 0 ? (
                <div className="space-y-4">
                  {(() => {
                    const grouped = new Map<string, CriteriaResult[]>();
                    for (const cr of call.criteriaResults) {
                      const key = cr.stageName ?? "Iнше";
                      if (!grouped.has(key)) grouped.set(key, []);
                      grouped.get(key)!.push(cr);
                    }
                    return Array.from(grouped.entries()).map(([stage, items]) => (
                      <div key={stage}>
                        <h4 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                          {stage}
                        </h4>
                        <div className="space-y-3">
                          {items.map((cr) => {
                            const state =
                              cr.score === 1
                                ? { icon: "✅", label: "Виконано", cls: "text-green-600" }
                                : cr.score === 0.5
                                  ? { icon: "⚠️", label: "Частково", cls: "text-amber-600" }
                                  : cr.score === 0
                                    ? { icon: "❌", label: "Не виконано", cls: "text-red-600" }
                                    : { icon: "—", label: "Не застосовується", cls: "text-muted-foreground" };
                            return (
                              <div key={cr.id} className="space-y-1">
                                <div className="flex items-start justify-between gap-4">
                                  <div className="flex-1">
                                    <div className="flex items-center gap-2">
                                      <span className="text-base leading-none">{state.icon}</span>
                                      <span className="text-sm font-medium">
                                        {cr.criteriaName}
                                      </span>
                                    </div>
                                    {cr.aiComment && (
                                      <p className="mt-0.5 text-sm text-muted-foreground">
                                        {cr.aiComment}
                                      </p>
                                    )}
                                    {cr.evidence && (
                                      <p className="mt-0.5 text-xs italic text-muted-foreground">
                                        &laquo;{cr.evidence}&raquo;
                                      </p>
                                    )}
                                  </div>
                                  <div className="ml-4 text-right shrink-0">
                                    <span className={`text-xs font-medium ${state.cls}`}>
                                      {state.label}
                                    </span>
                                  </div>
                                </div>
                                <Separator />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              ) : (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  Оцiнка ще не проведена
                </p>
              )}
            </CardContent>
          </Card>

          {call.violations && call.violations.length > 0 && (
            <Card className="border-red-200">
              <CardHeader>
                <CardTitle className="text-red-600">
                  Порушення ({call.violations.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {call.violations.map((v, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Badge variant="destructive" className="text-[10px]">
                        {v.type === "stop_word"
                          ? "STOP"
                          : v.type === "diminutive"
                            ? "Зменш."
                            : "Паразит"}
                      </Badge>
                      <span className="text-red-700">
                        &laquo;{v.word}&raquo;
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────── Inline editable pill ───────────────
//
// Native <select> sizes itself to the widest option, which leaves large empty
// gaps for long option lists. Trick: render the current label as a
// visible span (whose width matches just that label), then stack a transparent
// native <select> on top. The user gets native OS dropdown UX without the
// fixed-width visual.

interface PillOption {
  value: string;
  label: string;
}

function EditablePill({
  value,
  placeholder,
  options,
  onChange,
  icon,
}: {
  value: string;
  placeholder: string;
  options: PillOption[];
  onChange: (value: string | null) => void;
  icon?: React.ReactNode;
}) {
  const isEmpty = !value;
  const label = options.find((o) => o.value === value)?.label ?? placeholder;

  return (
    <span className="group relative inline-flex items-center gap-1">
      {icon && <span className="text-muted-foreground/60">{icon}</span>}
      <span
        className={
          "underline decoration-dashed decoration-gray-300 underline-offset-2 transition-colors group-hover:decoration-blue-400 group-hover:text-blue-600 " +
          (isEmpty ? "italic text-muted-foreground" : "text-foreground")
        }
      >
        {label}
      </span>
      <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground/50 group-hover:text-blue-500" />
      <select
        className="absolute inset-0 cursor-pointer opacity-0"
        value={value}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}
