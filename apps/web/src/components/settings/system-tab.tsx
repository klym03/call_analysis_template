"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Cpu,
  Mic,
  Sparkles,
  ListTree,
  FileText,
  ChevronRight,
  X,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  useSystemInfo,
  usePromptDetail,
  useUpdatePrompt,
} from "@/hooks/use-system";
import { formatDateTime } from "@repo/shared";
import { SectionCard } from "./section-card";

export function SystemTab() {
  const { data: info, isLoading } = useSystemInfo();
  const [openPrompt, setOpenPrompt] = useState<string | null>(null);

  if (isLoading || !info) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <SectionCard
          icon={<ListTree className="h-3.5 w-3.5" />}
          title="Черга обробки"
          subtitle="Скільки дзвінків зараз у різних станах · оновлюється кожні 30 с"
          bodyClassName="p-0"
        >
          <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
            <Stat label="В обробці" value={info.queue.processing} accent="blue" />
            <Stat label="Очікують" value={info.queue.pending} accent="amber" />
            <Stat
              label="Помилки"
              value={info.queue.failed}
              accent={info.queue.failed > 0 ? "red" : "neutral"}
            />
            <Stat label="За добу" value={info.queue.completed24h} accent="emerald" />
          </div>
        </SectionCard>

        <SectionCard
          icon={<Cpu className="h-3.5 w-3.5" />}
          title="AI-моделі"
          subtitle="Які моделі обробляють кожен етап pipeline-у"
          bodyClassName="p-0"
        >
          <div className="divide-y">
            <ModelRow
              icon={<Mic className="h-4 w-4 text-purple-600" />}
              label="Транскрипція"
              provider={info.ai.transcription.provider}
              model={info.ai.transcription.model}
              hint="Перетворення аудіо в текст з мітками мовців"
            />
            <ModelRow
              icon={<Sparkles className="h-4 w-4 text-blue-600" />}
              label="LLM · швидкий"
              model={info.ai.classification.model}
              hint={info.ai.classification.stage}
            />
            <ModelRow
              icon={<Sparkles className="h-4 w-4 text-amber-600" />}
              label="LLM · потужний"
              model={info.ai.scoring.model}
              hint={info.ai.scoring.stage}
            />
          </div>
        </SectionCard>

        <SectionCard
          icon={<FileText className="h-3.5 w-3.5" />}
          title="Промти AI"
          subtitle="Натисни на промт, щоб переглянути повний текст"
          bodyClassName="p-0"
        >
          <div className="divide-y">
            {info.prompts.map((p) => (
              <PromptRow key={p.slug} prompt={p} onOpen={() => setOpenPrompt(p.slug)} />
            ))}
          </div>
        </SectionCard>
      </div>

      {openPrompt && (
        <PromptDialog slug={openPrompt} onClose={() => setOpenPrompt(null)} />
      )}
    </>
  );
}

// ─────────────── Rows ───────────────

function ModelRow({
  icon,
  label,
  provider,
  model,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  provider?: string;
  model: string;
  hint?: string;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-muted">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          {provider && (
            <span className="font-mono text-sm font-semibold tabular-nums">
              {provider}
            </span>
          )}
          <span className="font-mono text-sm font-semibold tabular-nums">
            {provider ? `· ${model}` : model}
          </span>
        </div>
        {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent: "blue" | "amber" | "red" | "emerald" | "neutral";
}) {
  const accentClass = {
    blue: "text-blue-700 bg-blue-50",
    amber: "text-amber-700 bg-amber-50",
    red: "text-red-700 bg-red-50",
    emerald: "text-emerald-700 bg-emerald-50",
    neutral: "text-muted-foreground bg-background",
  }[accent];
  return (
    <div className={cn("px-4 py-3", accentClass)}>
      <div className="text-[10px] font-semibold uppercase tracking-wide opacity-80">
        {label}
      </div>
      <div className="mt-0.5 text-2xl font-semibold leading-none tabular-nums">
        {value}
      </div>
    </div>
  );
}

function PromptRow({
  prompt,
  onOpen,
}: {
  prompt: { slug: string; name: string; updatedAt: string; length: number };
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 cursor-pointer"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium">{prompt.name}</span>
          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {prompt.slug}
          </span>
        </div>
        <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
          <span>{formatDateTime(prompt.updatedAt)}</span>
          <span>·</span>
          <span>{prompt.length.toLocaleString("uk")} симв.</span>
        </div>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
    </button>
  );
}

// ─────────────── Prompt dialog ───────────────

function PromptDialog({ slug, onClose }: { slug: string; onClose: () => void }) {
  const { data, isLoading } = usePromptDetail(slug);
  const update = useUpdatePrompt();

  // Local draft — initialized from server content, allows free editing
  // before save. We track `dirty` separately so "Скасувати" only confirms
  // when the user actually changed something.
  const [draft, setDraft] = useState<string>("");
  useEffect(() => {
    if (data?.content != null) setDraft(data.content);
  }, [data?.content]);
  const dirty = data != null && draft !== data.content;

  // Surface every {{placeholder}} the prompt currently relies on so editors
  // know they're load-bearing — removing one quietly breaks analysis.
  const placeholders = useMemo(() => {
    if (!data?.content) return [];
    const found = data.content.match(/\{\{[^}]+\}\}/g) ?? [];
    return Array.from(new Set(found));
  }, [data?.content]);

  const handleSave = () => {
    update.mutate(
      { slug, content: draft },
      {
        onSuccess: () => toast.success("Промт оновлено"),
        onError: (err) =>
          toast.error(err instanceof Error ? err.message : "Не вдалося зберегти"),
      },
    );
  };

  const handleClose = () => {
    if (dirty && !confirm("Є незбережені зміни. Закрити без збереження?")) return;
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-8 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-xl border bg-background shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-semibold">
                {data?.name ?? "Промт"}
              </h2>
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {slug}
              </span>
              {dirty && (
                <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                  є зміни
                </span>
              )}
            </div>
            {data?.updatedAt && (
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                Оновлено: {formatDateTime(data.updatedAt)} · {draft.length.toLocaleString("uk")} симв.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Закрити"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-muted/20">
          {isLoading ? (
            <Skeleton className="m-5 h-64" />
          ) : (
            <>
              {placeholders.length > 0 && (
                <div className="mx-5 mt-5 flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p>
                      Не видаляй і не змінюй плейсхолдери — у них код підставляє динамічні дані (групи, етапи, критерії, скрипт) перед запитом до AI. Якщо їх прибрати, аналіз зламається.
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {placeholders.map((p) => (
                        <code
                          key={p}
                          className="rounded bg-amber-100/80 px-1.5 py-0.5 font-mono text-[11px] text-amber-900"
                        >
                          {p}
                        </code>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                spellCheck={false}
                className="block min-h-[400px] w-full resize-none border-0 bg-transparent p-5 font-mono text-xs leading-relaxed text-foreground outline-none"
              />
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t bg-background px-5 py-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => data && setDraft(data.content)}
            disabled={!dirty || update.isPending}
          >
            Скасувати
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={!dirty || update.isPending}
          >
            {update.isPending ? "Збереження..." : "Зберегти"}
          </Button>
        </div>
      </div>
    </div>
  );
}
