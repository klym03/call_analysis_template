"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./use-api";

export interface PromptInfo {
  slug: string;
  name: string;
  updatedAt: string;
  length: number;
}

export interface PromptDetail {
  slug: string;
  name: string;
  content: string;
  updatedAt: string;
}

export interface SystemInfo {
  ai: {
    transcription: { provider: string; model: string; configured: boolean };
    classification: { model: string; stage: string };
    scoring: { model: string; stage: string };
  };
  prompts: PromptInfo[];
  queue: {
    pending: number;
    processing: number;
    failed: number;
    completed24h: number;
  };
}

export function useSystemInfo() {
  return useQuery({
    queryKey: ["system", "info"],
    queryFn: () =>
      apiFetch<{ success: boolean; data: SystemInfo }>("/api/system/info").then(
        (r) => r.data,
      ),
    refetchInterval: 30_000,
  });
}

export function usePromptDetail(slug: string | null) {
  return useQuery({
    queryKey: ["system", "prompt", slug],
    queryFn: () =>
      apiFetch<{ success: boolean; data: PromptDetail }>(
        `/api/system/prompts/${slug}`,
      ).then((r) => r.data),
    enabled: slug != null,
    staleTime: 60_000,
  });
}

export function useUpdatePrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ slug, content }: { slug: string; content: string }) =>
      apiFetch<{ success: boolean; data: PromptDetail }>(
        `/api/system/prompts/${slug}`,
        { method: "PUT", body: JSON.stringify({ content }) },
      ).then((r) => r.data),
    onSuccess: (data) => {
      // Refresh both the detail (so the dialog shows the new updatedAt) and
      // the listing (so the row's "X симв." stays accurate).
      qc.setQueryData(["system", "prompt", data.slug], data);
      qc.invalidateQueries({ queryKey: ["system", "info"] });
    },
  });
}
