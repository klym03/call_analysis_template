"use client";

import { useState, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import type { CriteriaDirection } from "@/hooks/use-criteria";

export interface CriterionFormValues {
  name: string;
  description: string;
  stageId: string;
  appliesToDirection: CriteriaDirection;
}

interface CriterionFormProps {
  criterion?: {
    id: string;
    name: string;
    description: string | null;
    stageId: string;
    promptHint: string | null;
    appliesToDirection?: CriteriaDirection;
  };
  stageId: string;
  onSave: (values: CriterionFormValues) => void;
  onCancel: () => void;
  isPending: boolean;
}

const DIRECTION_OPTIONS: Array<{
  value: CriteriaDirection;
  label: string;
  hint: string;
}> = [
  { value: "all", label: "Всі дзвінки", hint: "Застосовується завжди" },
  { value: "incoming", label: "Лише вхідні", hint: "Пропустити для вихідних" },
  { value: "outgoing", label: "Лише вихідні", hint: "Пропустити для вхідних" },
];

export function CriterionForm({
  criterion,
  stageId,
  onSave,
  onCancel,
  isPending,
}: CriterionFormProps) {
  const [name, setName] = useState(criterion?.name ?? "");
  const [description, setDescription] = useState(
    criterion?.description ?? "",
  );
  const [appliesToDirection, setAppliesToDirection] = useState<CriteriaDirection>(
    criterion?.appliesToDirection ?? "all",
  );

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      onSave({ name, description, stageId, appliesToDirection });
    },
    [name, description, stageId, appliesToDirection, onSave],
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="criterion-name">Назва</Label>
        <Input
          id="criterion-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Наприклад: Стандартне привітання"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="criterion-description">Опис</Label>
        <p className="text-xs text-muted-foreground">
          Опишіть детально що саме перевіряється, з прикладами правильного та неправильного виконання.
          Чим детальніше — тим точніше AI оцінить цей критерій.
        </p>
        <Textarea
          id="criterion-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Наприклад: Чи прозвучало привітання «Добрий день», «Добрий вечір» або «Вітаю»?"
          rows={5}
        />
      </div>

      <div className="space-y-2">
        <Label className="block">Коли застосовується</Label>
        <div className="flex w-fit rounded-lg border bg-background p-0.5 shadow-sm">
          {DIRECTION_OPTIONS.map((opt) => {
            const active = appliesToDirection === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setAppliesToDirection(opt.value)}
                className={
                  "rounded-md px-3 py-1 text-xs font-medium transition-colors " +
                  (active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground")
                }
                title={opt.hint}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Критерії з обмеженням напрямку взагалі не потраплять у промпт LLM для зворотного напрямку — менеджер не отримає штраф за те, що не застосовується.
        </p>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isPending}
        >
          Скасувати
        </Button>
        <Button type="submit" disabled={isPending || !name.trim()}>
          {isPending ? "Збереження..." : criterion ? "Оновити" : "Створити"}
        </Button>
      </div>
    </form>
  );
}
