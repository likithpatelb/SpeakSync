import { Link } from "react-router-dom";
import { Clock, FileText, Pencil, Pin, RotateCcw, Trash2 } from "lucide-react";
import { LanguageBadge } from "@/components/common/LanguageBadge";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatDuration, formatRelativeTime } from "@/lib/formatters";
import type { TranscriptionSummary } from "@/types/transcription";

interface TranscriptionCardProps {
  item: TranscriptionSummary;
  onTogglePin: (item: TranscriptionSummary) => void;
  onRestore: (item: TranscriptionSummary) => void;
  onDelete: (item: TranscriptionSummary) => void;
}

export function TranscriptionCard({
  item,
  onTogglePin,
  onRestore,
  onDelete,
}: TranscriptionCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link
            to={`/transcriptions/${item.id}`}
            className="font-semibold text-slate-900 dark:text-slate-100 hover:text-brand-600 dark:hover:text-brand-400 line-clamp-1"
          >
            {item.title}
          </Link>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {formatRelativeTime(item.created_at)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onTogglePin(item)}
          className={`rounded-lg p-1.5 shrink-0 ${
            item.is_pinned
              ? "text-brand-600 bg-brand-50 dark:bg-brand-600/20 dark:text-brand-400"
              : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
          aria-label={item.is_pinned ? "Unpin" : "Pin"}
        >
          <Pin className="h-4 w-4" />
        </button>
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2">
        {item.full_text}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <LanguageBadge language={item.language_mode} />
          <StatusBadge status={item.status} />
          <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-500 dark:text-slate-400 ml-1">
            <Clock className="h-3 w-3" />
            {formatDuration(item.duration_seconds)}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-500 dark:text-slate-400">
            <FileText className="h-3 w-3" />
            {item.word_count}w
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Link
            to={`/transcriptions/${item.id}/edit`}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Edit"
          >
            <Pencil className="h-4 w-4" />
          </Link>
          {item.status === "edited" && (
            <button
              type="button"
              onClick={() => onRestore(item)}
              className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
              aria-label="Restore original"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(item)}
            className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
            aria-label="Delete"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
