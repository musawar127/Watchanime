import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { PageSpinner } from './components/Skeletons';

const HomePage = lazy(() => import('./pages/HomePage'));
const AnimeDetailsPage = lazy(() => import('./pages/AnimeDetailsPage'));
const WatchPage = lazy(() => import('./pages/WatchPage'));
const AiringSchedulePage = lazy(() => import('./pages/AiringSchedulePage'));
const EmbedTestPage = lazy(() => import('./pages/EmbedTestPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const GenrePage = lazy(() => import('./pages/GenrePage'));
const WatchlistPage = lazy(() => import('./pages/WatchlistPage'));
const ExtrasPage = lazy(() => import('./pages/ExtrasPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const AdminSetupPage = lazy(() => import('./pages/admin/AdminSetupPage'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminImportPage = lazy(() => import('./pages/admin/AdminImportPage'));
const AdminAnimeListPage = lazy(() => import('./pages/admin/AdminAnimeListPage'));
const AdminAnimeManagePage = lazy(() => import('./pages/admin/AdminAnimeManagePage'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-7xl px-4">
              <PageSpinner />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="anime/:slug" element={<AnimeDetailsPage />} />
          <Route path="watch/:episodeId" element={<WatchPage />} />
          <Route path="schedule" element={<AiringSchedulePage />} />
          <Route path="embed-test" element={<EmbedTestPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="genre/:genre" element={<GenrePage />} />
          <Route path="watchlist" element={<WatchlistPage />} />
          <Route path="extras" element={<ExtrasPage />} />
          <Route path="admin/login" element={<AdminLoginPage />} />
          <Route path="admin/setup" element={<AdminSetupPage />} />
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="import" element={<AdminImportPage />} />
            <Route path="anime" element={<AdminAnimeListPage />} />
            <Route path="anime/:id" element={<AdminAnimeManagePage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
