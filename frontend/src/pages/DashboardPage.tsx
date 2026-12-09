import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Clock,
  FileAudio,
  FileText,
  Globe2,
  Mic,
} from "lucide-react";
import { ConfirmModal } from "@/components/common/ConfirmModal";
import { EmptyState } from "@/components/common/EmptyState";
import { CardSkeleton, StatsGridSkeleton } from "@/components/common/Skeletons";
import { PageHeader } from "@/components/layout/PageHeader";
import { useToast } from "@/context/ToastContext";
import {
  useDashboardStats,
  useDeleteTranscription,
  useHealth,
} from "@/hooks/useTranscriptions";
import {
  formatDuration,
  formatRelativeTime,
  languageModeLabel,
} from "@/lib/formatters";
import type { LanguageMode, TranscriptionSummary } from "@/types/transcription";

const HERO_MODES: { id: LanguageMode; label: string }[] = [
  { id: "hinglish", label: "Hinglish" },
  { id: "auto", label: "Auto-Detect" },
  { id: "en", label: "English" },
  { id: "hi", label: "Hindi" },
];

const FEATURED_PILLS: { id: LanguageMode; label: string; dotClass: string }[] = [
  { id: "en", label: "English", dotClass: "bg-cyan-400" },
  { id: "hi", label: "Hindi", dotClass: "bg-amber-400" },
  { id: "hinglish", label: "Hinglish", dotClass: "bg-violet-400" },
];

