"use client";

import { useState } from "react";
import {
  Plus,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronUp,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  GroupForm,
  GroupFormValues,
} from "@/components/evaluation-groups/group-form";
import { GroupStagesConfig } from "@/components/evaluation-groups/group-stages-config";
import {
  useEvaluationGroups,
  useCreateEvaluationGroup,
  useUpdateEvaluationGroup,
  useDeleteEvaluationGroup,
  EvaluationGroup,
} from "@/hooks/use-evaluation-groups";

type RoleFilter = "all" | "bm" | "kc";

export function GroupsTab() {
  const { data: groups } = useEvaluationGroups();
  const createGroup = useCreateEvaluationGroup();
  const updateGroup = useUpdateEvaluationGroup();
  const deleteGroup = useDeleteEvaluationGroup();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<EvaluationGroup | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");

  const groupList = (groups as EvaluationGroup[] | undefined) ?? [];

  // Sort: BM first, then KC; inside each role — by sortOrder (already returned by API)
  const sortedGroups = [...groupList]
    .filter((g) => roleFilter === "all" || g.role === roleFilter)
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === "bm" ? -1 : 1;
      return 0;
    });

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openEdit = (group: EvaluationGroup) => {
    setEditing(group);
    setDialogOpen(true);
  };

  const handleSave = (values: GroupFormValues) => {
    if (editing) {
      updateGroup.mutate(
        { id: editing.id, ...values },
        { onSuccess: () => setDialogOpen(false) }
      );
    } else {
      createGroup.mutate({ ...values }, {
        onSuccess: () => setDialogOpen(false),
      });
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <p className="text-sm text-muted-foreground">
            {sortedGroups.length} типів
          </p>
          <div className="inline-flex rounded-lg border bg-background p-0.5">
            {(["all", "bm", "kc"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={
                  "rounded-md px-3 py-1 text-xs font-medium transition-colors " +
                  (roleFilter === r
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted")
                }
              >
                {r === "all" ? "Усі" : r === "bm" ? "БМ" : "КЦ"}
              </button>
            ))}
          </div>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Додати тип
        </Button>
      </div>

      <div className="space-y-4">
        {sortedGroups.map((group) => (
          <Card
            key={group.id}
          >
            <CardContent className="py-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-base">{group.name}</span>
                    <span
                      className={
                        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide " +
                        (group.role === "kc"
                          ? "bg-purple-100 text-purple-700"
                          : "bg-blue-100 text-blue-700")
                      }
                    >
                      {group.role === "kc" ? "КЦ" : "БМ"}
                    </span>
                  </div>

                  {group.description && (
                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      {group.description}
                    </p>
                  )}

                  <div className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                    <Layers className="h-3 w-3" />
                    <span>
                      {group.stages?.length ?? 0} етапів
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => toggleExpand(group.id)}
                    title="Налаштувати етапи"
                  >
                    {expandedId === group.id ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={() => openEdit(group)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => {
                      if (confirm("Видалити групу?")) {
                        deleteGroup.mutate(group.id);
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {expandedId === group.id && (
                <div className="mt-4 border-t pt-4">
                  <h3 className="mb-3 text-sm font-semibold">
                    Конфігурація етапів
                  </h3>
                  <GroupStagesConfig groupId={group.id} />
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {groupList.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Типи дзвінків ще не створені. Додайте перший тип для
            налаштування оцінювання.
          </CardContent>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Редагувати тип дзвінка" : "Новий тип дзвінка"}
            </DialogTitle>
          </DialogHeader>
          <GroupForm
            group={editing ?? undefined}
            onSave={handleSave}
            onCancel={() => setDialogOpen(false)}
            isPending={createGroup.isPending || updateGroup.isPending}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
