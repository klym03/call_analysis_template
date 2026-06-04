"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./use-api";
import { toast } from "sonner";

// ---------- Types ----------

export interface Manager {
  id: string;
  fullName: string;
  email: string;
  role: string;
  sipNumber: string | null;
  isActive: boolean;
}

// ---------- Queries ----------

export function useManagers() {
  return useQuery({
    queryKey: ["managers"],
    queryFn: () =>
      apiFetch<{ success: boolean; data: Manager[] }>("/api/managers?role=manager").then(
        (r) => r.data
      ),
  });
}

// ---------- Mutations ----------

export function useCreateManager() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (body: {
      fullName: string;
      sipNumber?: string | null;
    }) =>
      apiFetch<{ success: boolean; data: Manager }>("/api/managers", {
        method: "POST",
        body: JSON.stringify({
          fullName: body.fullName,
          role: "manager",
          sipNumber: body.sipNumber ?? undefined,
        }),
      }),
    onSuccess: () => {
      toast.success("Оператора створено");
      qc.invalidateQueries({ queryKey: ["managers"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateManager() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      fullName?: string;
      sipNumber?: string | null;
      isActive?: boolean;
    }) =>
      apiFetch<{ success: boolean; data: Manager }>(`/api/managers/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Оператора оновлено");
      qc.invalidateQueries({ queryKey: ["managers"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useDeleteManager() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ success: boolean }>(`/api/managers/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      toast.success("Оператора видалено");
      qc.invalidateQueries({ queryKey: ["managers"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}