function useCountUp(target: number, durationMs = 400): number {
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    if (typeof window === "undefined") {
      setDisplay(target);
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || target <= 0) {
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(target * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

function languagePillClasses(mode: string): string {
  switch (mode.toLowerCase()) {
    case "en":
      return "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/25";
    case "hi":
      return "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25";
    case "hinglish":
      return "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30";
    default:
      return "bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25";
  }
}

function languageBarGradient(mode: string): string {
  switch (mode.toLowerCase()) {
    case "en":
      return "from-cyan-400 to-sky-500 shadow-[0_0_10px_rgba(34,211,238,0.45)]";
    case "hi":
      return "from-amber-400 to-orange-500 shadow-[0_0_10px_rgba(245,158,11,0.45)]";
    case "hinglish":
      return "from-indigo-500 to-violet-500 shadow-[0_0_10px_rgba(99,102,241,0.5)]";
    default:
      return "from-emerald-400 to-teal-500 shadow-[0_0_10px_rgba(52,211,153,0.45)]";
  }
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [quickLang, setQuickLang] = useState<LanguageMode>("hinglish");
  const [deleteTarget, setDeleteTarget] = useState<TranscriptionSummary | null>(
    null
  );
  const [barsMounted, setBarsMounted] = useState(false);

  const { data: stats, isLoading, isError, error } = useDashboardStats();
  const { data: health } = useHealth();
  const deleteMutation = useDeleteTranscription();

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setBarsMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const topLanguage = stats?.language_breakdown[0];
  const animatedTranscriptions = useCountUp(stats?.total_transcriptions ?? 0);
  const animatedDuration = useCountUp(
    Math.round(stats?.total_duration_seconds ?? 0)
  );
  const animatedWords = useCountUp(stats?.total_words ?? 0);

  const activeModeIndex = Math.max(
    0,
    HERO_MODES.findIndex((m) => m.id === quickLang)
  );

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

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Real-time multilingual speech transcription powered by Gemini Live."
        actions={
          <Link
            to={`/live?mode=${quickLang}`}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-indigo-500/25 transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Mic className="h-4 w-4" />
            New Live Session
          </Link>
        }
      />

      {/* Hero Quick-Launch Banner */}
      <div className="mb-6 rounded-2xl p-[1px] bg-gradient-to-br from-indigo-500/45 via-violet-500/25 to-cyan-400/40 shadow-lg shadow-indigo-950/10 dark:shadow-indigo-950/40">
        <section className="relative overflow-hidden rounded-[15px] bg-white/90 dark:bg-[#0F1526]/90 backdrop-blur-xl p-6 sm:p-7">
          {/* Soft animated gradient mesh */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl animate-aurora-drift"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-cyan-400/15 blur-3xl animate-aurora-drift"
          />

          <div className="relative flex flex-col xl:flex-row xl:items-center xl:justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <span className="relative flex h-2 w-2">
                    {health?.stt_ready && (
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    )}
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]" />
                  </span>
                  {health?.stt_provider === "gemini_live"
                    ? "Gemini Live"
                    : "Speech Engine"}
                  {health?.stt_ready ? " • Ready" : " • Checking"}
                </div>

                {/* Featured language chips */}
                <div className="inline-flex items-center gap-1.5">
                  {FEATURED_PILLS.map((pill) => (
                    <span
                      key={pill.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${pill.dotClass}`} />
                      {pill.label}
                    </span>
                  ))}
                </div>
              </div>

              <h2 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-[#F1F5F9]">
                Your voice. Every language. One platform.
              </h2>
              <p className="text-sm text-slate-600 dark:text-[#94A3B8]">
                Real-time multilingual speech transcription powered by Gemini Live.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 shrink-0">
              {/* Pill-style segmented control with sliding active indicator */}
              <div
                role="group"
                aria-label="Language mode selection"
                className="relative grid grid-cols-4 rounded-full bg-slate-100 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/[0.08] p-1"
              >
                <span
                  aria-hidden="true"
                  className="absolute top-1 bottom-1 left-1 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 shadow-sm shadow-indigo-500/30 transition-transform duration-200 ease-out"
                  style={{
                    width: "calc((100% - 0.5rem) / 4)",
                    transform: `translateX(${activeModeIndex * 100}%)`,
                  }}
                />
                {HERO_MODES.map((mode) => {
                  const active = quickLang === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setQuickLang(mode.id)}
                      className={`relative z-10 rounded-full px-3 py-1.5 text-xs font-medium text-center transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                        active
                          ? "text-white"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => navigate(`/live?mode=${quickLang}`)}
                className="group inline-flex items-center justify-center gap-2.5 rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 hover:shadow-indigo-500/45 transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <span className="relative flex h-5 w-5 items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full bg-white/30 animate-ping opacity-40"
                  />
                  <Mic className="relative h-4 w-4 text-white" />
                </span>
                Start Recording
                <ArrowRight className="h-4 w-4 transition-transform duration-200 ease-out group-hover:translate-x-1" />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Error State */}
      {isError && (
        <div className="mb-6 rounded-2xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 backdrop-blur-xl p-4 flex items-center gap-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>Failed to load dashboard metrics: {(error as Error).message}</span>
        </div>
      )}

      {/* KPI Cards */}
      {isLoading ? (
        <StatsGridSkeleton />
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
          {/* Card 1: Total Transcriptions */}
          <div className="group aurora-glass rounded-2xl p-5 transition-all duration-200 ease-out hover:-translate-y-1 hover:border-indigo-400/40 hover:shadow-lg hover:shadow-indigo-500/15">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
              <span>Total Transcriptions</span>
              <span className="h-8 w-8 rounded-xl bg-indigo-500/15 border border-indigo-500/25 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                <FileAudio className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-2xl font-bold font-mono text-slate-900 dark:text-[#F1F5F9] tabular-nums">
              {animatedTranscriptions}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#64748B]">
              Persisted in PostgreSQL
            </p>
            <svg
              aria-hidden="true"
              viewBox="0 0 120 18"
              className="mt-3 w-full h-4 text-indigo-500/60"
              fill="none"
            >
              <path
                d="M2 14 L22 10 L42 12 L62 6 L82 9 L102 3 L118 5"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Card 2: Total Spoken Duration */}
          <div className="group aurora-glass rounded-2xl p-5 transition-all duration-200 ease-out hover:-translate-y-1 hover:border-cyan-400/40 hover:shadow-lg hover:shadow-cyan-500/15">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
              <span>Total Spoken Duration</span>
              <span className="h-8 w-8 rounded-xl bg-cyan-500/15 border border-cyan-500/25 text-cyan-600 dark:text-cyan-400 flex items-center justify-center">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-2xl font-bold font-mono text-slate-900 dark:text-[#F1F5F9] tabular-nums">
              {formatDuration(animatedDuration)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#64748B]">
              Cumulative audio captured
            </p>
            <div className="mt-3.5 h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-white/[0.06] overflow-hidden">
              <div className="h-full w-3/4 rounded-full bg-gradient-to-r from-cyan-400 to-indigo-500" />
            </div>
          </div>

          {/* Card 3: Words Transcribed */}
          <div className="group aurora-glass rounded-2xl p-5 transition-all duration-200 ease-out hover:-translate-y-1 hover:border-violet-400/40 hover:shadow-lg hover:shadow-violet-500/15">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
              <span>Words Transcribed</span>
              <span className="h-8 w-8 rounded-xl bg-violet-500/15 border border-violet-500/25 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                <FileText className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-2xl font-bold font-mono text-slate-900 dark:text-[#F1F5F9] tabular-nums">
              {animatedWords.toLocaleString()}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#64748B]">
              Across Hindi & English scripts
            </p>
            <svg
              aria-hidden="true"
              viewBox="0 0 120 18"
              className="mt-3 w-full h-4 text-violet-400/70"
              fill="none"
            >
              <path
                d="M2 15 L20 13 L38 8 L58 10 L78 4 L98 6 L118 2"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Card 4: Primary Mode */}
          <div className="group aurora-glass rounded-2xl p-5 transition-all duration-200 ease-out hover:-translate-y-1 hover:border-emerald-400/40 hover:shadow-lg hover:shadow-emerald-500/15">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-[#94A3B8]">
              <span>Primary Mode</span>
              <span className="h-8 w-8 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <Globe2 className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2.5 text-xl font-bold text-slate-900 dark:text-[#F1F5F9] truncate">
              {topLanguage
                ? languageModeLabel(topLanguage.language_mode)
                : "No sessions yet"}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-[#64748B]">
              {topLanguage
                ? `${topLanguage.percentage}% of recordings`
                : "Start your first session"}
            </p>
            <div className="mt-3.5 h-1.5 w-full rounded-full bg-slate-200/70 dark:bg-white/[0.06] overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 transition-all duration-500 ease-out"
                style={{
                  width: `${Math.min(100, topLanguage?.percentage ?? 15)}%`,
                }}
              />
            </div>
          </div>
        </section>
      )}

      {/* Lower Grid: Recent Recordings + Language Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
              Recent Activity
            </h2>
            <Link
              to="/history"
              className="group text-xs font-semibold text-indigo-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              View all history
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </div>

          {isLoading ? (
            <CardSkeleton rows={4} />
          ) : !stats || stats.recent_transcriptions.length === 0 ? (
            <EmptyState
              icon={<Mic className="h-6 w-6" />}
              title="No transcriptions yet"
              description="Open Live Studio to record in English, Hindi, or mixed Hinglish and save your first transcript."
              action={
                <Link
                  to="/live"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-400 hover:to-violet-400 px-4 py-2 text-sm font-semibold text-white"
                >
                  <Mic className="h-4 w-4" />
                  Launch Live Studio
                </Link>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {stats.recent_transcriptions.map((item, idx) => (
                <div
                  key={item.id}
                  style={{ animationDelay: `${idx * 60}ms` }}
                  className="group relative overflow-hidden aurora-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all duration-200 ease-out hover:border-indigo-400/35 hover:bg-white dark:hover:bg-white/[0.07] animate-fade-slide-in"
                >
                  {/* Left hover accent bar */}
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-3 bottom-3 w-1 rounded-r-full bg-gradient-to-b from-indigo-500 to-cyan-400 opacity-30 group-hover:opacity-100 transition-opacity duration-200"
                  />

                  <div className="min-w-0 space-y-1 pl-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/transcriptions/${item.id}`}
                        className="font-semibold text-sm text-slate-900 dark:text-[#F1F5F9] hover:text-indigo-600 dark:hover:text-cyan-400 truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
                      >
                        {item.title}
                      </Link>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${languagePillClasses(
                          item.language_mode
                        )}`}
                      >
                        {item.language_mode === "hinglish"
                          ? "Hinglish"
                          : item.language_mode === "hi"
                          ? "Hindi"
                          : item.language_mode === "en"
                          ? "English"
                          : "Auto"}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${
                          item.status === "completed"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#94A3B8] line-clamp-1">
                      {item.full_text}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0 text-xs text-slate-500 dark:text-[#94A3B8] pl-2 sm:pl-0">
                    <span className="font-mono">
                      {formatDuration(item.duration_seconds)}
                    </span>
                    <span aria-hidden="true">•</span>
                    <span>{formatRelativeTime(item.created_at)}</span>
                    <Link
                      to={`/transcriptions/${item.id}`}
                      className="rounded-lg border border-indigo-200 dark:border-indigo-400/20 bg-indigo-50/70 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 hover:border-indigo-300 dark:hover:border-indigo-400/40 hover:shadow-sm px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0F1526] active:scale-95"
                    >
                      Open
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="rounded-lg border border-rose-500/30 bg-transparent px-2.5 py-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500 hover:text-white hover:border-rose-500 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Language Distribution */}
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-[#F1F5F9]">
            Language Distribution
          </h2>
          <div className="aurora-glass rounded-2xl p-5 space-y-4">
            {isLoading ? (
              <div className="animate-pulse space-y-3">
                <div className="h-4 bg-slate-200 dark:bg-white/10 rounded w-3/4" />
                <div className="h-4 bg-slate-200 dark:bg-white/10 rounded w-1/2" />
              </div>
            ) : !stats || stats.language_breakdown.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-[#94A3B8]">
                Language breakdown will appear once you complete your first recording.
              </p>
            ) : (
              stats.language_breakdown.map((entry) => (
                <div key={entry.language_mode} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-700 dark:text-slate-200">
                      {languageModeLabel(entry.language_mode)}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-[#94A3B8]">
                      {entry.count} ({entry.percentage}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200/80 dark:bg-white/[0.06] overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r transition-all duration-700 ease-out ${languageBarGradient(
                        entry.language_mode
                      )}`}
                      style={{
                        width: barsMounted
                          ? `${Math.min(100, entry.percentage)}%`
                          : "0%",
                      }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete transcription?"
        description={`"${deleteTarget?.title ?? ""}" and all of its timestamped segments will be permanently removed.`}
        confirmLabel="Delete"
        isLoading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
