import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  createTranscription,
  deleteTranscription,
  fetchDashboardStats,
  fetchHealth,
  fetchTranscription,
  fetchTranscriptions,
  restoreTranscription,
  updateTranscription,
  type ListTranscriptionsParams,
} from "@/lib/api";
import type {
  TranscriptionCreatePayload,
  TranscriptionUpdatePayload,
} from "@/types/transcription";

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: fetchHealth,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useDashboardStats() {
  return useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: fetchDashboardStats,
  });
}

export function useTranscriptions(params: ListTranscriptionsParams) {
  return useQuery({
    queryKey: ["transcriptions", params],
    queryFn: () => fetchTranscriptions(params),
    placeholderData: keepPreviousData,
  });
}

export function useTranscription(id: string | undefined) {
  return useQuery({
    queryKey: ["transcription", id],
    queryFn: () => fetchTranscription(id!),
    enabled: Boolean(id),
  });
}

export function useCreateTranscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: TranscriptionCreatePayload) =>
      createTranscription(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["transcriptions"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
  });
}

export function useUpdateTranscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: TranscriptionUpdatePayload;
    }) => updateTranscription(id, payload),
    onSuccess: (updated) => {
      qc.setQueryData(["transcription", updated.id], updated);
      qc.invalidateQueries({ queryKey: ["transcriptions"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
  });
}

export function useRestoreTranscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => restoreTranscription(id),
    onSuccess: (restored) => {
      qc.setQueryData(["transcription", restored.id], restored);
      qc.invalidateQueries({ queryKey: ["transcriptions"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
  });
}

export function useDeleteTranscription() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTranscription(id),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: ["transcription", id] });
      qc.invalidateQueries({ queryKey: ["transcriptions"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
  });
}
