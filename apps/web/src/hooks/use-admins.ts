"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./use-api";
import { toast } from "sonner";

// ---------- Types ----------

export interface Admin {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isActive: boolean;
}

// ---------- Queries ----------

export function useAdmins() {
  return useQuery({
    queryKey: ["admins"],
    queryFn: () =>
      apiFetch<{ success: boolean; data: Admin[] }>("/api/managers?role=admin").then(
        (r) => r.data
      ),
  });
}

// ---------- Mutations ----------

export function useCreateAdmin() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (body: { fullName: string; email: string; password: string; role: string }) =>
      apiFetch<{ success: boolean; data: Admin }>("/api/managers", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Адміністратора створено");
      qc.invalidateQueries({ queryKey: ["admins"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateAdmin() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Record<string, unknown>) =>
      apiFetch<{ success: boolean; data: Admin }>(`/api/managers/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Адміністратора оновлено");
      qc.invalidateQueries({ queryKey: ["admins"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useDeleteAdmin() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ success: boolean }>(`/api/managers/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      toast.success("Адміністратора видалено");
      qc.invalidateQueries({ queryKey: ["admins"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}
