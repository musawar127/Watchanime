import { useEffect, useState, type FormEvent } from 'react';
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
  const [imageUrl, setImageUrl] = useState('');
  const [identifyLoading, setIdentifyLoading] = useState(false);
  const [identifyError, setIdentifyError] = useState<string | null>(null);
  const [identifyResults, setIdentifyResults] = useState<Array<{ anilistId: number | null; title: string | null; episode: number | string | null; similarity: number | null }>>([]);
  async function identifyScreenshot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIdentifyLoading(true);
    setIdentifyError(null);
    setIdentifyResults([]);
    try {
      const response = await api.extras.identify(imageUrl.trim());
      setIdentifyResults(response.results);
      if (response.results.length === 0) setIdentifyError('No matching scene was found.');
    } catch (error) {
      setIdentifyError(error instanceof Error ? error.message : 'Could not identify this screenshot.');
    } finally {
      setIdentifyLoading(false);
    }
  }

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

  const shikimori = useApi(
    () => (q.length >= 2 ? api.extras.shikimoriSearch(q) : Promise.resolve({ results: [] })),
    [q],
  );
  const manga = useApi(
    () => (q.length >= 2 ? api.extras.mangaSearch(q) : Promise.resolve({ results: [] })),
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

      {q.length >= 2 ? (
        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          <section>
            <SectionHeading title="More anime results · Shikimori" />
            {shikimori.data?.results.length ? (
              <div className="space-y-2">
                {shikimori.data.results.slice(0, 6).map((item) => (
                  <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3 transition hover:border-violet-500/40">
                    <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-zinc-800">
                      {item.poster ? <img src={item.poster} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold text-zinc-100">{item.name}</p>
                      {item.russian ? <p className="truncate text-xs text-zinc-500">{item.russian}</p> : null}
                      <p className="mt-1 text-[11px] text-violet-400">{item.score ? `Score ${item.score}` : 'Score unavailable'} · Shikimori ↗</p>
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-4 text-xs text-zinc-500">{shikimori.loading ? 'Searching Shikimori…' : 'No additional Shikimori results.'}</p>
            )}
          </section>

          <section>
            <SectionHeading title="Related manga · MangaDex" />
            {manga.data?.results.length ? (
              <div className="space-y-2">
                {manga.data.results.slice(0, 6).map((item) => (
                  <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3 transition hover:border-violet-500/40">
                    <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-zinc-800">
                      {item.cover ? <img src={item.cover} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-semibold text-zinc-100">{item.title}</p>
                      <p className="mt-1 text-[11px] text-violet-400">Read details on MangaDex ↗</p>
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-4 text-xs text-zinc-500">{manga.loading ? 'Searching MangaDex…' : 'No related manga found.'}</p>
            )}
          </section>
        </div>
      ) : null}

      <section className="mt-10 max-w-3xl">
        <SectionHeading title="Identify anime from a screenshot" />
        <form onSubmit={identifyScreenshot} className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-4">
          <label htmlFor="trace-image-url" className="mb-2 block text-xs font-medium text-zinc-300">Public screenshot image URL</label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input id="trace-image-url" type="url" required value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://example.com/anime-screenshot.jpg" className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-200 outline-none focus:border-violet-500/60" />
            <button type="submit" disabled={identifyLoading} className="rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50">{identifyLoading ? 'Identifying…' : 'Identify scene'}</button>
          </div>
          <p className="mt-2 text-[11px] text-zinc-500">The image URL is sent to Trace Moe for matching. Use a public HTTPS image URL; results are suggestions, not playable episode links.</p>
          {identifyError ? <p className="mt-3 text-xs text-amber-400">{identifyError}</p> : null}
          {identifyResults.length ? (
            <div className="mt-4 space-y-2">
              {identifyResults.map((result, index) => (
                <div key={`${result.anilistId ?? 'match'}-${index}`} className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-100">{result.title || (result.anilistId ? `AniList #${result.anilistId}` : 'Possible anime match')}</p>
                    <p className="text-[11px] text-zinc-500">{result.episode ? `Episode ${result.episode}` : 'Episode unknown'}</p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-violet-400">{result.similarity ? `${Math.round(result.similarity * 100)}% match` : 'Match'}</span>
                </div>
              ))}
            </div>
          ) : null}
        </form>
      </section>
    </div>
  );
}
