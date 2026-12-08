import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchSettings, updateSettings } from "@/lib/api";
import type { UserSettingsUpdatePayload } from "@/types/settings";

export function useSettings() {
  return useQuery({
    queryKey: ["settings"],
    queryFn: fetchSettings,
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UserSettingsUpdatePayload) => updateSettings(payload),
    onSuccess: (updated) => {
      qc.setQueryData(["settings"], updated);
    },
  });
}
