"use client";

import { useState, useCallback } from "react";
import { Plus } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StageCard } from "@/components/stages/stage-card";
import { StageForm } from "@/components/stages/stage-form";
import type { StageFormValues } from "@/components/stages/stage-form";
import { CriterionForm } from "@/components/criteria/criterion-form";
import type { CriterionFormValues } from "@/components/criteria/criterion-form";
import {
  useStages,
  useCreateStage,
  useUpdateStage,
  useDeleteStage,
  useReorderStages,
} from "@/hooks/use-stages";
import type { Stage, StageCriterion } from "@/hooks/use-stages";
import {
  useCreateCriteria,
  useUpdateCriteria,
  useDeleteCriteria,
  useReorderCriteria,
} from "@/hooks/use-criteria";

interface EditingStage {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  weight: number;
}

interface EditingCriterion {
  id: string;
  name: string;
  description: string | null;
  stageId: string;
  promptHint: string | null;
  appliesToDirection?: "all" | "incoming" | "outgoing";
}

export function StagesTab() {
  const qc = useQueryClient();
  const { data: stages } = useStages();
  const createStage = useCreateStage();
  const updateStage = useUpdateStage();
  const deleteStage = useDeleteStage();
  const reorderStages = useReorderStages();

  const createCriteria = useCreateCriteria();
  const updateCriteria = useUpdateCriteria();
  const deleteCriteria = useDeleteCriteria();
  const reorderCriteria = useReorderCriteria();

  // Stage dialog state
  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [editingStage, setEditingStage] = useState<EditingStage | null>(null);

  // Criterion dialog state
  const [criterionDialogOpen, setCriterionDialogOpen] = useState(false);
  const [editingCriterion, setEditingCriterion] =
    useState<EditingCriterion | null>(null);
  const [criterionStageId, setCriterionStageId] = useState<string>("");

  // Expanded stages
  const [expandedStages, setExpandedStages] = useState<Set<string>>(
    new Set()
  );

  const sortedStages = (stages ?? [])
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);

  // Toggle expand
  const toggleExpand = useCallback((id: string) => {
    setExpandedStages((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  // Stage CRUD
  const openCreateStage = () => {
    setEditingStage(null);
    setStageDialogOpen(true);
  };

  const openEditStage = (stage: Stage) => {
    setEditingStage({
      id: stage.id,
      name: stage.name,
      slug: stage.slug,
      description: stage.description,
      weight: stage.weight,
    });
    setStageDialogOpen(true);
  };

  const handleSaveStage = (values: StageFormValues) => {
    if (editingStage) {
      updateStage.mutate(
        { id: editingStage.id, ...values },
        { onSuccess: () => setStageDialogOpen(false) }
      );
    } else {
      createStage.mutate({ ...values }, {
        onSuccess: () => setStageDialogOpen(false),
      });
    }
  };

  const handleDeleteStage = (id: string) => {
    deleteStage.mutate(id);
  };

  // Stage reorder
  const handleMoveStage = (index: number, direction: "up" | "down") => {
    const ids = sortedStages.map((s) => s.id);
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= ids.length) return;
    [ids[index], ids[targetIndex]] = [ids[targetIndex], ids[index]];
    reorderStages.mutate(ids);
  };

  // Criterion CRUD
  const openCreateCriterion = (stageId: string) => {
    setCriterionStageId(stageId);
    setEditingCriterion(null);
    setCriterionDialogOpen(true);
  };

  const openEditCriterion = (stageId: string, criterion: StageCriterion) => {
    setCriterionStageId(stageId);
    setEditingCriterion({ ...criterion, stageId });
    setCriterionDialogOpen(true);
  };

  const handleSaveCriterion = (values: CriterionFormValues) => {
    const onSuccess = () => {
      setCriterionDialogOpen(false);
      qc.invalidateQueries({ queryKey: ["stages"] });
    };

    if (editingCriterion) {
      updateCriteria.mutate(
        { id: editingCriterion.id, ...values },
        { onSuccess }
      );
    } else {
      createCriteria.mutate({ ...values }, { onSuccess });
    }
  };

  const handleDeleteCriterion = (id: string) => {
    deleteCriteria.mutate(id, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["stages"] });
      },
    });
  };

  // Criterion reorder
  const handleMoveCriterion = async (
    stageId: string,
    criterionId: string,
    direction: "up" | "down"
  ) => {
    const cached = qc.getQueryData<{ criteria: StageCriterion[] }>([
      "stages",
      stageId,
    ]);
    if (!cached?.criteria) return;

    const sorted = [...cached.criteria].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    const ids = sorted.map((c) => c.id);
    const currentIdx = ids.indexOf(criterionId);
    const targetIdx = direction === "up" ? currentIdx - 1 : currentIdx + 1;
    if (targetIdx < 0 || targetIdx >= ids.length) return;
    [ids[currentIdx], ids[targetIdx]] = [ids[targetIdx], ids[currentIdx]];
    reorderCriteria.mutate(ids);
  };

  const totalCriteria = sortedStages.reduce(
    (sum, s) => sum + s.criteriaCount,
    0
  );

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">
            {sortedStages.length} етапів, {totalCriteria} критеріїв
          </p>
        </div>
        <Button onClick={openCreateStage} className="w-full sm:w-auto">
          <Plus className="h-4 w-4" />
          Додати етап
        </Button>
      </div>

      <div className="space-y-4">
        {sortedStages.map((stage, index) => (
          <StageCard
            key={stage.id}
            stage={stage}
            isFirst={index === 0}
            isLast={index === sortedStages.length - 1}
            isExpanded={expandedStages.has(stage.id)}
            onToggleExpand={() => toggleExpand(stage.id)}
            onEdit={() => openEditStage(stage)}
            onDelete={() => handleDeleteStage(stage.id)}
            onMoveUp={() => handleMoveStage(index, "up")}
            onMoveDown={() => handleMoveStage(index, "down")}
            onAddCriterion={() => openCreateCriterion(stage.id)}
            onEditCriterion={(c) => openEditCriterion(stage.id, c)}
            onDeleteCriterion={handleDeleteCriterion}
            onMoveCriterionUp={(cId) =>
              handleMoveCriterion(stage.id, cId, "up")
            }
            onMoveCriterionDown={(cId) =>
              handleMoveCriterion(stage.id, cId, "down")
            }
          />
        ))}
      </div>

      {sortedStages.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Етапів ще немає. Додайте перший етап оцінювання дзвінків.
          </CardContent>
        </Card>
      )}

      {/* Stage Create/Edit Dialog */}
      <Dialog open={stageDialogOpen} onOpenChange={setStageDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingStage ? "Редагувати етап" : "Новий етап"}
            </DialogTitle>
          </DialogHeader>
          <StageForm
            stage={editingStage ?? undefined}
            onSave={handleSaveStage}
            onCancel={() => setStageDialogOpen(false)}
            isPending={createStage.isPending || updateStage.isPending}
          />
        </DialogContent>
      </Dialog>

      {/* Criterion Create/Edit Dialog */}
      <Dialog
        open={criterionDialogOpen}
        onOpenChange={setCriterionDialogOpen}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingCriterion ? "Редагувати критерій" : "Новий критерій"}
            </DialogTitle>
          </DialogHeader>
          <CriterionForm
            criterion={editingCriterion ?? undefined}
            stageId={criterionStageId}
            onSave={handleSaveCriterion}
            onCancel={() => setCriterionDialogOpen(false)}
            isPending={
              createCriteria.isPending || updateCriteria.isPending
            }
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
