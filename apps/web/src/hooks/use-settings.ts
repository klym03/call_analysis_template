"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./use-api";
import { toast } from "sonner";

// ---------- Queries ----------

export function usePollingState() {
  return useQuery({
    queryKey: ["settings", "polling"],
    queryFn: () =>
      apiFetch<{ success: boolean; data: unknown }>("/api/settings/polling").then(
        (r) => r.data
      ),
    refetchInterval: 30_000,
  });
}

// ---------- Mutations ----------

export function useUpdatePolling() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      apiFetch<{ success: boolean; data: unknown }>("/api/settings/polling", {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Налаштування полінгу оновлено");
      qc.invalidateQueries({ queryKey: ["settings", "polling"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useTestBinotel() {
  return useMutation({
    mutationFn: () =>
      apiFetch<{ success: boolean; data: unknown }>("/api/settings/binotel/test", {
        method: "POST",
      }),
    onSuccess: (data) => {
      const result = data as { success: boolean; data: { connected: boolean; message: string } };
      if (result.data.connected) {
        toast.success(result.data.message);
      } else {
        toast.error(result.data.message);
      }
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useTriggerPoll() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: () =>
      apiFetch<{ success: boolean; data: unknown }>("/api/settings/polling/test", {
        method: "POST",
      }),
    onSuccess: (data) => {
      toast.success(`Полінг завершено: ${JSON.stringify(data.data)}`);
      qc.invalidateQueries({ queryKey: ["settings", "polling"] });
      qc.invalidateQueries({ queryKey: ["calls"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}
