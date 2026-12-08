import type { LanguageMode, TranscriptionSegment } from "./transcription";

export type RecordingLifecycleState =
  | "idle"
  | "connecting"
  | "recording"
  | "paused"
  | "stopping"
  | "error";

export interface LiveSegment {
  segment_id: number;
  text: string;
  detected_language: string | null;
  start_ms: number;
  end_ms: number;
  confidence: number | null;
}

export type WSServerEvent =
  | {
      type: "session.ready";
      session_id: string;
      provider: string;
      model: string;
    }
  | {
      type: "session.started";
      session_id: string;
      language_mode: LanguageMode;
      provider: string;
      model: string;
    }
  | {
      type: "vad.status";
      is_speaking: boolean;
    }
  | {
      type: "transcript.partial";
      segment_id: number;
      text: string;
      detected_language: string | null;
      start_ms: number;
      end_ms: number;
    }
  | {
      type: "transcript.final";
      segment_id: number;
      text: string;
      detected_language: string | null;
      start_ms: number;
      end_ms: number;
      confidence: number | null;
    }
  | { type: "session.paused" }
  | { type: "session.resumed" }
  | { type: "pong" }
  | {
      type: "session.completed";
      transcription_id: string | null;
      title: string;
      full_text: string;
      language_mode: LanguageMode;
      detected_languages: string[];
      duration_seconds: number;
      word_count: number;
      model_used: string;
      saved: boolean;
      segments: TranscriptionSegment[];
    }
  | {
      type: "error";
      code: string;
      message: string;
      recoverable: boolean;
    };
