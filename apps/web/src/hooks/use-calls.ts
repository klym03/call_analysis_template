"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./use-api";
import { toast } from "sonner";

// ---------- Queries ----------

export function useCalls(filters?: Record<string, string | number | boolean | undefined>) {
  const params = new URLSearchParams();
  if (filters) {
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== "") {
        params.set(key, String(value));
      }
    }
  }
  const qs = params.toString();
  const path = qs ? `/api/calls?${qs}` : "/api/calls";

  return useQuery({
    queryKey: ["calls", filters],
    queryFn: () => apiFetch<{ success: boolean; data: unknown }>(path).then((r) => r.data),
    // No blanket polling — `useCall` for the detail page already polls while
    // a call is processing; list view is invalidated by mutations.
  });
}

export function useCall(id: string | undefined) {
  return useQuery({
    queryKey: ["calls", id],
    queryFn: () =>
      apiFetch<{ success: boolean; data: unknown }>(`/api/calls/${id}`).then((r) => r.data),
    enabled: !!id,
    refetchInterval: (query) => {
      const data = query.state.data as { status?: string } | undefined;
      // Auto-refresh every 3s while call is processing
      return data?.status === "processing" || data?.status === "pending" ? 3000 : false;
    },
  });
}

// ---------- Mutations ----------

export function useAnalyzeCall() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ success: boolean; data: unknown }>(`/api/calls/${id}/analyze`, {
        method: "POST",
      }),
    onMutate: (id) => {
      // Optimistic: set status to processing immediately
      qc.setQueryData(["calls", id], (old: any) =>
        old ? { ...old, status: "processing" } : old
      );
    },
    onSuccess: (_data, id) => {
      toast.success("Аналiз запущено");
      qc.invalidateQueries({ queryKey: ["calls"] });
      qc.invalidateQueries({ queryKey: ["calls", id] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useBulkAnalyze() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (ids: string[]) =>
      apiFetch<{ success: boolean; data: { queued: number; message: string } }>(
        "/api/calls/bulk-analyze",
        {
          method: "POST",
          body: JSON.stringify({ callIds: ids }),
        },
      ),
    onSuccess: (_data, variables) => {
      toast.success(`Запущено аналіз ${variables.length} дзвінків`);
      qc.invalidateQueries({ queryKey: ["calls"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useRetranscribe() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, runAnalysis = true }: { id: string; runAnalysis?: boolean }) =>
      apiFetch<{ success: boolean; data: { message: string; segments: number } }>(
        `/api/calls/${id}/retranscribe`,
        {
          method: "POST",
          body: JSON.stringify({ runAnalysis }),
        }
      ),
    onMutate: ({ id }) => {
      // Optimistic: set status to processing immediately
      qc.setQueryData(["calls", id], (old: any) =>
        old ? { ...old, status: "processing" } : old
      );
    },
    onSuccess: (data, { id }) => {
      toast.success((data.data as { message: string }).message);
      qc.invalidateQueries({ queryKey: ["calls"] });
      qc.invalidateQueries({ queryKey: ["calls", id] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useDeleteCall() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ success: boolean }>(`/api/calls/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      toast.success("Дзвінок видалено");
      qc.invalidateQueries({ queryKey: ["calls"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateTranscript() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, transcript }: { id: string; transcript: Array<{ text: string; start_time: number; end_time: number; speaker: string }> }) =>
      apiFetch<{ success: boolean }>(`/api/calls/${id}/transcript`, {
        method: "PATCH",
        body: JSON.stringify({ transcript }),
      }),
    onSuccess: () => {
      toast.success("Транскрипт оновлено");
      qc.invalidateQueries({ queryKey: ["calls"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateCallManager() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({ id, managerId }: { id: string; managerId: string | null }) =>
      apiFetch<{ success: boolean }>(`/api/calls/${id}/manager`, {
        method: "PATCH",
        body: JSON.stringify({ managerId }),
      }),
    onSuccess: (_data, { id }) => {
      qc.invalidateQueries({ queryKey: ["calls", id] });
      qc.invalidateQueries({ queryKey: ["calls"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

