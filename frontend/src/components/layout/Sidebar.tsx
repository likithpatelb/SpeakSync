import { NavLink } from "react-router-dom";
import {
  AudioWaveform,
  History,
  LayoutDashboard,
  Mic,
  Moon,
  Settings,
  Sun,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { useHealth } from "@/hooks/useTranscriptions";

interface SidebarProps {
  onNavigate?: () => void;
}

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/live", label: "Live Studio", icon: Mic, end: false },
  { to: "/history", label: "History", icon: History, end: false },
  { to: "/settings", label: "Settings", icon: Settings, end: false },
];

export function Sidebar({ onNavigate }: SidebarProps) {
  const { theme, toggleTheme } = useTheme();
  const { data: health, isError } = useHealth();

  const sttLabel =
    health?.stt_provider === "gemini_live"
      ? health.gemini_model ?? "gemini-3.8-live"
      : `whisper-${health?.whisper_model ?? "small"}`;

  const engineOnline = Boolean(health && health.status === "ok" && health.stt_ready);

  return (
    <div className="flex h-full flex-col justify-between bg-white/85 dark:bg-[#0B0F1A]/85 backdrop-blur-xl border-r border-slate-200/80 dark:border-white/[0.08] px-3 py-5">
      <div>
        <div className="flex items-center gap-3 px-3 mb-7">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-cyan-400 text-white flex items-center justify-center shadow-md shadow-indigo-500/25 shrink-0">
            <AudioWaveform className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="block text-base font-bold tracking-tight">
              <span className="text-slate-900 dark:text-white">Speak</span>
              <span className="bg-gradient-to-r from-indigo-600 to-cyan-500 dark:from-indigo-400 dark:to-cyan-400 bg-clip-text text-transparent">
                Sync
              </span>
            </span>
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              AI-Powered Speech Intelligence
            </span>
          </div>
        </div>

        <nav className="space-y-1.5" aria-label="Primary Navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onNavigate}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  isActive
                    ? "bg-gradient-to-r from-indigo-500/15 via-violet-500/10 to-transparent text-indigo-700 dark:text-slate-100 border border-indigo-500/20 dark:border-indigo-400/20 shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-slate-100 border border-transparent"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-gradient-to-b from-indigo-500 via-violet-500 to-cyan-400 shadow-[0_0_10px_rgba(99,102,241,0.7)]"
                    />
                  )}
                  <Icon
                    className={`h-4 w-4 shrink-0 transition-transform duration-200 ease-out group-hover:scale-110 ${
                      isActive ? "text-indigo-600 dark:text-cyan-400" : ""
                    }`}
                  />
                  <span>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="space-y-3 pt-4 border-t border-slate-200/80 dark:border-white/[0.08]">
        <div className="rounded-xl bg-slate-50/90 dark:bg-white/[0.04] backdrop-blur-xl border border-slate-200/80 dark:border-white/[0.08] px-3 py-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              Speech Engine
            </span>
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                isError
                  ? "text-rose-600 dark:text-rose-400"
                  : engineOnline
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400"
              }`}
            >
              <span className="relative flex h-2 w-2">
                {engineOnline && !isError && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                )}
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    isError
                      ? "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.8)]"
                      : engineOnline
                      ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.85)]"
                      : "bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.8)]"
                  }`}
                />
              </span>
              {isError ? "Offline" : engineOnline ? "Ready" : "Checking"}
            </span>
          </div>
          <p className="mt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
            {sttLabel}
          </p>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="w-full flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-white/[0.06] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          <span>{theme === "dark" ? "Dark Theme" : "Light Theme"}</span>
          {theme === "dark" ? (
            <Moon className="h-4 w-4 text-indigo-400" />
          ) : (
            <Sun className="h-4 w-4 text-amber-500" />
          )}
        </button>
      </div>
    </div>
  );
}
