import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Mic,
  Save,
  Wifi,
  WifiOff,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { LanguageModeSelector } from "@/components/live/LanguageModeSelector";
import { LiveTranscriptFeed } from "@/components/live/LiveTranscriptFeed";
import { RecordingControls } from "@/components/live/RecordingControls";
import { WaveformVisualizer } from "@/components/live/WaveformVisualizer";
import { useToast } from "@/context/ToastContext";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";
import { useSettings } from "@/hooks/useSettings";
import { useCreateTranscription } from "@/hooks/useTranscriptions";
import { useTranscriptionWS } from "@/hooks/useTranscriptionWS";
import { formatDuration } from "@/lib/formatters";
import type { LanguageMode } from "@/types/transcription";

const VALID_MODES: LanguageMode[] = ["hinglish", "auto", "en", "hi"];

export function LiveWorkspacePage() {
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();
  const { data: settings } = useSettings();
  const createMutation = useCreateTranscription();

  const initialParam = searchParams.get("mode") as LanguageMode | null;
  const [languageMode, setLanguageMode] = useState<LanguageMode>(
    initialParam && VALID_MODES.includes(initialParam)
      ? initialParam
      : "hinglish"
  );
  const [title, setTitle] = useState("");
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [manualSavedId, setManualSavedId] = useState<string | null>(null);

  // Apply persisted user settings once loaded if URL didn't override mode
  useEffect(() => {
    if (settings && !initialParam) {
      setLanguageMode(settings.default_language_mode);
    }
  }, [settings, initialParam]);

  const {
    devices,
    micError,
    analyserNode,
    startCapture,
    setPaused,
    stopCapture,
  } = useAudioRecorder();

  const {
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
  } = useTranscriptionWS();

  // Recording duration clock (ticks only while active recording)
  useEffect(() => {
    if (lifecycle !== "recording") return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [lifecycle]);

  // Ensure microphone stops when backend completes or errors
  useEffect(() => {
    if (lifecycle === "idle" || lifecycle === "error") {
      void stopCapture();
    }
  }, [lifecycle, stopCapture]);

  useEffect(() => {
    if (completedSession?.saved && completedSession.transcription_id) {
      showToast(
        "Transcription saved to database",
        "success",
        `${completedSession.word_count} words captured.`
      );
    }
  }, [completedSession, showToast]);

  const autoSave = settings?.auto_save_on_stop ?? true;
  const scriptPreference = settings?.hinglish_script_preference ?? "mixed";

  const handleStart = async () => {
    setManualSavedId(null);
    setElapsedSeconds(0);

    const wsReady = await connectAndStart({
      languageMode,
      title,
      autoSave,
      scriptPreference,
    });
    if (!wsReady) return;

    const micOk = await startCapture(sendPcmFrame, selectedDeviceId || undefined);
    if (!micOk) {
      sendStop({ title, autoSave: false });
      await stopCapture();
    }
  };

  const handlePause = () => {
    setPaused(true);
    sendPause();
  };

  const handleResume = () => {
    setPaused(false);
    sendResume();
  };

  const handleStop = async () => {
    await stopCapture();
    sendStop({ title, autoSave });
  };

  const handleReset = () => {
    setElapsedSeconds(0);
    setManualSavedId(null);
    resetSession();
  };

  const combinedText = useMemo(() => {
    const parts = segments.map((s) => s.text);
    if (partialText.trim()) parts.push(partialText.trim());
    return parts.join(" ").trim();
  }, [segments, partialText]);

  const handleCopyAll = async () => {
    if (!combinedText) return;
    try {
      await navigator.clipboard.writeText(combinedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Clipboard copy failed", "error");
    }
  };

  const handleManualSave = async () => {
    if (!completedSession || !completedSession.full_text.trim()) return;
    try {
      const created = await createMutation.mutateAsync({
        title: title.trim() || completedSession.title,
        full_text: completedSession.full_text,
        language_mode: completedSession.language_mode,
        detected_languages: completedSession.detected_languages,
        duration_seconds: completedSession.duration_seconds,
        model_used: completedSession.model_used,
        segments: completedSession.segments.map((s) => ({
          sequence_index: s.sequence_index,
          text: s.text,
          detected_language: s.detected_language,
          start_ms: s.start_ms,
          end_ms: s.end_ms,
          confidence: s.confidence,
        })),
      });
      setManualSavedId(created.id);
      showToast("Transcription saved", "success", created.title);
    } catch (err) {
      showToast("Failed to save transcription", "error", (err as Error).message);
    }
  };

  const isLocked =
    lifecycle === "recording" ||
    lifecycle === "paused" ||
    lifecycle === "connecting" ||
    lifecycle === "stopping";

  const savedId = completedSession?.transcription_id ?? manualSavedId;

  return (
    <div>
      <PageHeader
        title="Live Studio"
        description="Real-time multilingual streaming over 16 kHz AudioWorklet & WebSockets."
        actions={
          <div className="flex items-center gap-2 text-xs font-medium">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
                lifecycle === "recording" || lifecycle === "paused"
                  ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                  : lifecycle === "error"
                  ? "border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
            >
              {lifecycle === "error" ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              {providerInfo ? providerInfo.model : "WebSocket Ready"}
            </span>
          </div>
        }
      />

      {/* Error Banners */}
      {(micError || wsError) && (
        <div className="mb-5 rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 flex items-start gap-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            {micError && <p>{micError}</p>}
            {wsError && <p>{wsError}</p>}
          </div>
        </div>
      )}

      {/* Post-Save Success Banner */}
      {savedId && (
        <div className="mb-5 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-emerald-800 dark:text-emerald-200 font-medium">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              Session saved cleanly ({completedSession?.word_count ?? 0} words).
            </span>
          </div>
          <Link
            to={`/transcriptions/${savedId}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors shrink-0"
          >
            View Saved Transcript
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Manual Save Banner (when auto_save_on_stop is OFF) */}
      {completedSession && !completedSession.saved && !manualSavedId && completedSession.full_text && (
        <div className="mb-5 rounded-2xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-sm font-medium text-indigo-900 dark:text-indigo-200">
            Recording finished (Auto-save is off). Save this session to PostgreSQL?
          </span>
          <button
            type="button"
            onClick={handleManualSave}
            disabled={createMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2 text-xs font-semibold text-white"
          >
            <Save className="h-3.5 w-3.5" />
            {createMutation.isPending ? "Saving..." : "Save to Database"}
          </button>
        </div>
      )}

      {/* Studio Setup & Waveform Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-5 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={lifecycle === "stopping"}
            placeholder="Session title (optional, e.g., Sprint Planning - Hinglish)"
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />

          <div className="flex flex-wrap items-center gap-3">
            <LanguageModeSelector
              value={languageMode}
              onChange={setLanguageMode}
              disabled={isLocked}
              compact
            />

            {devices.length > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5">
                <Mic className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <select
                  value={selectedDeviceId}
                  onChange={(e) => setSelectedDeviceId(e.target.value)}
                  disabled={isLocked}
                  aria-label="Select microphone"
                  className="bg-transparent text-xs text-slate-700 dark:text-slate-200 focus:outline-none max-w-[160px]"
                >
                  <option value="">Default Microphone</option>
                  {devices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Status Bar + Timer */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${
                lifecycle === "recording"
                  ? "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                  : lifecycle === "paused"
                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  lifecycle === "recording"
                    ? "bg-red-500 animate-ping"
                    : lifecycle === "paused"
                    ? "bg-amber-500"
                    : "bg-slate-400"
                }`}
              />
              {lifecycle}
            </span>

            {isSpeaking && lifecycle === "recording" && (
              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                Voice active
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-slate-400 dark:text-slate-500">
              16 kHz Mono PCM16
            </span>
            <span className="font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatDuration(elapsedSeconds)}
            </span>
          </div>
        </div>

        <WaveformVisualizer analyserNode={analyserNode} state={lifecycle} />

        <RecordingControls
          state={lifecycle}
          onStart={handleStart}
          onPause={handlePause}
          onResume={handleResume}
          onStop={handleStop}
          onReset={handleReset}
          hasTranscript={Boolean(combinedText || completedSession)}
        />
      </div>

      {/* Live Transcript Feed */}
      <LiveTranscriptFeed
        segments={segments}
        partialText={partialText}
        partialLanguage={partialLanguage}
        state={lifecycle}
        autoScroll={autoScroll}
        onToggleAutoScroll={() => setAutoScroll((v) => !v)}
        onCopyAll={handleCopyAll}
        copied={copied}
      />
    </div>
  );
}
