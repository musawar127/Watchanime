import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { ErrorState } from '../../components/States';
import { statusLabel } from '../../lib/format';

export default function AdminAnimeListPage() {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(query.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  const state = useApi(() => api.admin.listAnime(debounced, page, 20), [debounced, page]);

  const remove = async (id: number, title: string) => {
    if (!window.confirm(`Delete “${title}” and all of its episodes and sources? This cannot be undone.`)) {
      return;
    }
    setBusyId(id);
    setMessage(null);
    try {
      await api.admin.deleteAnime(id);
      setMessage(`Deleted “${title}”.`);
      state.refetch();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-100">Library</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {state.data ? `${state.data.total} anime in the database` : 'Loading…'}
          </p>
        </div>
        <Link
          to="/admin/import"
          className="rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90"
        >
          + Import anime
        </Link>
      </div>

      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Filter by title…"
        aria-label="Filter anime by title"
        className="w-full max-w-sm rounded-lg border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 text-sm text-zinc-200 placeholder-zinc-600 outline-none transition focus:border-violet-500/60"
      />

      {message && (
        <p className="rounded-lg border border-zinc-700/60 bg-zinc-900/60 px-3.5 py-2.5 text-xs text-zinc-300">
          {message}
        </p>
      )}

      {state.loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="h-16 animate-pulse rounded-xl bg-zinc-900/60" />
          ))}
        </div>
      ) : state.error ? (
        <ErrorState message={state.error} onRetry={state.refetch} />
      ) : (state.data?.anime.length ?? 0) === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/40 px-6 py-12 text-center">
          <p className="text-sm font-semibold text-zinc-300">The library is empty</p>
          <p className="mt-1 text-xs text-zinc-500">
            Import your first anime from AniList to start adding episodes and sources.
          </p>
          <Link
            to="/admin/import"
            className="mt-4 inline-block rounded-lg border border-zinc-700 bg-zinc-900/60 px-4 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-violet-500/40"
          >
            Go to import
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-800/60">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-800/60 bg-zinc-900/70 text-xs uppercase tracking-wider text-zinc-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Anime</th>
                <th className="hidden px-4 py-3 font-semibold md:table-cell">AniList ID</th>
                <th className="px-4 py-3 font-semibold">Episodes</th>
                <th className="hidden px-4 py-3 font-semibold sm:table-cell">Sources</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/50">
              {state.data?.anime.map((anime) => (
                <tr key={anime.id} className="bg-zinc-950/40 transition hover:bg-zinc-900/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-zinc-800">
                        {anime.poster ? (
                          <img src={anime.poster} alt="" aria-hidden className="h-full w-full object-cover" loading="lazy" />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-zinc-100">{anime.title}</p>
                        <p className="truncate text-[11px] text-zinc-500">
                          /anime/{anime.slug} · {statusLabel(anime.status)}
                          {anime.releaseYear ? ` · ${anime.releaseYear}` : ''}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 text-zinc-400 md:table-cell">{anime.anilistLinkedId ?? (anime.metadataSource === 'anilist' ? anime.anilistId : '—')}</td>
                  <td className="px-4 py-3 text-zinc-300">{anime.episodeCount}</td>
                  <td className="hidden px-4 py-3 text-zinc-300 sm:table-cell">{anime.sourceCount}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Link
                        to={`/admin/anime/${anime.id}`}
                        className="rounded-lg border border-zinc-700 bg-zinc-900/60 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-violet-500/40"
                      >
                        Manage
                      </Link>
                      <button
                        type="button"
                        disabled={busyId === anime.id}
                        onClick={() => remove(anime.id, anime.title)}
                        className="rounded-lg border border-rose-900/50 bg-rose-950/20 px-3 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-950/40 disabled:opacity-50"
                      >
                        {busyId === anime.id ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {state.data && state.data.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
            className="rounded-lg border border-zinc-700 bg-zinc-900/70 px-4 py-2 text-xs font-semibold text-zinc-200 transition enabled:hover:border-violet-500/50 disabled:pointer-events-none disabled:border-zinc-800/60 disabled:text-zinc-600"
          >
            ← Previous
          </button>
          <span className="text-xs text-zinc-500">
            Page {state.data.page} / {state.data.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= state.data.totalPages}
            onClick={() => setPage(page + 1)}
            className="rounded-lg border border-zinc-700 bg-zinc-900/70 px-4 py-2 text-xs font-semibold text-zinc-200 transition enabled:hover:border-violet-500/50 disabled:pointer-events-none disabled:border-zinc-800/60 disabled:text-zinc-600"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
