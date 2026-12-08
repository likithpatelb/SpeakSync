import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  Pencil,
  Pin,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import { LanguageBadge } from "@/components/common/LanguageBadge";
import { CardSkeleton } from "@/components/common/Skeletons";
import { StatusBadge } from "@/components/common/StatusBadge";
import { useToast } from "@/context/ToastContext";
import {
  useDeleteTranscription,
  useRestoreTranscription,
  useTranscription,
  useUpdateTranscription,
} from "@/hooks/useTranscriptions";
import { getExportDownloadUrl } from "@/lib/api";
import {
  formatDateTime,
  formatDuration,
  formatMsTimestamp,
  languageModeLabel,
} from "@/lib/formatters";
import type { ExportFormat } from "@/types/transcription";

const EXPORT_OPTIONS: { format: ExportFormat; label: string }[] = [
  { format: "txt", label: "Plain Text (.txt)" },
  { format: "md", label: "Markdown (.md)" },
  { format: "json", label: "Structured JSON (.json)" },
  { format: "srt", label: "SubRip Subtitles (.srt)" },
];

export function TranscriptionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const { data: item, isLoading, isError, error } = useTranscription(id);
  const updateMutation = useUpdateTranscription();
  const restoreMutation = useRestoreTranscription();
  const deleteMutation = useDeleteTranscription();

  const [viewMode, setViewMode] = useState<"document" | "segments">("document");
  const [copied, setCopied] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <CardSkeleton rows={2} />
        <CardSkeleton rows={6} />
      </div>
    );
  }

  if (isError || !item) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-6 space-y-3">
        <div className="flex items-center gap-2.5 text-red-700 dark:text-red-300 font-semibold">
          <AlertCircle className="h-5 w-5" />
          <span>Unable to load transcription</span>
        </div>
        <p className="text-sm text-red-600 dark:text-red-400">
          {(error as Error)?.message ?? "Record not found."}
        </p>
        <Link
          to="/history"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 dark:text-brand-400 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to History
        </Link>
      </div>
    );
  }

  const handleTogglePin = async () => {
    try {
      await updateMutation.mutateAsync({
        id: item.id,
        payload: { is_pinned: !item.is_pinned },
      });
      showToast(
        item.is_pinned ? "Unpinned transcription" : "Pinned transcription",
        "success"
      );
    } catch (err) {
      showToast("Pin update failed", "error", (err as Error).message);
    }
  };

  const handleRestore = async () => {
    try {
      await restoreMutation.mutateAsync(item.id);
      showToast("Restored original STT output", "success");
    } catch (err) {
      showToast("Restore failed", "error", (err as Error).message);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteMutation.mutateAsync(item.id);
      showToast("Transcription deleted", "success", item.title);
      navigate("/history");
    } catch (err) {
      showToast("Delete failed", "error", (err as Error).message);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(item.full_text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Clipboard copy failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      {/* Breadcrumb & Header */}
      <div>
        <Link
          to="/history"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-3"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to History
        </Link>

        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {item.title}
              </h1>
              <StatusBadge status={item.status} />
              <LanguageBadge language={item.language_mode} size="md" />
              {item.detected_languages
                .filter((l) => l !== item.language_mode)
                .map((lang) => (
                  <LanguageBadge key={lang} language={lang} size="md" />
                ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span>{formatDateTime(item.created_at)}</span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Clock className="h-3.5 w-3.5" />
                {formatDuration(item.duration_seconds)}
              </span>
              <span className="inline-flex items-center gap-1 font-mono">
                <FileText className="h-3.5 w-3.5" />
                {item.word_count} words
              </span>
              <span>Mode: {languageModeLabel(item.language_mode)}</span>
              <span className="font-mono">{item.model_used}</span>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTogglePin}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                item.is_pinned
                  ? "border-brand-300 dark:border-brand-700 bg-brand-50 dark:bg-brand-600/20 text-brand-700 dark:text-brand-300"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
              {item.is_pinned ? "Pinned" : "Pin"}
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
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

            <div className="relative">
              <button
                type="button"
                onClick={() => setExportOpen((o) => !o)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>
              {exportOpen && (
                <div
                  className="absolute right-0 mt-1.5 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 z-20"
                  onMouseLeave={() => setExportOpen(false)}
                >
                  {EXPORT_OPTIONS.map((opt) => (
                    <a
                      key={opt.format}
                      href={getExportDownloadUrl(item.id, opt.format)}
                      download
                      onClick={() => setExportOpen(false)}
                      className="block px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {opt.label}
                    </a>
                  ))}
                </div>
              )}
            </div>

            {item.status === "edited" && (
              <button
                type="button"
                onClick={handleRestore}
                disabled={restoreMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs font-medium text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restore Original
              </button>
            )}

            <Link
              to={`/transcriptions/${item.id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Link>

            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>
      </div>

      {/* View Switcher & Content */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
          <div className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setViewMode("document")}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                viewMode === "document"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Clean Document
            </button>
            <button
              type="button"
              onClick={() => setViewMode("segments")}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                viewMode === "segments"
                  ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Timestamped Segments ({item.segments.length})
            </button>
          </div>
        </div>

        <div className="p-6">
          {viewMode === "document" ? (
            <p className="text-base leading-relaxed whitespace-pre-wrap text-slate-800 dark:text-slate-100">
              {item.full_text}
            </p>
          ) : item.segments.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No granular timestamped segments were recorded for this entry.
            </p>
          ) : (
            <div className="space-y-3">
              {item.segments.map((seg) => (
                <div
                  key={seg.id}
                  className="flex flex-col sm:flex-row sm:items-start gap-2.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3"
                >
                  <div className="flex items-center gap-2 shrink-0 sm:w-40 pt-0.5">
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      {formatMsTimestamp(seg.start_ms)} –{" "}
                      {formatMsTimestamp(seg.end_ms)}
                    </span>
                    {seg.detected_language && (
                      <LanguageBadge language={seg.detected_language} />
                    )}
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100 flex-1">
                    {seg.text}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={confirmDelete}
        title="Delete transcription?"
        description={`"${item.title}" will be permanently removed from PostgreSQL.`}
        confirmLabel="Delete Permanently"
        isLoading={deleteMutation.isPending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
