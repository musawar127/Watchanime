import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import { useSeo } from '../../hooks/useSeo';
import { PageSpinner } from '../../components/Skeletons';
import { clearAdminToken, getAdminToken } from '../../lib/admin-auth';

const NAV = [
  { to: '/admin', label: 'Dashboard', end: true },
  { to: '/admin/import', label: 'Import', end: false },
  { to: '/admin/anime', label: 'Library', end: false },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<'checking' | 'ready' | 'denied'>('checking');

  useSeo({ title: 'Admin dashboard', noIndex: true });

  useEffect(() => {
    const token = getAdminToken();
    if (!token) {
      setStatus('denied');
      return;
    }
    api.admin
      .me()
      .then(() => setStatus('ready'))
      .catch(() => {
        clearAdminToken();
        setStatus('denied');
      });
  }, []);

  if (status === 'checking') {
    return (
      <div className="mx-auto max-w-6xl px-4">
        <PageSpinner />
      </div>
    );
  }

  if (status === 'denied') {
    return <Navigate to="/admin/login" replace />;
  }

  const logout = () => {
    clearAdminToken();
    navigate('/admin/login', { replace: true });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-col gap-6 sm:flex-row">
        <aside className="sm:w-48 sm:shrink-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600">Admin</p>
          <nav className="mt-3 flex flex-wrap gap-1 sm:flex-col">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive
                      ? 'bg-violet-500/15 text-violet-200'
                      : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <button
              type="button"
              onClick={logout}
              className="rounded-lg px-3 py-2 text-left text-sm font-medium text-zinc-500 transition hover:bg-zinc-900 hover:text-rose-300"
            >
              Sign out
            </button>
          </nav>
        </aside>
        <div className="min-w-0 flex-1 animate-fadein">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
