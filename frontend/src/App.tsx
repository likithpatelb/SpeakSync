import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";
import { DashboardPage } from "@/pages/DashboardPage";
import { EditTranscriptionPage } from "@/pages/EditTranscriptionPage";
import { HistoryPage } from "@/pages/HistoryPage";
import { LiveWorkspacePage } from "@/pages/LiveWorkspacePage";
import { SettingsPage } from "@/pages/SettingsPage";
import { TranscriptionDetailPage } from "@/pages/TranscriptionDetailPage";

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AppShell>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/live" element={<LiveWorkspacePage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route
              path="/transcriptions/:id"
              element={<TranscriptionDetailPage />}
            />
            <Route
              path="/transcriptions/:id/edit"
              element={<EditTranscriptionPage />}
            />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </ToastProvider>
    </ThemeProvider>
  );
}
