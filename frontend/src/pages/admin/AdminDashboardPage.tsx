import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { ErrorState } from '../../components/States';

function StatCard({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{label}</p>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-5 w-5 text-violet-400">
          <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
        </svg>
      </div>
      <p className="mt-3 text-2xl font-extrabold text-zinc-100">{value}</p>
    </div>
  );
}

export default function AdminDashboardPage() {
  const state = useApi(() => api.admin.stats(), []);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [syncError, setSyncError] = useState('');

  async function runBulkSync() {
    setSyncing(true);
    setSyncMessage('');
    setSyncError('');
    try {
      const result = await api.admin.runBulkCatalogueSync();
      setSyncMessage(result.message + ' Check the Worker logs and refresh stats after it completes.');
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : 'Could not start bulk sync.');
    } finally {
      setSyncing(false);
    }
  }

  if (state.loading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-xl bg-zinc-900/60" />
        ))}
      </div>
    );
  }

  if (state.error || !state.data) {
    return <ErrorState message={state.error ?? 'Stats unavailable.'} onRetry={state.refetch} />;
  }

  const { animeCount, episodeCount, activeSourceCount, adminCount } = state.data;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-100">Dashboard</h1>
        <p className="mt-1 text-sm text-zinc-500">Database overview and quick actions.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard label="Anime in library" value={String(animeCount)} icon="M4.5 12.75l7.5-7.5 7.5 7.5m-15 0l7.5 7.5 7.5-7.5" />
        <StatCard label="Episodes" value={String(episodeCount)} icon="m 7,5 10,7 -10,7 z" />
        <StatCard label="Active sources" value={String(activeSourceCount)} icon="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
        <StatCard label="Admin users" value={String(adminCount)} icon="M12 6v12m-3-2.8l.4-.3a4.5 4.5 0 003.2 0l.4.3m-6.8-6.8l.4.3a4.5 4.5 0 003.2 0l.4-.3" />
      </div>

      <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Quick actions</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={runBulkSync}
            disabled={syncing}
            className="rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60"
          >
            {syncing ? 'Starting bulk sync…' : 'Run bulk catalogue sync'}
          </button>
          <Link
            to="/admin/import"
            className="rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
          >
            Import anime from AniList
          </Link>
          <Link
            to="/admin/anime"
            className="rounded-lg border border-zinc-700 bg-zinc-900/60 px-4 py-2 text-xs font-semibold text-zinc-200 transition hover:border-violet-500/40"
          >
            Manage library
          </Link>
          <Link
            to="/search"
            className="rounded-lg border border-zinc-700 bg-zinc-900/60 px-4 py-2 text-xs font-semibold text-zinc-200 transition hover:border-violet-500/40"
          >
            Preview public site
          </Link>
        </div>
      </div>

      {syncMessage && <p role="status" className="text-xs text-emerald-300">{syncMessage}</p>}
      {syncError && <p role="alert" className="text-xs text-rose-300">{syncError}</p>}

      <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Automatic sync</p>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-zinc-400">
          The three-hour scheduled sync maps Kitsu records to AniList only through exact provider mappings,
          backfills available episode metadata, and creates configured embed candidates. Use the bulk action
          above to start the same idempotent process immediately. Provider playback still requires a separate check.
        </p>
      </div>
    </div>
  );
}
