"use client";

import { useState } from "react";
import { Plus, Pencil, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  useAdmins,
  useCreateAdmin,
  useUpdateAdmin,
  useDeleteAdmin,
  Admin,
} from "@/hooks/use-admins";

interface AdminFormState {
  fullName: string;
  email: string;
  password: string;
}

const EMPTY_FORM: AdminFormState = {
  fullName: "",
  email: "",
  password: "",
};

export function AdminsTab() {
  const { data: admins } = useAdmins();
  const createAdmin = useCreateAdmin();
  const updateAdmin = useUpdateAdmin();
  const deleteAdmin = useDeleteAdmin();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AdminFormState>(EMPTY_FORM);

  const adminList = (admins ?? []) as Admin[];

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (admin: Admin) => {
    setEditingId(admin.id);
    setForm({
      fullName: admin.fullName,
      email: admin.email,
      password: "",
    });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (editingId) {
      updateAdmin.mutate(
        {
          id: editingId,
          fullName: form.fullName,
          email: form.email,
          ...(form.password ? { password: form.password } : {}),
        },
        { onSuccess: () => setDialogOpen(false) }
      );
    } else {
      createAdmin.mutate(
        {
          fullName: form.fullName,
          email: form.email,
          password: form.password,
          role: "admin",
        },
        { onSuccess: () => setDialogOpen(false) }
      );
    }
  };

  const handleDelete = (id: string) => {
    if (confirm("Видалити користувача?")) {
      deleteAdmin.mutate(id);
    }
  };

  const isPending = createAdmin.isPending || updateAdmin.isPending;

  const renderAdminRow = (admin: Admin) => {
    const isOwner = admin.role === "owner";
    return (
      <div
        key={admin.id}
        className="flex items-center justify-between rounded-lg border p-3"
      >
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
          <span className="text-sm font-medium">{admin.fullName}</span>
          <span className="text-xs text-muted-foreground">{admin.email}</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => openEdit(admin)}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          {!isOwner && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={() => handleDelete(admin.id)}
              title="Видалити користувача"
            >
              <UserX className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {adminList.length} користувачів
        </p>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Додати користувача
        </Button>
      </div>

      {adminList.length > 0 ? (
        <div className="space-y-2">
          {adminList.map(renderAdminRow)}
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Користувачів ще немає.
          </CardContent>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Редагувати користувача" : "Новий користувач"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="adm-fullName">Ім&apos;я</Label>
              <Input
                id="adm-fullName"
                value={form.fullName}
                onChange={(e) =>
                  setForm((f) => ({ ...f, fullName: e.target.value }))
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="adm-email">Email</Label>
              <Input
                id="adm-email"
                type="email"
                value={form.email}
                onChange={(e) =>
                  setForm((f) => ({ ...f, email: e.target.value }))
                }
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="adm-password">
                Пароль{editingId ? " (залиште порожнім, щоб не змінювати)" : ""}
              </Label>
              <Input
                id="adm-password"
                type="password"
                value={form.password}
                onChange={(e) =>
                  setForm((f) => ({ ...f, password: e.target.value }))
                }
                required={!editingId}
                placeholder={editingId ? "Без змін" : ""}
              />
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
