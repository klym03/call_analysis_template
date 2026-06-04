"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "./use-api";
import { toast } from "sonner";

// ---------- Types ----------

export interface SipLine {
  id: string;
  sipNumber: string;
  userId: string | null;
}

export type TelephonyProvider = "binotel" | "ringostat";

export interface Location {
  id: string;
  name: string;
  slug: string;
  isCallCenter: boolean;
  isActive: boolean;
  provider: TelephonyProvider;
  createdAt: string;
  updatedAt: string;
  sipLines: SipLine[];
  managerCount: number;
}

// ---------- Queries ----------

export function useLocations() {
  return useQuery({
    queryKey: ["locations"],
    queryFn: () =>
      apiFetch<{ success: boolean; data: Location[] }>("/api/locations").then(
        (r) => r.data
      ),
  });
}

// ---------- Mutations ----------

export function useCreateLocation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (body: { name: string; slug: string; isCallCenter?: boolean }) =>
      apiFetch<{ success: boolean; data: unknown }>("/api/locations", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Локацію створено");
      qc.invalidateQueries({ queryKey: ["locations"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateLocation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      name?: string;
      slug?: string;
      isCallCenter?: boolean;
      isActive?: boolean;
    }) =>
      apiFetch<{ success: boolean; data: unknown }>(`/api/locations/${id}`, {
        method: "PUT",
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      toast.success("Локацію оновлено");
      qc.invalidateQueries({ queryKey: ["locations"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useDeleteLocation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ success: boolean }>(`/api/locations/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      toast.success("Локацію видалено");
      qc.invalidateQueries({ queryKey: ["locations"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useAddSipLine() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({
      locationId,
      sipNumber,
      userId,
    }: {
      locationId: string;
      sipNumber: string;
      userId?: string | null;
    }) =>
      apiFetch<{ success: boolean; data: unknown }>(
        `/api/locations/${locationId}/sip-lines`,
        {
          method: "POST",
          body: JSON.stringify({ sipNumber, userId: userId ?? null }),
        }
      ),
    onSuccess: () => {
      toast.success("SIP-лінію додано");
      qc.invalidateQueries({ queryKey: ["locations"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useUpdateSipLineOperator() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({
      locationId,
      sipLineId,
      userId,
    }: {
      locationId: string;
      sipLineId: string;
      userId: string | null;
    }) =>
      apiFetch<{ success: boolean; data: unknown }>(
        `/api/locations/${locationId}/sip-lines/${sipLineId}`,
        {
          method: "PATCH",
          body: JSON.stringify({ userId }),
        }
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["locations"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}

export function useRemoveSipLine() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: ({
      locationId,
      sipLineId,
    }: {
      locationId: string;
      sipLineId: string;
    }) =>
      apiFetch<{ success: boolean }>(
        `/api/locations/${locationId}/sip-lines/${sipLineId}`,
        {
          method: "DELETE",
        }
      ),
    onSuccess: () => {
      toast.success("SIP-лінію видалено");
      qc.invalidateQueries({ queryKey: ["locations"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });
}
