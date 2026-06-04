"use client";

import { useState, useCallback, useEffect } from "react";
import { slugify } from "@repo/shared";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

function toSlug(name: string): string {
  // Transliterates Cyrillic → Latin so "Продажі" becomes "prodazhi" instead
  // of a timestamp fallback. Empty input still falls back to a stable id.
  const slug = slugify(name);
  return slug || `group-${Date.now()}`;
}

export type GroupRole = "bm" | "kc";

export interface GroupFormValues {
  name: string;
  slug: string;
  description: string;
  role: GroupRole;
}

interface GroupFormProps {
  group?: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    role?: GroupRole;
  };
  onSave: (values: GroupFormValues) => void;
  onCancel: () => void;
  isPending: boolean;
}

export function GroupForm({ group, onSave, onCancel, isPending }: GroupFormProps) {
  const [name, setName] = useState(group?.name ?? "");
  const [slug, setSlug] = useState(group?.slug ?? "");
  const [description, setDescription] = useState(group?.description ?? "");
  const [role, setRole] = useState<GroupRole>(group?.role ?? "bm");

  useEffect(() => {
    if (!group) {
      setSlug(toSlug(name));
    }
  }, [name, group]);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      onSave({ name, slug, description, role });
    },
    [name, slug, description, role, onSave]
  );

  const isValid = name.trim() && slug.trim();

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="group-name">Назва</Label>
        <Input
          id="group-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Наприклад: Продажі"
          required
        />
      </div>

      <div>
        <div className="inline-flex rounded-lg border bg-background p-0.5 shadow-sm">
          {([
            { value: "bm" as const, label: "БМ" },
            { value: "kc" as const, label: "КЦ" },
          ]).map((opt) => {
            const active = role === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRole(opt.value)}
                className={
                  "rounded-md px-3 py-1 text-xs font-medium transition-colors " +
                  (active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground")
                }
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="group-description">Опис</Label>
        <Textarea
          id="group-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Опишіть максимально детально про що може бути цей дзвінок з прикладами"
          rows={5}
        />
        <p className="text-xs text-muted-foreground">
          Цей опис використовується AI для класифікації дзвінків у цю групу.
          Чим детальніше опишете — тим точніша буде класифікація.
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
        <Button type="submit" disabled={isPending || !isValid}>
          {isPending ? "Збереження..." : group ? "Оновити" : "Створити"}
        </Button>
      </div>
    </form>
  );
}
