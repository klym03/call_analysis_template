"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./use-api";
import { toast } from "sonner";

// ---------- Types ----------

export interface Stage {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  weight: number;
  sortOrder: number;
  isActive: boolean;
  criteriaCount: number;
}

export interface StageWithCriteria extends Stage {
  criteria: StageCriterion[];
}

export interface StageCriterion {
  id: string;
  name: string;
  description: string | null;
  promptHint: string | null;
  appliesToDirection: "all" | "incoming" | "outgoing";
  isActive: boolean;
  sortOrder: number;
}

// ---------- Queries ----------

export function useStages() {
  return useQuery({
    queryKey: ["stages"],
    queryFn: () =>
      apiFetch<{ success: boolean; data: Stage[] }>("/api/stages").then(
        (r) => r.data
      ),
  });
}

export function useStage(id: string | null) {
  return useQuery({
    queryKey: ["stages", id],
    queryFn: () =>
      apiFetch<{ success: boolean; data: StageWithCriteria }>(
        `/api/stages/${id}`
      ).then((r) => r.data),
    enabled: !!id,
  });
}

// ---------- Mutations ----------

export function useCreateStage() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      apiFetch<{ success: boolean; data: unknown }>("/api/stages", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Етап створено");
      qc.invalidateQueries({ queryKey: ["stages"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateStage() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Record<string, unknown>) =>
      apiFetch<{ success: boolean; data: unknown; recomputed?: number }>(
        `/api/stages/${id}`,
        {
          method: "PATCH",
          body: JSON.stringify(body),
        }
      ),
    onSuccess: (res) => {
      // A weight change recomputes every call's score server-side, so the
      // cached call list, detail, and analytics are now stale → refresh them.
      if (typeof res.recomputed === "number") {
        toast.success(`Етап оновлено · перераховано дзвінків: ${res.recomputed}`);
        qc.invalidateQueries({ queryKey: ["calls"] });
        qc.invalidateQueries({ queryKey: ["analytics"] });
      } else {
        toast.success("Етап оновлено");
      }
      qc.invalidateQueries({ queryKey: ["stages"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useDeleteStage() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ success: boolean }>(`/api/stages/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      toast.success("Етап видалено");
      qc.invalidateQueries({ queryKey: ["stages"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useReorderStages() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (orderedIds: string[]) =>
      apiFetch<{ success: boolean }>("/api/stages/reorder", {
        method: "POST",
        body: JSON.stringify({ orderedIds }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["stages"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}
