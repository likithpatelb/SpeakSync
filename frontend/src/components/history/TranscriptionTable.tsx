import { Link } from "react-router-dom";
import {
  Eye,
  Pencil,
  Pin,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { LanguageBadge } from "@/components/common/LanguageBadge";
import { StatusBadge } from "@/components/common/StatusBadge";
import { formatDuration, formatRelativeTime } from "@/lib/formatters";
import type { TranscriptionSummary } from "@/types/transcription";

interface TranscriptionTableProps {
  items: TranscriptionSummary[];
  onTogglePin: (item: TranscriptionSummary) => void;
  onRestore: (item: TranscriptionSummary) => void;
  onDelete: (item: TranscriptionSummary) => void;
}

export function TranscriptionTable({
  items,
  onTogglePin,
  onRestore,
  onDelete,
}: TranscriptionTableProps) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-800/40">
            <th className="py-3.5 pl-5 pr-3">Transcript</th>
            <th className="py-3.5 px-3">Language</th>
            <th className="py-3.5 px-3">Duration</th>
            <th className="py-3.5 px-3">Words</th>
            <th className="py-3.5 px-3">Status</th>
            <th className="py-3.5 px-3">Created</th>
            <th className="py-3.5 pl-3 pr-5 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
          {items.map((item) => (
            <tr
              key={item.id}
              className="group hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
            >
              <td className="py-3.5 pl-5 pr-3 max-w-md">
                <Link
                  to={`/transcriptions/${item.id}`}
                  className="font-semibold text-slate-900 dark:text-slate-100 hover:text-brand-600 dark:hover:text-brand-400 line-clamp-1"
                >
                  {item.title}
                </Link>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                  {item.full_text}
                </p>
              </td>
              <td className="py-3.5 px-3 whitespace-nowrap">
                <div className="flex items-center gap-1">
                  <LanguageBadge language={item.language_mode} />
                  {item.detected_languages
                    .filter((l) => l !== item.language_mode)
                    .slice(0, 2)
                    .map((lang) => (
                      <LanguageBadge key={lang} language={lang} />
                    ))}
                </div>
              </td>
              <td className="py-3.5 px-3 whitespace-nowrap font-mono text-xs text-slate-600 dark:text-slate-300">
                {formatDuration(item.duration_seconds)}
              </td>
              <td className="py-3.5 px-3 whitespace-nowrap font-mono text-xs text-slate-600 dark:text-slate-300">
                {item.word_count}
              </td>
              <td className="py-3.5 px-3 whitespace-nowrap">
                <StatusBadge status={item.status} />
              </td>
              <td className="py-3.5 px-3 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                {formatRelativeTime(item.created_at)}
              </td>
              <td className="py-3.5 pl-3 pr-5 whitespace-nowrap text-right">
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onTogglePin(item)}
                    title={item.is_pinned ? "Unpin" : "Pin"}
                    className={`rounded-lg p-1.5 transition-colors ${
                      item.is_pinned
                        ? "text-brand-600 bg-brand-50 dark:bg-brand-600/20 dark:text-brand-400"
                        : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                  <Link
                    to={`/transcriptions/${item.id}`}
                    title="View details"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Eye className="h-4 w-4" />
                  </Link>
                  <Link
                    to={`/transcriptions/${item.id}/edit`}
                    title="Edit transcript"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>
                  {item.status === "edited" && (
                    <button
                      type="button"
                      onClick={() => onRestore(item)}
                      title="Restore original STT text"
                      className="rounded-lg p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDelete(item)}
                    title="Delete transcript"
                    className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
