import type { LanguageMode } from "@/types/transcription";

interface LanguageModeSelectorProps {
  value: LanguageMode;
  onChange: (mode: LanguageMode) => void;
  disabled?: boolean;
  compact?: boolean;
}

const MODES: { id: LanguageMode; label: string; hint: string }[] = [
  { id: "hinglish", label: "Hinglish", hint: "Hindi + English" },
  { id: "auto", label: "Auto-Detect", hint: "Multilingual" },
  { id: "en", label: "English", hint: "EN" },
  { id: "hi", label: "Hindi", hint: "हिन्दी" },
];

export function LanguageModeSelector({
  value,
  onChange,
  disabled = false,
  compact = false,
}: LanguageModeSelectorProps) {
  return (
    <div
      className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 border border-slate-200 dark:border-slate-700"
      role="group"
      aria-label="Language mode selection"
    >
      {MODES.map((mode) => {
        const active = value === mode.id;
        return (
          <button
            key={mode.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(mode.id)}
            title={mode.hint}
            className={`rounded-lg font-medium transition-all ${
              compact ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-xs sm:text-sm"
            } ${
              active
                ? "bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-400 shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {mode.label}
          </button>
        );
      })}
    </div>
  );
}
