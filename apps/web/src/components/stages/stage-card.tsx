"use client";

import {
  ChevronDown,
  ChevronUp,
  Pencil,
  Trash2,
  Plus,
  ArrowUp,
  ArrowDown,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { useStage } from "@/hooks/use-stages";
import type { Stage, StageCriterion } from "@/hooks/use-stages";

interface StageCardProps {
  stage: Stage;
  isFirst: boolean;
  isLast: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddCriterion: () => void;
  onEditCriterion: (criterion: StageCriterion) => void;
  onDeleteCriterion: (id: string) => void;
  onMoveCriterionUp: (criterionId: string) => void;
  onMoveCriterionDown: (criterionId: string) => void;
}

export function StageCard({
  stage,
  isFirst,
  isLast,
  isExpanded,
  onToggleExpand,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  onAddCriterion,
  onEditCriterion,
  onDeleteCriterion,
  onMoveCriterionUp,
  onMoveCriterionDown,
}: StageCardProps) {
  const { data: stageDetail, isLoading } = useStage(
    isExpanded ? stage.id : null
  );

  const criteria = stageDetail?.criteria ?? [];

  return (
    <Card className={!stage.isActive ? "opacity-50" : undefined}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 cursor-pointer" onClick={onToggleExpand}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="break-words text-base font-semibold sm:text-lg">{stage.name}</span>
              <Badge variant="secondary">
                {stage.criteriaCount}{" "}
                {stage.criteriaCount === 1 ? "критерій" : "критеріїв"}
              </Badge>
              <Badge
                variant="outline"
                className="border-amber-200 bg-amber-50 text-amber-700"
                title="Коефіцієнт важливості етапу"
              >
                вага ×{stage.weight}
              </Badge>
              {!stage.isActive && (
                <Badge variant="outline">неактивний</Badge>
              )}
            </div>
            {stage.description && (
              <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
                {stage.description}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {/* Reorder buttons hidden on mobile — desktop-only */}
            <Button
              variant="ghost"
              size="icon"
              className="hidden h-8 w-8 sm:inline-flex"
              onClick={onMoveUp}
              disabled={isFirst}
              title="Перемістити вгору"
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden h-8 w-8 sm:inline-flex"
              onClick={onMoveDown}
              disabled={isLast}
              title="Перемістити вниз"
            >
              <ArrowDown className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={onEdit}
              title="Редагувати"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={() => {
                if (confirm("Видалити етап?")) {
                  onDelete();
                }
              }}
              title="Видалити"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={onToggleExpand}
              title={isExpanded ? "Згорнути" : "Розгорнути"}
            >
              {isExpanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </CardHeader>

      {isExpanded && (
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {criteria.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">
                    Критеріїв ще немає
                  </p>
                )}

                {criteria.map((criterion, idx) => (
                  <div
                    key={criterion.id}
                    className="flex items-start justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2.5 sm:px-4 sm:py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="break-words text-sm font-medium leading-tight">
                          {criterion.name}
                        </span>
                        {criterion.appliesToDirection === "incoming" && (
                          <Badge
                            variant="outline"
                            className="border-blue-200 bg-blue-50 text-blue-700"
                          >
                            ← вхідні
                          </Badge>
                        )}
                        {criterion.appliesToDirection === "outgoing" && (
                          <Badge
                            variant="outline"
                            className="border-purple-200 bg-purple-50 text-purple-700"
                          >
                            → вихідні
                          </Badge>
                        )}
                        {!criterion.isActive && (
                          <Badge
                            variant="outline"
                            className="text-muted-foreground"
                          >
                            неактивний
                          </Badge>
                        )}
                      </div>
                      {criterion.description && (
                        <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                          {criterion.description}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="hidden h-7 w-7 sm:inline-flex"
                        onClick={() => onMoveCriterionUp(criterion.id)}
                        disabled={idx === 0}
                        title="Вгору"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="hidden h-7 w-7 sm:inline-flex"
                        onClick={() => onMoveCriterionDown(criterion.id)}
                        disabled={idx === criteria.length - 1}
                        title="Вниз"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => onEditCriterion(criterion)}
                        title="Редагувати"
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => {
                          if (confirm("Деактивувати критерій?")) {
                            onDeleteCriterion(criterion.id);
                          }
                        }}
                        title="Деактивувати"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <Button
                variant="outline"
                size="sm"
                className="mt-3 w-full"
                onClick={onAddCriterion}
              >
                <Plus className="h-4 w-4" />
                Додати критерій
              </Button>
            </>
          )}
        </CardContent>
      )}
    </Card>
  );
}
