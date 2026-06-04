"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./use-api";
import { toast } from "sonner";

// ---------- Types ----------

export interface EvaluationGroupStage {
  stageId: string;
  isAlways: boolean;
  conditionType: string | null;
  conditionDescription: string | null;
  stage?: {
    id: string;
    name: string;
    slug: string;
    sortOrder: number;
  };
}

export type EvaluationGroupRole = "bm" | "kc";

export interface EvaluationGroup {
  id: string;
  name: string;
  slug: string;
  role: EvaluationGroupRole;
  description: string | null;
  isActive: boolean;
  stages?: EvaluationGroupStage[];
}

// ---------- Queries ----------

export function useEvaluationGroups() {
  return useQuery({
    queryKey: ["evaluation-groups"],
    queryFn: () =>
      apiFetch<{ success: boolean; data: EvaluationGroup[] }>(
        "/api/evaluation-groups"
      ).then((r) => r.data),
  });
}

export function useEvaluationGroup(id: string | null) {
  return useQuery({
    queryKey: ["evaluation-groups", id],
    queryFn: () =>
      apiFetch<{ success: boolean; data: EvaluationGroup }>(
        `/api/evaluation-groups/${id}`
      ).then((r) => r.data),
    enabled: !!id,
  });
}

// ---------- Mutations ----------

export function useCreateEvaluationGroup() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      apiFetch<{ success: boolean; data: EvaluationGroup }>(
        "/api/evaluation-groups",
        {
          method: "POST",
          body: JSON.stringify(body),
        }
      ),
    onSuccess: () => {
      toast.success("Групу створено");
      qc.invalidateQueries({ queryKey: ["evaluation-groups"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateEvaluationGroup() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Record<string, unknown>) =>
      apiFetch<{ success: boolean; data: EvaluationGroup }>(
        `/api/evaluation-groups/${id}`,
        {
          method: "PATCH",
          body: JSON.stringify(body),
        }
      ),
    onSuccess: () => {
      toast.success("Групу оновлено");
      qc.invalidateQueries({ queryKey: ["evaluation-groups"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useDeleteEvaluationGroup() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ success: boolean }>(`/api/evaluation-groups/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      toast.success("Групу видалено");
      qc.invalidateQueries({ queryKey: ["evaluation-groups"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateGroupStages(groupId: string) {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (
      stages: {
        stageId: string;
        isAlways: boolean;
        conditionType?: string | null;
        conditionDescription?: string | null;
      }[]
    ) =>
      apiFetch<{ success: boolean }>(
        `/api/evaluation-groups/${groupId}/stages`,
        {
          method: "PUT",
          body: JSON.stringify({ stages }),
        }
      ),
    onSuccess: () => {
      toast.success("Етапи групи оновлено");
      qc.invalidateQueries({ queryKey: ["evaluation-groups"] });
      qc.invalidateQueries({ queryKey: ["evaluation-groups", groupId] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}
