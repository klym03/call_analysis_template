"use client";

import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/hooks/use-api";
import {
  useEvaluationGroup,
  useUpdateGroupStages,
  EvaluationGroupStage,
} from "@/hooks/use-evaluation-groups";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, Save } from "lucide-react";

interface Stage {
  id: string;
  name: string;
  slug: string;
  role: "bm" | "kc";
  sortOrder: number;
  isActive: boolean;
}

interface StageConfig {
  enabled: boolean;
  isAlways: boolean;
  conditionDescription: string;
}

interface GroupStagesConfigProps {
  groupId: string;
}

export function GroupStagesConfig({ groupId }: GroupStagesConfigProps) {
  const { data: allStages, isLoading: stagesLoading } = useQuery({
    queryKey: ["stages"],
    queryFn: () =>
      apiFetch<{ success: boolean; data: Stage[] }>("/api/stages").then(
        (r) => r.data
      ),
  });

  const { data: group, isLoading: groupLoading } = useEvaluationGroup(groupId);
  const updateStages = useUpdateGroupStages(groupId);

  const [configs, setConfigs] = useState<Record<string, StageConfig>>({});
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (!allStages || !group || initialized) return;

    const existingMap = new Map<string, EvaluationGroupStage>();
    if (group.stages) {
      for (const s of group.stages) {
        existingMap.set(s.stageId, s);
      }
    }

    const initial: Record<string, StageConfig> = {};
    for (const stage of allStages) {
      if (!stage.isActive) continue;
      // Only include stages of the same role as the group — BM groups can't
      // map KC stages and vice versa.
      if (stage.role !== group.role) continue;
      const existing = existingMap.get(stage.id);
      initial[stage.id] = {
        enabled: !!existing,
        isAlways: existing?.isAlways ?? true,
        conditionDescription: existing?.conditionDescription ?? "",
      };
    }
    setConfigs(initial);
    setInitialized(true);
  }, [allStages, group, initialized]);

  const updateConfig = (
    stageId: string,
    patch: Partial<StageConfig>
  ) => {
    setConfigs((prev) => ({
      ...prev,
      [stageId]: { ...prev[stageId], ...patch },
    }));
  };

  const handleSave = () => {
    const stages = Object.entries(configs)
      .filter(([, cfg]) => cfg.enabled)
      .map(([stageId, cfg]) => ({
        stageId,
        isAlways: cfg.isAlways,
        conditionType: (!cfg.isAlways && cfg.conditionDescription?.trim())
          ? `condition_${stageId.slice(0, 8)}`
          : null,
        conditionDescription: (!cfg.isAlways && cfg.conditionDescription?.trim())
          ? cfg.conditionDescription
          : null,
      }));

    updateStages.mutate(stages);
  };

  if (stagesLoading || groupLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const activeStages = (allStages ?? [])
    .filter((s) => s.isActive && s.role === group?.role)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (activeStages.length === 0) {
    return (
      <p className="py-4 text-sm text-muted-foreground">
        Немає активних етапів. Спочатку створіть етапи.
      </p>
    );
  }

  const enabledCount = Object.values(configs).filter((c) => c.enabled).length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {enabledCount} з {activeStages.length} етапів увімкнено
        </p>
        <Button
          size="sm"
          onClick={handleSave}
          disabled={updateStages.isPending}
        >
          {updateStages.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Зберегти
        </Button>
      </div>

      <div className="space-y-3">
        {activeStages.map((stage) => {
          const cfg = configs[stage.id];
          if (!cfg) return null;

          return (
            <div
              key={stage.id}
              className={`rounded-lg border p-4 transition-colors ${
                cfg.enabled ? "border-blue-200 bg-blue-50/50" : "border-gray-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Switch
                    checked={cfg.enabled}
                    onCheckedChange={(checked) =>
                      updateConfig(stage.id, { enabled: checked })
                    }
                  />
                  <div>
                    <span className="font-medium text-sm">{stage.name}</span>
                  </div>
                </div>
              </div>

              {cfg.enabled && (
                <div className="mt-3 ml-12 space-y-3">
                  <div className="flex items-center gap-3">
                    <Switch
                      checked={cfg.isAlways}
                      onCheckedChange={(checked) =>
                        updateConfig(stage.id, { isAlways: checked })
                      }
                    />
                    <Label className="text-sm">
                      Завжди (для всіх дзвінків цієї групи)
                    </Label>
                  </div>

                  {!cfg.isAlways && (
                    <div className="space-y-2 rounded-md border border-dashed border-amber-300 bg-amber-50/50 p-3">
                      <Label className="text-xs font-medium text-amber-800">
                        Виняток — опишіть при якій умові застосувати цей етап
                      </Label>
                      <Textarea
                        value={cfg.conditionDescription}
                        onChange={(e) =>
                          updateConfig(stage.id, {
                            conditionDescription: e.target.value,
                          })
                        }
                        placeholder="Наприклад: Якщо гість висловив заперечення — сказав 'дорого', 'подумаю', 'передзвоню' тощо"
                        rows={3}
                        className="text-sm"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
