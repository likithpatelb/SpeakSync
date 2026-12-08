import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getWebSocketTranscribeUrl } from "@/lib/api";
import type { ScriptPreference } from "@/types/settings";
import type { LanguageMode, TranscriptionSegment } from "@/types/transcription";
import type {
  LiveSegment,
  RecordingLifecycleState,
  WSServerEvent,
} from "@/types/ws";

export interface CompletedSessionResult {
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

export function useTranscriptionWS() {
  const queryClient = useQueryClient();

  const [lifecycle, setLifecycle] = useState<RecordingLifecycleState>("idle");
  const [wsError, setWsError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [providerInfo, setProviderInfo] = useState<{
    provider: string;
    model: string;
  } | null>(null);

  const [segments, setSegments] = useState<LiveSegment[]>([]);
  const [partialText, setPartialText] = useState("");
  const [partialLanguage, setPartialLanguage] = useState<string | null>(null);
  const [completedSession, setCompletedSession] =
    useState<CompletedSessionResult | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const intentionalCloseRef = useRef(false);

  const closeSocket = useCallback(() => {
    intentionalCloseRef.current = true;
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
  }, []);

  const connectAndStart = useCallback(
    (opts: {
      languageMode: LanguageMode;
      title?: string;
      autoSave: boolean;
      scriptPreference: ScriptPreference;
    }): Promise<boolean> => {
      return new Promise((resolve) => {
        closeSocket();
        intentionalCloseRef.current = false;
        setWsError(null);
        setSegments([]);
        setPartialText("");
        setPartialLanguage(null);
        setCompletedSession(null);
        setIsSpeaking(false);
        setLifecycle("connecting");

        const ws = new WebSocket(getWebSocketTranscribeUrl());
        ws.binaryType = "arraybuffer";
        wsRef.current = ws;

        let settled = false;
        const timeoutId = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            setWsError("Timed out connecting to transcription WebSocket.");
            setLifecycle("error");
            closeSocket();
            resolve(false);
          }
        }, 12_000);

        ws.onmessage = (event) => {
          if (typeof event.data !== "string") return;
          let msg: WSServerEvent;
          try {
            msg = JSON.parse(event.data) as WSServerEvent;
          } catch {
            return;
          }

          switch (msg.type) {
            case "session.ready":
              setProviderInfo({ provider: msg.provider, model: msg.model });
              ws.send(
                JSON.stringify({
                  type: "control.start",
                  language_mode: opts.languageMode,
                  title: opts.title?.trim() || undefined,
                  auto_save: opts.autoSave,
                  hinglish_script_preference: opts.scriptPreference,
                })
              );
              break;

            case "session.started":
              setProviderInfo({ provider: msg.provider, model: msg.model });
              setLifecycle("recording");
              if (!settled) {
                settled = true;
                window.clearTimeout(timeoutId);
                resolve(true);
              }
              break;

            case "vad.status":
              setIsSpeaking(msg.is_speaking);
              break;

            case "transcript.partial":
              setPartialText(msg.text);
              setPartialLanguage(msg.detected_language);
              break;

            case "transcript.final":
              setPartialText("");
              setPartialLanguage(null);
              setSegments((prev) => {
                if (prev.some((s) => s.segment_id === msg.segment_id)) {
                  return prev;
                }
                return [
                  ...prev,
                  {
                    segment_id: msg.segment_id,
                    text: msg.text,
                    detected_language: msg.detected_language,
                    start_ms: msg.start_ms,
                    end_ms: msg.end_ms,
                    confidence: msg.confidence,
                  },
                ];
              });
              break;

            case "session.paused":
              setIsSpeaking(false);
              setPartialText("");
              setLifecycle("paused");
              break;

            case "session.resumed":
              setLifecycle("recording");
              break;

            case "session.completed":
              setIsSpeaking(false);
              setPartialText("");
              setLifecycle("idle");
              setCompletedSession({
                transcription_id: msg.transcription_id,
                title: msg.title,
                full_text: msg.full_text,
                language_mode: msg.language_mode,
                detected_languages: msg.detected_languages,
                duration_seconds: msg.duration_seconds,
                word_count: msg.word_count,
                model_used: msg.model_used,
                saved: msg.saved,
                segments: msg.segments,
              });
              if (msg.saved) {
                queryClient.invalidateQueries({ queryKey: ["transcriptions"] });
                queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
              }
              closeSocket();
              break;

            case "error":
              setWsError(msg.message);
              if (!msg.recoverable || !settled) {
                setLifecycle("error");
                if (!settled) {
                  settled = true;
                  window.clearTimeout(timeoutId);
                  resolve(false);
                }
              }
              break;
          }
        };

        ws.onerror = () => {
          setWsError("WebSocket connection error occurred.");
          setLifecycle("error");
          if (!settled) {
            settled = true;
            window.clearTimeout(timeoutId);
            resolve(false);
          }
        };

        ws.onclose = () => {
          window.clearTimeout(timeoutId);
          if (!intentionalCloseRef.current) {
            setWsError((prev) =>
              prev ?? "WebSocket connection closed unexpectedly."
            );
            setLifecycle((curr) => (curr === "idle" ? "idle" : "error"));
            if (!settled) {
              settled = true;
              resolve(false);
            }
          }
        };
      });
    },
    [closeSocket, queryClient]
  );

  const sendPcmFrame = useCallback((buffer: ArrayBuffer) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(buffer);
    }
  }, []);

  const sendPause = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "control.pause" }));
    }
  }, []);

  const sendResume = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "control.resume" }));
    }
  }, []);

  const sendStop = useCallback(
    (opts: { title?: string; autoSave: boolean }) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        setLifecycle("stopping");
        ws.send(
          JSON.stringify({
            type: "control.stop",
            title: opts.title?.trim() || undefined,
            auto_save: opts.autoSave,
          })
        );
      } else {
        setLifecycle("idle");
      }
    },
    []
  );

  const resetSession = useCallback(() => {
    closeSocket();
    setSegments([]);
    setPartialText("");
    setPartialLanguage(null);
    setWsError(null);
    setCompletedSession(null);
    setIsSpeaking(false);
    setLifecycle("idle");
  }, [closeSocket]);

  useEffect(() => {
    return () => {
      closeSocket();
    };
  }, [closeSocket]);

  return {
    lifecycle,
    wsError,
    isSpeaking,
    providerInfo,
    segments,
    partialText,
    partialLanguage,
    completedSession,
    connectAndStart,
    sendPcmFrame,
    sendPause,
    sendResume,
    sendStop,
    resetSession,
  };
}
