import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useSeo } from '../hooks/useSeo';
import { AnimeCard } from '../components/AnimeCard';
import { AnimeGridSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState } from '../components/States';
import { genreLabel } from '../lib/genres';

export default function GenrePage() {
  const { genre: genreSlugParam } = useParams<{ genre: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1);

  const state = useApi(() => api.genre(genreSlugParam ?? 'action', page), [genreSlugParam, page]);

  const label = genreLabel(genreSlugParam ?? '');

  // Page 1 is the canonical index page; deeper pages are noindex to avoid
  // thin/duplicate SEO pages.
  useSeo({
    title: `${label} anime`,
    description: `Browse the most popular ${label} anime — posters, scores and episode availability, updated via AniList.`,
    canonicalPath: genreSlugParam ? `/genre/${genreSlugParam}` : undefined,
    noIndex: page > 1,
  });

  const setPage = (next: number) => setSearchParams({ page: String(next) });

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-100 sm:text-2xl">{label} anime</h1>
          <p className="mt-1 text-sm text-zinc-500">Sorted by popularity · via AniList</p>
        </div>
        <Link to="/search" className="text-xs font-semibold text-violet-400 transition hover:text-violet-300">
          Search all anime →
        </Link>
      </div>

      <div className="mt-6">
        {state.loading ? (
          <AnimeGridSkeleton count={18} />
        ) : state.error ? (
          <ErrorState message={state.error} onRetry={state.refetch} />
        ) : (state.data?.anime.length ?? 0) > 0 ? (
          <div className="animate-fadein">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {state.data?.anime.map((anime) => (
                <AnimeCard key={anime.anilistId} anime={anime} />
              ))}
            </div>
            <div className="mt-8 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="rounded-lg border border-zinc-700 bg-zinc-900/70 px-4 py-2 text-xs font-semibold text-zinc-200 transition enabled:hover:border-violet-500/50 disabled:pointer-events-none disabled:border-zinc-800/60 disabled:text-zinc-600"
              >
                ← Previous page
              </button>
              <span className="text-xs text-zinc-500">Page {page}</span>
              <button
                type="button"
                disabled={!state.data?.hasNextPage}
                onClick={() => setPage(page + 1)}
                className="rounded-lg border border-zinc-700 bg-zinc-900/70 px-4 py-2 text-xs font-semibold text-zinc-200 transition enabled:hover:border-violet-500/50 disabled:pointer-events-none disabled:border-zinc-800/60 disabled:text-zinc-600"
              >
                Next page →
              </button>
            </div>
          </div>
        ) : (
          <EmptyState
            title={`No ${label} anime found`}
            message="AniList returned no results — try another genre."
          />
        )}
      </div>
    </div>
  );
}
