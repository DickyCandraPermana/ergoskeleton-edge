import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { WorkspaceProvider } from "./context/WorkspaceContext";
import { LandingPage } from "./pages/LandingPage";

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
    <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-slate-800 bg-slate-900/40 font-mono text-xs text-slate-400">
      Loading console view...
    </div>
  );
}

export function App() {
  return (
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
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </WorkspaceProvider>
    </BrowserRouter>
  );
}

export default App;
