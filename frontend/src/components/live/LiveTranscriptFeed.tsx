import { useEffect, useRef } from "react";
import { Check, Copy, Mic } from "lucide-react";
import { LanguageBadge } from "@/components/common/LanguageBadge";
import { formatMsTimestamp } from "@/lib/formatters";
import type { LiveSegment, RecordingLifecycleState } from "@/types/ws";

interface LiveTranscriptFeedProps {
  segments: LiveSegment[];
  partialText: string;
  partialLanguage: string | null;
  state: RecordingLifecycleState;
  autoScroll: boolean;
  onToggleAutoScroll: () => void;
  onCopyAll: () => void;
  copied: boolean;
}

export function LiveTranscriptFeed({
  segments,
  partialText,
  partialLanguage,
  state,
  autoScroll,
  onToggleAutoScroll,
  onCopyAll,
  copied,
}: LiveTranscriptFeedProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!autoScroll || !scrollContainerRef.current) return;
    scrollContainerRef.current.scrollTop =
      scrollContainerRef.current.scrollHeight;
  }, [segments, partialText, autoScroll]);

  const hasContent = segments.length > 0 || Boolean(partialText.trim());

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex flex-col">
      <div className="flex items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Live Transcript
          </h2>
          {segments.length > 0 && (
            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
              {segments.length} {segments.length === 1 ? "segment" : "segments"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleAutoScroll}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
              autoScroll
                ? "border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-600/20 text-brand-700 dark:text-brand-300"
                : "border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400"
            }`}
          >
            Auto-scroll: {autoScroll ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            disabled={!hasContent}
            onClick={onCopyAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy
              </>
            )}
          </button>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        className="p-5 min-h-[280px] max-h-[460px] overflow-y-auto space-y-3"
      >
        {!hasContent ? (
          <div className="h-56 flex flex-col items-center justify-center text-center text-slate-400 dark:text-slate-500">
            <Mic className="h-8 w-8 mb-2 opacity-60" />
            <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
              {state === "recording"
                ? "Listening... start speaking in Hindi, English, or Hinglish."
                : state === "paused"
                ? "Recording paused. Click Resume to continue speaking."
                : "Press Start Recording to begin real-time speech transcription."}
            </p>
          </div>
        ) : (
          <>
            {segments.map((seg) => (
              <div
                key={seg.segment_id}
                className="flex items-start gap-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2 shrink-0 pt-0.5">
                  <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                    {formatMsTimestamp(seg.start_ms)}
                  </span>
                  {seg.detected_language && (
                    <LanguageBadge language={seg.detected_language} />
                  )}
                </div>
                <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                  {seg.text}
                </p>
              </div>
            ))}

            {partialText.trim() && (
              <div className="flex items-start gap-3 rounded-xl border border-dashed border-brand-300 dark:border-brand-700/70 bg-brand-50/40 dark:bg-brand-600/10 px-3.5 py-2.5">
                <div className="flex items-center gap-2 shrink-0 pt-0.5">
                  <span className="font-mono text-[11px] text-brand-500">
                    LIVE
                  </span>
                  {partialLanguage && (
                    <LanguageBadge language={partialLanguage} />
                  )}
                </div>
                <p className="text-sm leading-relaxed italic text-slate-600 dark:text-slate-300">
                  {partialText}
                  <span className="inline-block w-1.5 h-4 ml-1 align-middle bg-brand-500 animate-pulse rounded-xs" />
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
