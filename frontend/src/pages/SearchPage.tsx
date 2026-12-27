import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useSeo } from '../hooks/useSeo';
import { AnimeCard } from '../components/AnimeCard';
import { AnimeGridSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState, SectionHeading } from '../components/States';
import { ANILIST_GENRES, genreSlug } from '../lib/genres';

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get('q') ?? '';
  const [input, setInput] = useState(q);

  // Debounce the input into the ?q= URL parameter.
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = input.trim();
      if (trimmed.length >= 2) {
        setSearchParams({ q: trimmed }, { replace: true });
      } else if (trimmed.length === 0) {
        setSearchParams({}, { replace: true });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [input, setSearchParams]);

  const state = useApi(
    () => (q.length >= 2 ? api.search(q, 1) : Promise.resolve({ anime: [], page: 1, hasNextPage: false })),
    [q],
  );

  // Search result pages are noindex to avoid thin/duplicate SEO pages; the
  // canonical points to the base /search page.
  useSeo({
    title: q ? `Search: ${q}` : 'Search anime',
    description: 'Search thousands of anime by title and discover your next watch.',
    canonicalPath: '/search',
    noIndex: true,
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <h1 className="text-xl font-bold tracking-tight text-zinc-100 sm:text-2xl">Search anime</h1>
      <div className="relative mt-4 max-w-2xl">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-500"
        >
          <circle cx="11" cy="11" r="7" strokeLinecap="round" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          autoFocus
          placeholder="Type at least 2 characters — e.g. “Solo Leveling”"
          aria-label="Search anime"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-900/70 py-3 pl-11 pr-4 text-sm text-zinc-200 placeholder-zinc-500 outline-none transition focus:border-violet-500/60 focus:ring-2 focus:ring-violet-500/20"
        />
      </div>

      <div className="mt-8">
        {q.length < 2 ? (
          <div className="animate-fadein">
            <SectionHeading title="Browse by genre instead" />
            <div className="flex flex-wrap gap-2">
              {ANILIST_GENRES.map((genre) => (
                <Link
                  key={genre}
                  to={`/genre/${genreSlug(genre)}`}
                  className="rounded-full border border-zinc-800 bg-zinc-900/60 px-4 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-violet-500/50 hover:text-violet-200"
                >
                  {genre}
                </Link>
              ))}
            </div>
          </div>
        ) : state.loading ? (
          <AnimeGridSkeleton />
        ) : state.error ? (
          <ErrorState message={state.error} onRetry={state.refetch} />
        ) : (state.data?.anime.length ?? 0) > 0 ? (
          <div className="animate-fadein">
            <SectionHeading
              title={`Results for “${q}”`}
              action={<span className="text-xs text-zinc-500">{state.data?.anime.length} found</span>}
            />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {state.data?.anime.map((anime) => (
                <AnimeCard key={anime.anilistId} anime={anime} />
              ))}
            </div>
          </div>
        ) : (
          <EmptyState
            title={`No results for “${q}”`}
            message="Try a different spelling, a shorter query, or browse by genre."
          />
        )}
      </div>
    </div>
  );
}
