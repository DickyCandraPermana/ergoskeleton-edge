import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { ThemeProvider } from "./context/ThemeContext";
import { WorkspaceProvider } from "./context/WorkspaceContext";
import { LandingPage } from "./pages/LandingPage";
import { NotFoundPage } from "./pages/NotFoundPage";

const LiveMonitorPage = lazy(() =>
  import("./pages/LiveMonitorPage").then((m) => ({ default: m.LiveMonitorPage }))
);
const CamerasPage = lazy(() =>
  import("./pages/CamerasPage").then((m) => ({ default: m.CamerasPage }))
);
const IncidentsPage = lazy(() =>
  import("./pages/IncidentsPage").then((m) => ({ default: m.IncidentsPage }))
);
const AnalyticsPage = lazy(() =>
  import("./pages/AnalyticsPage").then((m) => ({ default: m.AnalyticsPage }))
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);

function RouteFallback() {
  return (
    <div className="surface-card flex min-h-[260px] items-center justify-center p-6 text-sm font-medium text-[var(--ink-muted)]">
      Loading safety view...
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <WorkspaceProvider>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/app" element={<AppShell />}>
                <Route index element={<LiveMonitorPage />} />
                <Route path="cameras" element={<CamerasPage />} />
                <Route path="incidents" element={<IncidentsPage />} />
                <Route path="analytics" element={<AnalyticsPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </WorkspaceProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
