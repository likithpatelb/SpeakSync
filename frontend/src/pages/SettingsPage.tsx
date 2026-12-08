import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Moon, Save, Sun } from "lucide-react";
import { CardSkeleton } from "@/components/common/Skeletons";
import { PageHeader } from "@/components/layout/PageHeader";
import { useTheme } from "@/context/ThemeContext";
import { useToast } from "@/context/ToastContext";
import { useSettings, useUpdateSettings } from "@/hooks/useSettings";
import { useHealth } from "@/hooks/useTranscriptions";
import type {
  ModelSize,
  ScriptPreference,
  VadSensitivity,
} from "@/types/settings";
import type { LanguageMode } from "@/types/transcription";

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const { data: settings, isLoading, isError, error } = useSettings();
  const { data: health } = useHealth();
  const updateMutation = useUpdateSettings();

  const [defaultLanguageMode, setDefaultLanguageMode] =
    useState<LanguageMode>("hinglish");
  const [preferredModel, setPreferredModel] = useState<ModelSize>("small");
  const [scriptPreference, setScriptPreference] =
    useState<ScriptPreference>("mixed");
  const [autoSaveOnStop, setAutoSaveOnStop] = useState(true);
  const [vadSensitivity, setVadSensitivity] = useState<VadSensitivity>("medium");

  useEffect(() => {
    if (!settings) return;
    setDefaultLanguageMode(settings.default_language_mode);
    setPreferredModel(settings.preferred_model);
    setScriptPreference(settings.hinglish_script_preference);
    setAutoSaveOnStop(settings.auto_save_on_stop);
    setVadSensitivity(settings.vad_sensitivity);
  }, [settings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await updateMutation.mutateAsync({
        default_language_mode: defaultLanguageMode,
        preferred_model: preferredModel,
        hinglish_script_preference: scriptPreference,
        auto_save_on_stop: autoSaveOnStop,
        vad_sensitivity: vadSensitivity,
      });
      showToast("Settings saved", "success", "Workspace preferences updated.");
    } catch (err) {
      showToast("Could not save settings", "error", (err as Error).message);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Settings & Language Preferences"
        description="Configure default multilingual recognition behavior, Hinglish script output, and appearance."
      />

      {isError && (
        <div className="mb-6 rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 flex items-center gap-3 text-sm text-red-700 dark:text-red-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>Failed to load settings: {(error as Error).message}</span>
        </div>
      )}

      {isLoading ? (
        <CardSkeleton rows={6} />
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* Engine Status Readout */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Active Speech Backend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Primary:{" "}
                <span className="font-mono font-medium">
                  {health?.stt_provider === "gemini_live"
                    ? `Gemini Live (${health.gemini_model ?? "gemini-3.8-live"})`
                    : `faster-whisper (${health?.whisper_model ?? "small"})`}
                </span>
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {health?.stt_ready ? "Configured & Ready" : "Checking"}
            </span>
          </div>

          {/* Language & Script Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs space-y-5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Language & Transcription Preferences
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="default-lang"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Default Language Mode
                </label>
                <select
                  id="default-lang"
                  value={defaultLanguageMode}
                  onChange={(e) =>
                    setDefaultLanguageMode(e.target.value as LanguageMode)
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="hinglish">Hinglish (Mixed Hindi + English)</option>
                  <option value="auto">Auto-Detect Multilingual</option>
                  <option value="en">English Only</option>
                  <option value="hi">Hindi Only (हिन्दी)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="hinglish-script"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Hinglish Script Preference
                </label>
                <select
                  id="hinglish-script"
                  value={scriptPreference}
                  onChange={(e) =>
                    setScriptPreference(e.target.value as ScriptPreference)
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="mixed">
                    Natural Mixed Script (Devanagari + Latin)
                  </option>
                  <option value="devanagari">Devanagari Priority</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="preferred-model"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Fallback Local Model Size
                </label>
                <select
                  id="preferred-model"
                  value={preferredModel}
                  onChange={(e) =>
                    setPreferredModel(e.target.value as ModelSize)
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="base">Base (Fastest)</option>
                  <option value="small">Small (Balanced Default)</option>
                  <option value="medium">Medium (Highest Local Accuracy)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="vad-sensitivity"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  VAD Silence Sensitivity
                </label>
                <select
                  id="vad-sensitivity"
                  value={vadSensitivity}
                  onChange={(e) =>
                    setVadSensitivity(e.target.value as VadSensitivity)
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value="low">Low (Longer pauses allowed)</option>
                  <option value="medium">Medium (Recommended)</option>
                  <option value="high">High (Commit phrases quickly)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 cursor-pointer">
              <div>
                <span className="block text-sm font-medium text-slate-900 dark:text-white">
                  Auto-save on Stop
                </span>
                <span className="block text-xs text-slate-500 dark:text-slate-400">
                  Automatically persist completed live transcriptions to PostgreSQL when stopping.
                </span>
              </div>
              <input
                type="checkbox"
                checked={autoSaveOnStop}
                onChange={(e) => setAutoSaveOnStop(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
            </label>
          </div>

          {/* Theme Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xs flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Interface Theme
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Switch between light and dark SaaS studio appearance.
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  theme === "light"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                Light
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  theme === "dark"
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                Dark
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {updateMutation.isPending ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
