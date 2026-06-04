"use client";

import { useState } from "react";
import { Plus, Pencil, Trash2, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useManagers,
  useCreateManager,
  useUpdateManager,
  useDeleteManager,
  Manager,
} from "@/hooks/use-managers";

// ---------- Types ----------

interface OperatorFormState {
  fullName: string;
  sipNumber: string;
}

const EMPTY_FORM: OperatorFormState = {
  fullName: "",
  sipNumber: "",
};

// ---------- Component ----------

export function ManagersTab() {
  const { data: managers } = useManagers();

  const createManager = useCreateManager();
  const updateManager = useUpdateManager();
  const deleteManager = useDeleteManager();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<OperatorFormState>(EMPTY_FORM);

  const operators = (managers ?? []) as Manager[];
  const sortedOperators = [...operators].sort((a, b) =>
    a.fullName.localeCompare(b.fullName, "uk"),
  );

  const isPending = createManager.isPending || updateManager.isPending;

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (operator: Manager) => {
    setEditingId(operator.id);
    setForm({
      fullName: operator.fullName,
      sipNumber: operator.sipNumber ?? "",
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sipNumber = form.sipNumber.trim() || null;
    try {
      if (editingId) {
        await updateManager.mutateAsync({
          id: editingId,
          fullName: form.fullName,
          sipNumber,
        });
      } else {
        await createManager.mutateAsync({
          fullName: form.fullName,
          sipNumber,
        });
      }
      setDialogOpen(false);
    } catch {
      // toast raised by the mutation — dialog stays open
    }
  };

  const handleDelete = (id: string) => {
    if (confirm("Видалити оператора?")) {
      deleteManager.mutate(id);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">
            {operators.length}{" "}
            {operators.length === 1 ? "оператор" : "операторів"}
          </p>
          <p className="text-xs text-muted-foreground">
            SIP — внутрішній номер оператора в Binotel (наприклад: 917).
          </p>
        </div>
        <Button onClick={openCreate} className="w-full shrink-0 sm:w-auto">
          <Plus className="h-4 w-4" />
          Додати оператора
        </Button>
      </div>

      {/* Operators list */}
      {sortedOperators.length > 0 ? (
        <Card>
          <CardContent className="space-y-1.5 py-4">
            {sortedOperators.map((operator) => (
              <div
                key={operator.id}
                className="flex items-start justify-between gap-2 rounded-lg border px-3 py-2"
              >
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="break-words text-sm">{operator.fullName}</span>
                  {operator.sipNumber && (
                    <Badge variant="outline" className="font-mono text-xs">
                      <Phone className="mr-1 h-3 w-3" />
                      {operator.sipNumber}
                    </Badge>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => openEdit(operator)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive"
                    onClick={() => handleDelete(operator.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Операторів ще немає. Почніть з додавання оператора.
          </CardContent>
        </Card>
      )}

      {/* Operator dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Редагувати оператора" : "Новий оператор"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="op-fullName">Ім&apos;я та прізвище</Label>
              <Input
                id="op-fullName"
                value={form.fullName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, fullName: e.target.value }))
                }
                required
                placeholder="Іван Петренко"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="op-sip">SIP</Label>
              <Input
                id="op-sip"
                value={form.sipNumber}
                onChange={(e) =>
                  setForm((f) => ({ ...f, sipNumber: e.target.value }))
                }
                placeholder="наприклад: 917"
              />
              <p className="text-[11px] text-muted-foreground">
                Внутрішній номер оператора (Binotel). Залиш порожнім, якщо ще невідомий.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Скасувати
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Збереження..." : "Зберегти"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
