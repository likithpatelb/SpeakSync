export type LanguageMode = "hinglish" | "auto" | "en" | "hi";
export type TranscriptionStatus = "completed" | "edited" | "draft";
export type SortOption = "newest" | "oldest" | "longest";
export type ExportFormat = "txt" | "md" | "json" | "srt";

export interface TranscriptionSegment {
  id: string;
  transcription_id: string;
  sequence_index: number;
  text: string;
  detected_language: string | null;
  start_ms: number;
  end_ms: number;
  confidence: number | null;
  created_at: string;
}

export interface TranscriptionSummary {
  id: string;
  title: string;
  full_text: string;
  language_mode: LanguageMode;
  detected_languages: string[];
  duration_seconds: number;
  word_count: number;
  status: TranscriptionStatus;
  model_used: string;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface TranscriptionDetail extends TranscriptionSummary {
  original_text: string;
  segments: TranscriptionSegment[];
}

export interface PaginatedTranscriptions {
  items: TranscriptionSummary[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface LanguageBreakdownItem {
  language_mode: string;
  count: number;
  percentage: number;
}

export interface DashboardStats {
  total_transcriptions: number;
  total_duration_seconds: number;
  total_words: number;
  language_breakdown: LanguageBreakdownItem[];
  recent_transcriptions: TranscriptionSummary[];
}

export interface TranscriptionUpdatePayload {
  title?: string;
  full_text?: string;
  language_mode?: LanguageMode;
  is_pinned?: boolean;
}

export interface SegmentCreatePayload {
  sequence_index: number;
  text: string;
  detected_language?: string | null;
  start_ms: number;
  end_ms: number;
  confidence?: number | null;
}

export interface TranscriptionCreatePayload {
  title: string;
  full_text: string;
  language_mode: LanguageMode;
  detected_languages?: string[];
  duration_seconds: number;
  model_used?: string;
  status?: TranscriptionStatus;
  is_pinned?: boolean;
  segments?: SegmentCreatePayload[];
}

export interface HealthStatus {
  status: string;
  app: string;
  environment: string;
  db: string;
  stt_provider?: "gemini_live" | "faster_whisper";
  gemini_model?: string;
  gemini_configured?: boolean;
  stt_ready?: boolean;
  whisper_model: string;
  model_loaded: boolean;
}
