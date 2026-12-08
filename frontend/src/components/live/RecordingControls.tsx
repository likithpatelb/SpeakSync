import { Loader2, Mic, Pause, Play, RotateCcw, Square } from "lucide-react";
import type { RecordingLifecycleState } from "@/types/ws";

interface RecordingControlsProps {
  state: RecordingLifecycleState;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onReset: () => void;
  hasTranscript: boolean;
}

export function RecordingControls({
  state,
  onStart,
  onPause,
  onResume,
  onStop,
  onReset,
  hasTranscript,
}: RecordingControlsProps) {
  const isConnecting = state === "connecting";
  const isStopping = state === "stopping";
  const isRecording = state === "recording";
  const isPaused = state === "paused";
  const isActive = isRecording || isPaused;

  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      {!isActive && (
        <button
          type="button"
          onClick={onStart}
          disabled={isConnecting || isStopping}
          className="inline-flex items-center gap-2.5 rounded-2xl bg-brand-600 hover:bg-brand-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all disabled:opacity-60"
        >
          {isConnecting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Connecting...
            </>
          ) : isStopping ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Finalizing...
            </>
          ) : (
            <>
              <Mic className="h-4 w-4" />
              Start Recording
            </>
          )}
        </button>
      )}

      {isRecording && (
        <button
          type="button"
          onClick={onPause}
          className="inline-flex items-center gap-2 rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 px-5 py-3 text-sm font-semibold text-amber-800 dark:text-amber-300 transition-colors"
        >
          <Pause className="h-4 w-4" />
          Pause
        </button>
      )}

      {isPaused && (
        <button
          type="button"
          onClick={onResume}
          className="inline-flex items-center gap-2 rounded-2xl bg-brand-600 hover:bg-brand-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors"
        >
          <Play className="h-4 w-4" />
          Resume
        </button>
      )}

      {isActive && (
        <button
          type="button"
          onClick={onStop}
          className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 dark:bg-emerald-600 hover:bg-slate-800 dark:hover:bg-emerald-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors"
        >
          <Square className="h-3.5 w-3.5 fill-current" />
          Stop & Finish
        </button>
      )}

      {!isActive && !isConnecting && !isStopping && hasTranscript && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors"
        >
          <RotateCcw className="h-4 w-4" />
          Clear
        </button>
      )}
    </div>
  );
}
