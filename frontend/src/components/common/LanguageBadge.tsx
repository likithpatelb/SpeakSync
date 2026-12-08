interface LanguageBadgeProps {
  language: string;
  size?: "sm" | "md";
}

const BADGE_STYLES: Record<string, { label: string; classes: string }> = {
  hinglish: {
    label: "Hinglish",
    classes:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/70",
  },
  hi: {
    label: "Hindi",
    classes:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/70",
  },
  en: {
    label: "English",
    classes:
      "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70",
  },
  auto: {
    label: "Auto",
    classes:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
};

export function LanguageBadge({ language, size = "sm" }: LanguageBadgeProps) {
  const normalized = language.toLowerCase();
  const cfg = BADGE_STYLES[normalized] ?? {
    label: language.toUpperCase(),
    classes:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border font-medium ${
        size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"
      } ${cfg.classes}`}
    >
      {cfg.label}
    </span>
  );
}
