import type { UserSettings, UserSettingsUpdatePayload } from "@/types/settings";
import type {
  DashboardStats,
  ExportFormat,
  HealthStatus,
  LanguageMode,
  PaginatedTranscriptions,
  SortOption,
  TranscriptionCreatePayload,
  TranscriptionDetail,
  TranscriptionStatus,
  TranscriptionUpdatePayload,
} from "@/types/transcription";

const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || "/api/v1"
).replace(/\/$/, "");

export class ApiError extends Error {
  code: string;
  status: number;
  details: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
      ...init,
    });
  } catch (error) {
    throw new ApiError(
      "NETWORK_ERROR",
      error instanceof Error
        ? error.message
        : "Unable to connect to the server. Please check your connection.",
      0
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const body = isJson ? await response.json() : null;

  if (!response.ok) {
    const errObj = body?.error;
    throw new ApiError(
      errObj?.code ?? `HTTP_${response.status}`,
      errObj?.message ?? `Request failed with status ${response.status}`,
      response.status,
      errObj?.details
    );
  }

  return body as T;
}
export function fetchHealth(): Promise<HealthStatus> {
  return request<HealthStatus>("/health");
}
export function getWebSocketTranscribeUrl(): string {
  const envUrl = import.meta.env.VITE_WS_BASE_URL as string | undefined;

  if (envUrl) {
    return `${envUrl.replace(/\/$/, "")}/ws/transcribe`;
  }

  if (typeof window !== "undefined") {
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${window.location.host}/api/v1/ws/transcribe`;
  }

  return "ws://localhost:8000/api/v1/ws/transcribe";
}

export function fetchDashboardStats(): Promise<DashboardStats> {
  return request<DashboardStats>("/dashboard/stats");
}

export interface ListTranscriptionsParams {
  q?: string;
  language?: LanguageMode | "";
  status?: TranscriptionStatus | "";
  pinned_only?: boolean;
  sort?: SortOption;
  page?: number;
  limit?: number;
}

export function fetchTranscriptions(
  params: ListTranscriptionsParams = {}
): Promise<PaginatedTranscriptions> {
  const search = new URLSearchParams();
  if (params.q?.trim()) search.set("q", params.q.trim());
  if (params.language) search.set("language", params.language);
  if (params.status) search.set("status", params.status);
  if (params.pinned_only) search.set("pinned_only", "true");
  if (params.sort) search.set("sort", params.sort);
  if (params.page) search.set("page", String(params.page));
  if (params.limit) search.set("limit", String(params.limit));

  const qs = search.toString();
  return request<PaginatedTranscriptions>(`/transcriptions${qs ? `?${qs}` : ""}`);
}

export function fetchTranscription(id: string): Promise<TranscriptionDetail> {
  return request<TranscriptionDetail>(`/transcriptions/${id}`);
}

export function createTranscription(
  payload: TranscriptionCreatePayload
): Promise<TranscriptionDetail> {
  return request<TranscriptionDetail>("/transcriptions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateTranscription(
  id: string,
  payload: TranscriptionUpdatePayload
): Promise<TranscriptionDetail> {
  return request<TranscriptionDetail>(`/transcriptions/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function restoreTranscription(id: string): Promise<TranscriptionDetail> {
  return request<TranscriptionDetail>(`/transcriptions/${id}/restore`, {
    method: "POST",
  });
}

export function deleteTranscription(id: string): Promise<void> {
  return request<void>(`/transcriptions/${id}`, {
    method: "DELETE",
  });
}

export function getExportDownloadUrl(id: string, format: ExportFormat): string {
  return `${API_BASE}/transcriptions/${id}/export?format=${format}`;
}

export function fetchSettings(): Promise<UserSettings> {
  return request<UserSettings>("/settings");
}

export function updateSettings(
  payload: UserSettingsUpdatePayload
): Promise<UserSettings> {
  return request<UserSettings>("/settings", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}
