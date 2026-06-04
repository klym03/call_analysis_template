"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./use-api";
import { toast } from "sonner";

// ---------- Types ----------

export type CriteriaDirection = "all" | "incoming" | "outgoing";

export interface Criterion {
  id: string;
  name: string;
  description: string | null;
  stageId: string;
  stageName: string | null;
  promptHint: string | null;
  appliesToDirection: CriteriaDirection;
  isActive: boolean;
  sortOrder: number;
}

// ---------- Mutations ----------

export function useCreateCriteria() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      apiFetch<{ success: boolean; data: unknown }>("/api/criteria", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Критерій створено");
      qc.invalidateQueries({ queryKey: ["criteria"] });
      qc.invalidateQueries({ queryKey: ["stages"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateCriteria() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Record<string, unknown>) =>
      apiFetch<{ success: boolean; data: unknown }>(`/api/criteria/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Критерій оновлено");
      qc.invalidateQueries({ queryKey: ["criteria"] });
      qc.invalidateQueries({ queryKey: ["stages"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useDeleteCriteria() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ success: boolean }>(`/api/criteria/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      toast.success("Критерій деактивовано");
      qc.invalidateQueries({ queryKey: ["criteria"] });
      qc.invalidateQueries({ queryKey: ["stages"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useReorderCriteria() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (orderedIds: string[]) =>
      apiFetch<{ success: boolean }>("/api/criteria/reorder", {
        method: "POST",
        body: JSON.stringify({
          items: orderedIds.map((id, index) => ({ id, sortOrder: index })),
        }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["criteria"] });
      qc.invalidateQueries({ queryKey: ["stages"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}
