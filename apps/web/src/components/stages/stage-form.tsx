"use client";

import { useState, useCallback, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

export interface StageFormValues {
  name: string;
  slug: string;
  description: string;
  weight: number;
}

interface StageFormProps {
  stage?: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    weight?: number;
  };
  onSave: (values: StageFormValues) => void;
  onCancel: () => void;
  isPending: boolean;
}

function generateSlug(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (slug) return slug;

  // Fallback for non-Latin names: generate slug from timestamp
  return `stage-${Date.now()}`;
}

export function StageForm({
  stage,
  onSave,
  onCancel,
  isPending,
}: StageFormProps) {
  const isEditing = !!stage;
  const [name, setName] = useState(stage?.name ?? "");
  const [slug, setSlug] = useState(stage?.slug ?? "");
  const [description, setDescription] = useState(stage?.description ?? "");
  const [weight, setWeight] = useState(String(stage?.weight ?? 1));

  useEffect(() => {
    if (!isEditing) {
      setSlug(generateSlug(name));
    }
  }, [name, isEditing]);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const parsedWeight = Number(weight.replace(",", "."));
      onSave({
        name,
        slug,
        description,
        weight: Number.isFinite(parsedWeight) && parsedWeight >= 0 ? parsedWeight : 1,
      });
    },
    [name, slug, description, weight, onSave]
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="stage-name">Назва</Label>
        <Input
          id="stage-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Наприклад: Привітання, Потреби, Презентація"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="stage-description">Опис</Label>
        <p className="text-xs text-muted-foreground">
          Опишіть за що відповідає цей етап — що саме перевіряється під час оцінювання
        </p>
        <Textarea
          id="stage-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Наприклад: Оцінюється чіткість дотримання скрипту привітання — чи представився менеджер, чи назвав заклад та місто"
          rows={3}
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="stage-weight">Коефіцієнт важливості</Label>
        <p className="text-xs text-muted-foreground">
          Множник, на який множиться середній бал цього етапу при підрахунку
          загальної оцінки. 1 = звичайний, &gt;1 = важливіший, 0 = не враховувати.
        </p>
        <Input
          id="stage-weight"
          type="number"
          min={0}
          max={100}
          step={0.5}
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          className="w-32"
        />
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
        <Button
          type="submit"
          disabled={isPending || !name.trim()}
        >
          {isPending ? "Збереження..." : stage ? "Оновити" : "Створити"}
        </Button>
      </div>
    </form>
  );
}
