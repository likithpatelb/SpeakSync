import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, RotateCcw, Save } from "lucide-react";
import { LanguageBadge } from "@/components/common/LanguageBadge";
import { CardSkeleton } from "@/components/common/Skeletons";
import { useToast } from "@/context/ToastContext";
import {
  useRestoreTranscription,
  useTranscription,
  useUpdateTranscription,
} from "@/hooks/useTranscriptions";
import { countWords, formatMsTimestamp } from "@/lib/formatters";

export function EditTranscriptionPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const { data: item, isLoading, isError, error } = useTranscription(id);
  const updateMutation = useUpdateTranscription();
  const restoreMutation = useRestoreTranscription();

  const [title, setTitle] = useState("");
  const [fullText, setFullText] = useState("");
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (item && !initialized) {
      setTitle(item.title);
      setFullText(item.full_text);
      setInitialized(true);
    }
  }, [item, initialized]);

  if (isLoading) {
    return <CardSkeleton rows={6} />;
  }

  if (isError || !item) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-6 space-y-2">
        <div className="flex items-center gap-2 text-red-700 dark:text-red-300 font-semibold">
          <AlertCircle className="h-5 w-5" />
          <span>Unable to load transcription for editing</span>
        </div>
        <p className="text-sm text-red-600 dark:text-red-400">
          {(error as Error)?.message ?? "Not found."}
        </p>
      </div>
    );
  }

  const isDirty = title.trim() !== item.title || fullText.trim() !== item.full_text;
  const wordCount = countWords(fullText);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !fullText.trim()) {
      showToast("Validation error", "error", "Title and text cannot be blank.");
      return;
    }

    try {
      await updateMutation.mutateAsync({
        id: item.id,
        payload: {
          title: title.trim(),
          full_text: fullText.trim(),
        },
      });
      showToast("Changes saved", "success", title.trim());
      navigate(`/transcriptions/${item.id}`);
    } catch (err) {
      showToast("Failed to save changes", "error", (err as Error).message);
    }
  };

  const handleRestore = async () => {
    try {
      const restored = await restoreMutation.mutateAsync(item.id);
      setFullText(restored.full_text);
      showToast("Restored original STT output", "success");
    } catch (err) {
      showToast("Restore failed", "error", (err as Error).message);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to={`/transcriptions/${item.id}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Details
          </Link>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Edit Transcription
            </h1>
            {isDirty && (
              <span className="rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 px-2.5 py-0.5 text-[11px] font-medium">
                Unsaved changes
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRestore}
            disabled={
              restoreMutation.isPending || fullText === item.original_text
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs font-medium text-amber-800 dark:text-amber-300 disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Original STT
          </button>

          <Link
            to={`/transcriptions/${item.id}`}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancel
          </Link>

          <button
            type="submit"
            disabled={updateMutation.isPending || !isDirty}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2 text-xs font-semibold text-white shadow-xs disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {updateMutation.isPending ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div>
            <label
              htmlFor="edit-title"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
            >
              Title
            </label>
            <input
              id="edit-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={255}
              required
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div>
            <label
              htmlFor="edit-body"
              className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5"
            >
              Transcript Text (English / हिन्दी / Hinglish UTF-8)
            </label>
            <textarea
              id="edit-body"
              rows={14}
              value={fullText}
              onChange={(e) => setFullText(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>

          <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400 pt-1">
            <span>{wordCount} words</span>
            <span>{fullText.length} characters</span>
          </div>
        </div>

        {/* Reference Segments Panel */}
        <aside className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-3 h-fit max-h-[540px] overflow-y-auto">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Original Timestamped Reference
          </h2>
          {item.segments.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-pre-wrap">
              {item.original_text}
            </p>
          ) : (
            <div className="space-y-2.5">
              {item.segments.map((seg) => (
                <div
                  key={seg.id}
                  className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-slate-400">
                      {formatMsTimestamp(seg.start_ms)} –{" "}
                      {formatMsTimestamp(seg.end_ms)}
                    </span>
                    {seg.detected_language && (
                      <LanguageBadge language={seg.detected_language} />
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {seg.text}
                  </p>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </form>
  );
}
