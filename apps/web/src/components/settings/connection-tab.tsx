"use client";

import { useState } from "react";
import {
  Wifi,
  Zap,
  CheckCircle2,
  XCircle,
  Play,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  usePollingState,
  useUpdatePolling,
  useTestBinotel,
  useTriggerPoll,
} from "@/hooks/use-settings";
import { formatDateTime } from "@repo/shared";
import { SectionCard } from "./section-card";

export function ConnectionTab() {
  const { data: rawPolling } = usePollingState();
  const updatePolling = useUpdatePolling();
  const testBinotel = useTestBinotel();
  const triggerPoll = useTriggerPoll();

  const [localInterval, setLocalInterval] = useState<number | null>(null);
  const [localWindow, setLocalWindow] = useState<number | null>(null);
  const [localMaxCalls, setLocalMaxCalls] = useState<number | null>(null);
  const [localMinDuration, setLocalMinDuration] = useState<number | null>(null);

  const pollingState = rawPolling as
    | {
        isEnabled: boolean;
        intervalMinutes: number;
        windowHours: number;
        lastPolledAt: string | null;
        lastError: string | null;
        maxCallsPerPoll: number;
        minCallDuration: number;
      }
    | undefined;

  const testResult = testBinotel.data as
    | {
        success: boolean;
        data: { connected: boolean; message: string };
      }
    | undefined;

  const pollResult = triggerPoll.data as
    | {
        success: boolean;
        data: { newCalls: number; skipped: number; errors: string[] };
      }
    | undefined;

  return (
    <div className="space-y-4">
      <SectionCard
        icon={<Wifi className="h-3.5 w-3.5" />}
        title="З'єднання"
        subtitle="Перевірка доступності API Binotel"
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => testBinotel.mutate()}
            disabled={testBinotel.isPending}
          >
            {testBinotel.isPending ? "Перевірка..." : "Перевірити з'єднання"}
          </Button>
          {testResult && (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
                testResult.data.connected
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-100"
                  : "bg-red-50 text-red-700 border border-red-100",
              )}
            >
              {testResult.data.connected ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <XCircle className="h-3.5 w-3.5" />
              )}
              {testResult.data.message}
            </span>
          )}
        </div>
      </SectionCard>

      <SectionCard
        icon={<Zap className="h-3.5 w-3.5" />}
        title="Пулінг дзвінків"
        subtitle="Як часто і скільки дзвінків забирати з Binotel"
      >
        {!pollingState ? (
          <p className="text-sm text-muted-foreground">Завантаження...</p>
        ) : (
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="polling-toggle" className="text-sm font-medium">
                Пулінг активний
              </Label>
              <Switch
                id="polling-toggle"
                checked={pollingState.isEnabled}
                onCheckedChange={(checked) =>
                  updatePolling.mutate({ isEnabled: checked })
                }
              />
            </div>

            <SliderRow
              label="Інтервал перевірки"
              value={localInterval ?? pollingState.intervalMinutes}
              valueLabel={`${localInterval ?? pollingState.intervalMinutes} хв`}
              min={1}
              max={60}
              step={1}
              minLabel="1 хв"
              maxLabel="60 хв"
              onChange={setLocalInterval}
              onCommit={(v) => {
                updatePolling.mutate({ intervalMinutes: v });
                setLocalInterval(null);
              }}
            />

            <SliderRow
              label="Період пошуку"
              value={localWindow ?? pollingState.windowHours ?? 6}
              valueLabel={`останні ${localWindow ?? pollingState.windowHours ?? 6} год`}
              min={1}
              max={24}
              step={1}
              minLabel="1 год"
              maxLabel="24 год"
              onChange={setLocalWindow}
              onCommit={(v) => {
                updatePolling.mutate({ windowHours: v });
                setLocalWindow(null);
              }}
            />

            <SliderRow
              label="Макс. дзвінків за раз"
              value={localMaxCalls ?? pollingState.maxCallsPerPoll}
              valueLabel={String(localMaxCalls ?? pollingState.maxCallsPerPoll)}
              min={1}
              max={50}
              step={1}
              minLabel="1"
              maxLabel="50"
              onChange={setLocalMaxCalls}
              onCommit={(v) => {
                updatePolling.mutate({ maxCallsPerPoll: v });
                setLocalMaxCalls(null);
              }}
            />

            <SliderRow
              label="Мін. тривалість дзвінка"
              value={localMinDuration ?? pollingState.minCallDuration ?? 60}
              valueLabel={`${localMinDuration ?? pollingState.minCallDuration ?? 60} сек`}
              min={0}
              max={300}
              step={5}
              minLabel="0 сек"
              maxLabel="5 хв"
              onChange={setLocalMinDuration}
              onCommit={(v) => {
                updatePolling.mutate({ minCallDuration: v });
                setLocalMinDuration(null);
              }}
            />
          </div>
        )}
      </SectionCard>

      <SectionCard
        icon={<Play className="h-3.5 w-3.5" />}
        title="Останній пулінг"
        subtitle="Стан останнього забору даних і ручний запуск"
      >
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              Час
            </span>
            <span className="text-sm font-medium tabular-nums">
              {pollingState?.lastPolledAt
                ? formatDateTime(pollingState.lastPolledAt)
                : "Ніколи"}
            </span>
          </div>

          {pollingState?.lastError && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {pollingState.lastError}
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => triggerPoll.mutate()}
            disabled={triggerPoll.isPending}
          >
            {triggerPoll.isPending ? "Пулінг..." : "Запустити пулінг зараз"}
          </Button>

          {pollResult && (
            <div
              className={cn(
                "rounded-md border px-3 py-2 text-xs",
                pollResult.data.errors.length > 0
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800",
              )}
            >
              <div className="font-medium">
                Нових: {pollResult.data.newCalls} · пропущено:{" "}
                {pollResult.data.skipped}
              </div>
              {pollResult.data.errors.length > 0 && (
                <div className="mt-1 text-red-700">
                  Помилки: {pollResult.data.errors.join("; ")}
                </div>
              )}
            </div>
          )}
        </div>
      </SectionCard>
    </div>
  );
}

// ─────────────── Slider row ───────────────

function SliderRow({
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  minLabel,
  maxLabel,
  onChange,
  onCommit,
}: {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  minLabel: string;
  maxLabel: string;
  onChange: (v: number) => void;
  onCommit: (v: number) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <Label className="text-xs uppercase tracking-wide text-muted-foreground">
          {label}
        </Label>
        <span className="text-sm font-semibold tabular-nums">{valueLabel}</span>
      </div>
      <Slider
        value={[value]}
        onValueChange={([v]) => onChange(v)}
        onValueCommit={([v]) => onCommit(v)}
        min={min}
        max={max}
        step={step}
      />
      <div className="flex justify-between text-[10px] text-muted-foreground">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}
