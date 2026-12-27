import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { MenuPage } from './pages/MenuPage';

const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })),
);
const WaiterPage = lazy(() =>
  import('./pages/WaiterPage').then((m) => ({ default: m.WaiterPage })),
);
const OfflinePage = lazy(() =>
  import('./pages/OfflinePage').then((m) => ({ default: m.OfflinePage })),
);

const RouteFallback = () => (
  <div className="min-h-screen bg-[#101010] text-white flex items-center justify-center text-sm text-[#BDBDBD]">
    Loading...
  </div>
);

const NotFoundPage = () => (
  <main className="min-h-screen bg-[#101010] text-white flex flex-col items-center justify-center gap-3 px-6 text-center">
    <p className="text-6xl font-bold tracking-tight">404</p>
    <h1 className="text-xl font-semibold">Page not found</h1>
    <p className="text-sm text-[#BDBDBD]">The requested page does not exist.</p>
  </main>
);

export default function App() {
  const hostname = window.location.hostname.toLowerCase();
  const isAdminHost = hostname === 'admin.mexican-food39.myeloued.com';
  const isWaiterHost = hostname === 'waiter.mexican-food39.myeloued.com';

  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteFallback />}>
            {isAdminHost ? (
              <Routes>
                <Route path="/offline" element={<OfflinePage />} />
                <Route path="/" element={<AdminPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            ) : isWaiterHost ? (
              <Routes>
                <Route path="/offline" element={<OfflinePage />} />
                <Route path="/" element={<WaiterPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            ) : (
              <Routes>
                <Route path="/" element={<Navigate to="/menu" replace />} />
                <Route path="/menu" element={<MenuPage />} />
                <Route path="/offline" element={<OfflinePage />} />
                <Route path="/admin" element={<NotFoundPage />} />
                <Route path="/waiter" element={<NotFoundPage />} />
                <Route path="*" element={<Navigate to="/menu" replace />} />
              </Routes>
            )}
          </Suspense>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
