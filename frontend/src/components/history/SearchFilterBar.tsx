import { Pin, Search, X } from "lucide-react";
import type {
  LanguageMode,
  SortOption,
  TranscriptionStatus,
} from "@/types/transcription";

interface SearchFilterBarProps {
  search: string;
  onSearchChange: (val: string) => void;
  language: LanguageMode | "";
  onLanguageChange: (val: LanguageMode | "") => void;
  status: TranscriptionStatus | "";
  onStatusChange: (val: TranscriptionStatus | "") => void;
  pinnedOnly: boolean;
  onPinnedOnlyChange: (val: boolean) => void;
  sort: SortOption;
  onSortChange: (val: SortOption) => void;
}

export function SearchFilterBar({
  search,
  onSearchChange,
  language,
  onLanguageChange,
  status,
  onStatusChange,
  pinnedOnly,
  onPinnedOnlyChange,
  sort,
  onSortChange,
}: SearchFilterBarProps) {
  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xs space-y-3">
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search transcripts in English, Hindi (हिन्दी), or Hinglish..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 pl-10 pr-9 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={language}
            onChange={(e) => onLanguageChange(e.target.value as LanguageMode | "")}
            aria-label="Filter by language"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">All Languages</option>
            <option value="hinglish">Hinglish</option>
            <option value="en">English</option>
            <option value="hi">Hindi</option>
            <option value="auto">Auto-Detect</option>
          </select>

          <select
            value={status}
            onChange={(e) =>
              onStatusChange(e.target.value as TranscriptionStatus | "")
            }
            aria-label="Filter by status"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="">All Statuses</option>
            <option value="completed">Completed</option>
            <option value="edited">Edited</option>
          </select>

          <select
            value={sort}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            aria-label="Sort transcriptions"
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="longest">Longest Duration</option>
          </select>

          <button
            type="button"
            onClick={() => onPinnedOnlyChange(!pinnedOnly)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${
              pinnedOnly
                ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-600/20 dark:text-brand-300"
                : "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <Pin className="h-3.5 w-3.5" />
            Pinned
          </button>
        </div>
      </div>
    </div>
  );
}
