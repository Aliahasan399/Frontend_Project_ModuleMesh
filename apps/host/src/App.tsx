import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { Shell } from './Shell';
import { Toaster } from './components/Toaster';
import { Spinner } from './components/ui';
import HomePage from './pages/HomePage';
import NotFoundPage from './pages/NotFoundPage';

/**
 * Control-plane pages are split into their own chunks. Only the Overview ships in the
 * initial host bundle; the rest load on first navigation. Remote applications are even
 * lazier: they are fetched by Module Federation when their route is visited.
 */
const ArchitecturePage = lazy(() => import('./pages/ArchitecturePage'));
const RegistryPage = lazy(() => import('./pages/RegistryPage'));
const PlaygroundPage = lazy(() => import('./pages/PlaygroundPage'));
const DependenciesPage = lazy(() => import('./pages/DependenciesPage'));
const EventsPage = lazy(() => import('./pages/EventsPage'));
const IsolationPage = lazy(() => import('./pages/IsolationPage'));
const RoutesPage = lazy(() => import('./pages/RoutesPage'));
const ReleasesPage = lazy(() => import('./pages/ReleasesPage'));
const DiagnosticsPage = lazy(() => import('./pages/DiagnosticsPage'));
const DocsPage = lazy(() => import('./pages/DocsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const RemoteRoutePage = lazy(() => import('./pages/RemoteRoutePage'));

function PageFallback() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '48px 8px',
        color: 'var(--mm-muted)',
        fontSize: 13,
      }}
    >
      <Spinner label="Loading page" /> Loading page…
    </div>
  );
}

export function App() {
  return (
    <>
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<HomePage />} />
            <Route path="workspace/*" element={<RemoteRoutePage remoteId="workspace" />} />
            <Route path="incidents/*" element={<RemoteRoutePage remoteId="incidents" />} />
            <Route path="insights/*" element={<RemoteRoutePage remoteId="insights" />} />
            <Route path="architecture" element={<ArchitecturePage />} />
            <Route path="registry" element={<RegistryPage />} />
            <Route path="playground" element={<PlaygroundPage />} />
            <Route path="dependencies" element={<DependenciesPage />} />
            <Route path="events" element={<EventsPage />} />
            <Route path="isolation" element={<IsolationPage />} />
            <Route path="routes" element={<RoutesPage />} />
            <Route path="releases" element={<ReleasesPage />} />
            <Route path="diagnostics" element={<DiagnosticsPage />} />
            <Route path="docs" element={<DocsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="legacy-home" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
      <Toaster />
    </>
  );
}
