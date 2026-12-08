import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronLeft, ChevronRight, History, Mic } from "lucide-react";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import { EmptyState } from "@/components/common/EmptyState";
import { CardSkeleton } from "@/components/common/Skeletons";
import { SearchFilterBar } from "@/components/history/SearchFilterBar";
import { TranscriptionCard } from "@/components/history/TranscriptionCard";
import { TranscriptionTable } from "@/components/history/TranscriptionTable";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/context/ToastContext";
import {
  useDeleteTranscription,
  useRestoreTranscription,
  useTranscriptions,
  useUpdateTranscription,
} from "@/hooks/useTranscriptions";
import type {
  LanguageMode,
  SortOption,
  TranscriptionStatus,
  TranscriptionSummary,
} from "@/types/transcription";

export function HistoryPage() {
  const { showToast } = useToast();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [language, setLanguage] = useState<LanguageMode | "">("");
  const [status, setStatus] = useState<TranscriptionStatus | "">("");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [sort, setSort] = useState<SortOption>("newest");
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<TranscriptionSummary | null>(
    null
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { data, isLoading, isError, error } = useTranscriptions({
    q: debouncedQuery,
    language,
    status,
    pinned_only: pinnedOnly,
    sort,
    page,
    limit: 10,
  });

  const updateMutation = useUpdateTranscription();
  const restoreMutation = useRestoreTranscription();
  const deleteMutation = useDeleteTranscription();

  const handleTogglePin = async (item: TranscriptionSummary) => {
    try {
      await updateMutation.mutateAsync({
        id: item.id,
        payload: { is_pinned: !item.is_pinned },
      });
      showToast(
        item.is_pinned ? "Unpinned transcription" : "Pinned transcription",
        "success",
        item.title
      );
    } catch (err) {
      showToast("Could not update pin state", "error", (err as Error).message);
    }
  };

  const handleRestore = async (item: TranscriptionSummary) => {
    try {
      await restoreMutation.mutateAsync(item.id);
      showToast(
        "Restored original STT text",
        "success",
        `${item.title} reverted to original capture.`
      );
    } catch (err) {
      showToast("Restore failed", "error", (err as Error).message);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      showToast("Transcription deleted", "success", deleteTarget.title);
      setDeleteTarget(null);
    } catch (err) {
      showToast("Delete failed", "error", (err as Error).message);
    }
  };

  const hasFilters = Boolean(debouncedQuery || language || status || pinnedOnly);

  return (
    <div>
      <PageHeader
        title="Transcription History"
        description="Search, filter, pin, edit, restore, and export your saved multilingual sessions."
        actions={
          <Link
            to="/live"
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors"
          >
            <Mic className="h-4 w-4" />
            New Recording
          </Link>
        }
      />

      <div className="space-y-4">
        <SearchFilterBar
          search={searchInput}
          onSearchChange={setSearchInput}
          language={language}
          onLanguageChange={(val) => {
            setLanguage(val);
            setPage(1);
          }}
          status={status}
          onStatusChange={(val) => {
            setStatus(val);
            setPage(1);
          }}
          pinnedOnly={pinnedOnly}
          onPinnedOnlyChange={(val) => {
            setPinnedOnly(val);
            setPage(1);
          }}
          sort={sort}
          onSortChange={(val) => {
            setSort(val);
            setPage(1);
          }}
        />

        {isError && (
          <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 flex items-center gap-3 text-sm text-red-700 dark:text-red-300">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <span>Error loading transcriptions: {(error as Error).message}</span>
          </div>
        )}

        {isLoading ? (
          <CardSkeleton rows={5} />
        ) : !data || data.items.length === 0 ? (
          <EmptyState
            icon={<History className="h-6 w-6" />}
            title={
              hasFilters
                ? "No matching transcriptions found"
                : "Your transcription archive is empty"
            }
            description={
              hasFilters
                ? "Try clearing one or more search or language filters."
                : "Record your first English, Hindi, or Hinglish session in Live Studio."
            }
            action={
              hasFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setDebouncedQuery("");
                    setLanguage("");
                    setStatus("");
                    setPinnedOnly(false);
                    setPage(1);
                  }}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Clear All Filters
                </button>
              ) : (
                <Link
                  to="/live"
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2 text-sm font-semibold text-white"
                >
                  <Mic className="h-4 w-4" />
                  Start Live Session
                </Link>
              )
            }
          />
        ) : (
          <>
            <div className="hidden md:block">
              <TranscriptionTable
                items={data.items}
                onTogglePin={handleTogglePin}
                onRestore={handleRestore}
                onDelete={setDeleteTarget}
              />
            </div>

            <div className="md:hidden space-y-3">
              {data.items.map((item) => (
                <TranscriptionCard
                  key={item.id}
                  item={item}
                  onTogglePin={handleTogglePin}
                  onRestore={handleRestore}
                  onDelete={setDeleteTarget}
                />
              ))}
            </div>

            {/* Pagination */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 text-sm text-slate-600 dark:text-slate-400">
              <p className="text-xs">
                Showing page <span className="font-semibold">{data.page}</span> of{" "}
                <span className="font-semibold">{data.total_pages}</span> ({data.total}{" "}
                total records)
              </p>

              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= data.total_pages}
                  onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete transcription?"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title ?? ""}"?`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
