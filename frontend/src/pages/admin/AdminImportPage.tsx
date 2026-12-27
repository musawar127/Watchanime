import { useEffect, useState } from 'react';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { AnimeCard } from '../../components/AnimeCard';
import { AnimeGridSkeleton, PageSpinner } from '../../components/Skeletons';
import { EmptyState, ErrorState, SectionHeading } from '../../components/States';
import { statusLabel } from '../../lib/format';
import type { AniListAnime } from '../../lib/types';

type ImportStatus = { state: 'idle' | 'importing' | 'imported' | 'exists' | 'error'; message?: string };

function ImportCard({ anime }: { anime: AniListAnime }) {
  const [status, setStatus] = useState<ImportStatus>({ state: 'idle' });

  const runImport = async () => {
    setStatus({ state: 'importing' });
    try {
      const result = await api.admin.importAnime(anime.anilistId);
      setStatus(
        result.alreadyImported
          ? { state: 'exists', message: 'Already in the library' }
          : { state: 'imported', message: 'Imported — manage it in the Library' },
      );
    } catch (error) {
      setStatus({
        state: 'error',
        message: error instanceof Error ? error.message : 'Import failed',
      });
    }
  };

  return (
    <div>
      <AnimeCard anime={anime} />
      <button
        type="button"
        onClick={runImport}
        disabled={status.state === 'importing' || status.state === 'imported' || status.state === 'exists'}
        className={`mt-2 w-full rounded-lg px-3 py-2 text-xs font-semibold transition ${
          status.state === 'imported'
            ? 'border border-emerald-700/50 bg-emerald-900/30 text-emerald-300'
            : status.state === 'exists'
              ? 'border border-zinc-700 bg-zinc-900/60 text-zinc-500'
              : status.state === 'error'
                ? 'border border-rose-700/50 bg-rose-900/20 text-rose-300'
                : 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white hover:opacity-90'
        }`}
      >
        {status.state === 'importing'
          ? 'Importing…'
          : status.state === 'imported'
            ? status.message
            : status.state === 'exists'
              ? status.message
              : status.state === 'error'
                ? `Retry — ${status.message}`
                : 'Import to library'}
      </button>
      <p className="mt-1 text-center text-[10px] text-zinc-600">
        {anime.releaseYear ?? ''} {anime.releaseYear ? '·' : ''} {statusLabel(anime.status)}
      </p>
    </div>
  );
}

export default function AdminImportPage() {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const search = useApi(
    () =>
      debounced.length >= 2
        ? api.search(debounced, 1)
        : Promise.resolve({ anime: [], page: 1, hasNextPage: false }),
    [debounced],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-100">Import from AniList</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Search the AniList catalog and import anime metadata into the library. Duplicates are
          prevented by the AniList ID.
        </p>
      </div>

      <div className="relative max-w-xl">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
        >
          <circle cx="11" cy="11" r="7" strokeLinecap="round" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search AniList — e.g. “Sousou no Frieren”"
          aria-label="Search AniList"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-900/70 py-2.5 pl-10 pr-4 text-sm text-zinc-200 placeholder-zinc-600 outline-none transition focus:border-violet-500/60"
        />
      </div>

      {debounced.length < 2 ? (
        <EmptyState
          title="Search to get started"
          message="Type at least 2 characters to search the AniList catalog. Imported anime appear in the Library for episode and source management."
        />
      ) : search.loading ? (
        <div className="space-y-4">
          <PageSpinner />
          <AnimeGridSkeleton count={6} />
        </div>
      ) : search.error ? (
        <ErrorState message={search.error} onRetry={search.refetch} />
      ) : (search.data?.anime.length ?? 0) > 0 ? (
        <div className="animate-fadein">
          <SectionHeading
            title="AniList results"
            action={<span className="text-xs text-zinc-500">{search.data?.anime.length} found</span>}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {search.data?.anime.map((anime) => (
              <ImportCard key={anime.anilistId} anime={anime} />
            ))}
          </div>
        </div>
      ) : (
        <EmptyState title="No AniList results" message="Try a different spelling or a shorter query." />
      )}
    </div>
  );
}
