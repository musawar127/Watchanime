import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, isEmbedUrlAllowed } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useSeo } from '../hooks/useSeo';
import { useJsonLd } from '../hooks/useJsonLd';
import { EmptyState, ErrorState, SectionHeading } from '../components/States';
import { genreSlug } from '../lib/genres';
import { EPISODE_TYPE_LABELS, formatEpisodeNumber, statusBadgeClass, statusLabel, truncate } from '../lib/format';
import type { EpisodeSummary } from '../lib/types';
import { recordWatchHistory } from '../lib/watch-history';

function EpisodeListRow({ episode, isCurrent }: { episode: EpisodeSummary; isCurrent: boolean }) {
  return (
    <Link
      to={`/watch/${episode.id}`}
      className={`flex items-center gap-3 rounded-xl border px-4 py-2.5 transition ${
        isCurrent
          ? 'border-violet-500/50 bg-violet-500/10'
          : 'border-zinc-800/60 bg-zinc-900/40 hover:border-violet-500/30 hover:bg-zinc-900/70'
      }`}
    >
      <span className="w-14 shrink-0 rounded-md border border-zinc-700/60 bg-zinc-900 px-2 py-1 text-center text-xs font-bold text-violet-300">
        {formatEpisodeNumber(episode.episodeNumber)}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-zinc-200">
        {episode.title || `${EPISODE_TYPE_LABELS[episode.episodeType] ?? episode.episodeType} ${formatEpisodeNumber(episode.episodeNumber)}`}
      </span>
      {!episode.hasSource && (
        <span className="shrink-0 rounded border border-zinc-700/60 bg-zinc-800/40 px-1.5 py-0.5 text-[10px] text-zinc-500">
          no source
        </span>
      )}
    </Link>
  );
}

export default function WatchPage() {
  const { episodeId } = useParams<{ episodeId: string }>();
  const state = useApi(() => api.episode(episodeId ?? ''), [episodeId]);
  const [activeSourceId, setActiveSourceId] = useState<number | null>(null);
  const [theaterMode, setTheaterMode] = useState(false);
  const [episodeSearch, setEpisodeSearch] = useState('');

  // Reset the chosen source whenever the route changes.
  useEffect(() => {
    setActiveSourceId(null);
  }, [episodeId]);

  const data = state.data;

  // Remember the viewer's preferred provider across episodes on this browser.
  useEffect(() => {
    if (!data) return;
    try {
      const preferredProvider = window.localStorage.getItem('watchanime:preferred-player:v1');
      if (!preferredProvider) return;
      const matchingSource = data.sources.find((source) => source.providerName === preferredProvider);
      if (matchingSource) setActiveSourceId(matchingSource.id);
    } catch {
      // Storage may be unavailable in private or restricted browsing modes.
    }
  }, [data]);

  const chooseSource = (sourceId: number, providerName: string) => {
    setActiveSourceId(sourceId);
    try {
      window.localStorage.setItem('watchanime:preferred-player:v1', providerName);
    } catch {
      // Source selection still works for this episode if storage is unavailable.
    }
  };

  useEffect(() => {
    if (!data) return;
    recordWatchHistory({
      episodeId: data.episode.id,
      animeSlug: data.anime.slug,
      animeTitle: data.anime.title,
      animePoster: data.anime.poster,
      episodeNumber: data.episode.episodeNumber,
      episodeTitle: data.episode.title,
    });
  }, [data]);
  const sources = useMemo(() => data?.sources ?? [], [data]);
  const activeSource =
    sources.find((source) => source.id === activeSourceId) ?? sources[0] ?? null;
  const allowed = !!activeSource && isEmbedUrlAllowed(activeSource.embedUrl, data?.allowedEmbedHosts ?? []);

  useSeo({
    title: data ? `${data.anime.title} — Episode ${formatEpisodeNumber(data.episode.episodeNumber)}` : undefined,
    description: data ? truncate(data.anime.description, 160) : undefined,
    canonicalPath: episodeId ? `/watch/${episodeId}` : undefined,
    ogImage: data?.anime.banner || data?.anime.poster || undefined,
    ogType: 'video.episode',
  });

  useJsonLd(
    data
      ? {
          '@context': 'https://schema.org',
          '@type': 'TVEpisode',
          name: `Episode ${formatEpisodeNumber(data.episode.episodeNumber)}`,
          episodeNumber: data.episode.episodeNumber,
          partOfSeries: { '@type': 'TVSeries', name: data.anime.title },
          description: truncate(data.anime.description, 300) || undefined,
          image: data.anime.banner || data.anime.poster || undefined,
        }
      : null,
  );

  if (state.loading) {
    return (
      <div className={`mx-auto ${theaterMode ? "max-w-screen-2xl" : "max-w-6xl"} px-4 py-6 transition-[max-width] duration-300`}>
        <div className="aspect-video w-full animate-pulse rounded-xl bg-zinc-900/70" />
        <div className="mt-4 h-6 w-1/2 animate-pulse rounded bg-zinc-900/70" />
        <div className="mt-6 h-24 w-full animate-pulse rounded bg-zinc-900/70" />
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <ErrorState message={state.error} onRetry={state.refetch} />
      </div>
    );
  }

  if (!data) return null;

  const { anime, episode, prevId, nextId, episodes } = data;
  const normalizedEpisodeSearch = episodeSearch.trim().toLowerCase();
  const filteredEpisodes = normalizedEpisodeSearch
    ? episodes.filter((item) =>
        String(item.episodeNumber).includes(normalizedEpisodeSearch) ||
        (item.title ?? '').toLowerCase().includes(normalizedEpisodeSearch),
      )
    : episodes;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold tracking-tight text-zinc-50 sm:text-xl">
            {anime.title}
          </h1>
          <p className="mt-0.5 text-sm text-zinc-400">
            Episode {formatEpisodeNumber(episode.episodeNumber)}
            {episode.title ? ` · ${episode.title}` : ''}
            {episode.seasonNumber !== 1 ? ` · Season ${episode.seasonNumber}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={theaterMode}
            onClick={() => setTheaterMode((current) => !current)}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${theaterMode ? 'border-violet-500/60 bg-violet-500/15 text-violet-200' : 'border-zinc-700 bg-zinc-900/70 text-zinc-300 hover:border-violet-500/50'}`}
          >
            {theaterMode ? 'Exit theater mode' : 'Theater mode'}
          </button>
          <Link
            to={prevId ? `/watch/${prevId}` : '#'}
            aria-disabled={!prevId}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
              prevId
                ? 'border-zinc-700 bg-zinc-900/70 text-zinc-200 hover:border-violet-500/50'
                : 'pointer-events-none border-zinc-800/60 text-zinc-600'
            }`}
          >
            ← Previous
          </Link>
          <Link
            to={nextId ? `/watch/${nextId}` : '#'}
            aria-disabled={!nextId}
            className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
              nextId
                ? 'border-zinc-700 bg-zinc-900/70 text-zinc-200 hover:border-violet-500/50'
                : 'pointer-events-none border-zinc-800/60 text-zinc-600'
            }`}
          >
            Next →
          </Link>
        </div>
      </div>

      {/* Player — responsive 16:9, embed host re-validated client side. */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-black shadow-2xl">
        <div className="relative aspect-video w-full">
          {activeSource && allowed ? (
            <iframe
              key={activeSource.id}
              src={activeSource.embedUrl}
              title={`${anime.title} — episode ${formatEpisodeNumber(episode.episodeNumber)} — ${activeSource.providerName}`}
              className="absolute inset-0 h-full w-full border-0"
              allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              loading="lazy"
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-950 text-center">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-10 w-10 text-zinc-700">
                <path strokeLinecap="round" strokeLinejoin="round" d="m 7,16 10,-8 M 17,16 7,8" />
              </svg>
              <p className="text-sm font-semibold text-zinc-300">
                {sources.length > 0 ? 'This source failed the embed policy check' : 'No player available yet'}
              </p>
              <p className="max-w-sm text-xs leading-relaxed text-zinc-500">
                {sources.length > 0
                  ? 'The provider host is not in the embed allowlist. Report this to an administrator.'
                  : 'This episode has no active authorized video source. Check back later or contact an admin.'}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Source selector — switching is pure client state, no page reload. */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Servers</span>
        {sources.length > 0 ? (
          sources.map((source) => {
            const isActive = activeSource?.id === source.id;
            return (
              <button
                key={source.id}
                type="button"
                onClick={() => chooseSource(source.id, source.providerName)}
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? 'border-violet-500 bg-violet-500/15 text-violet-200'
                    : 'border-zinc-700 bg-zinc-900/60 text-zinc-400 hover:border-zinc-500 hover:text-zinc-200'
                }`}
              >
                {source.providerName}
              </button>
            );
          })
        ) : (
          <span className="text-xs text-zinc-600">No sources configured for this episode.</span>
        )}
      </div>

      {/* Anime info + episode list */}
      <SectionHeading title="About this anime" />
      <div className="flex flex-col gap-5 rounded-2xl border border-zinc-800/60 bg-zinc-900/30 p-5 sm:flex-row">
        <Link to={`/anime/${anime.slug}`} className="mx-auto w-32 shrink-0 sm:mx-0 sm:w-40">
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
            {anime.poster ? (
              <img src={anime.poster} alt={anime.title} loading="lazy" className="aspect-[2/3] w-full object-cover" />
            ) : (
              <div className="grid aspect-[2/3] place-items-center p-2 text-center text-[10px] text-zinc-500">
                {anime.title}
              </div>
            )}
          </div>
        </Link>
        <div className="min-w-0 flex-1">
          <Link to={`/anime/${anime.slug}`} className="text-base font-bold text-zinc-100 hover:text-violet-300">
            {anime.title}
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`rounded-md border px-2 py-0.5 text-[11px] ${statusBadgeClass(anime.status)}`}>
              {statusLabel(anime.status)}
            </span>
            {anime.releaseYear ? (
              <span className="rounded-md border border-zinc-700/60 bg-zinc-900/60 px-2 py-0.5 text-[11px] text-zinc-300">
                {anime.releaseYear}
              </span>
            ) : null}
            {anime.genres.slice(0, 3).map((genre) => (
              <Link
                key={genre}
                to={`/genre/${genreSlug(genre)}`}
                className="rounded-md border border-zinc-700/60 bg-zinc-900/60 px-2 py-0.5 text-[11px] text-zinc-300 transition hover:border-violet-500/40"
              >
                {genre}
              </Link>
            ))}
          </div>
          <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-zinc-400">
            {anime.description || 'No description available.'}
          </p>
        </div>
      </div>

      <SectionHeading
        title="Episodes"
        action={
          <span className="text-xs text-zinc-500">
            {episodes.length} episode{episodes.length === 1 ? '' : 's'} in the library
          </span>
        }
      />
      {episodes.length > 0 ? (
        <>
          {episodes.length > 12 ? (
            <div className="mb-3">
              <label htmlFor="episode-search" className="sr-only">Search episodes</label>
              <input
                id="episode-search"
                type="search"
                value={episodeSearch}
                onChange={(event) => setEpisodeSearch(event.target.value)}
                placeholder="Search episode number or title..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-violet-500/60"
              />
            </div>
          ) : null}
          {filteredEpisodes.length > 0 ? (
            <div className="grid gap-2 lg:grid-cols-2">
              {filteredEpisodes.map((item) => (
                <EpisodeListRow key={item.id} episode={item} isCurrent={item.id === episode.id} />
              ))}
            </div>
          ) : (
            <EmptyState title="No matching episodes" message="Try another episode number or title." />
          )}
        </>
      ) : (
        <EmptyState title="No other episodes" message="This is the only episode in the library so far." />
      )}

      {/* Bottom navigation */}
      <div className="mt-8 flex items-center justify-between gap-3 border-t border-zinc-800/60 pt-6">
        <Link
          to={prevId ? `/watch/${prevId}` : '#'}
          aria-disabled={!prevId}
          className={`flex-1 rounded-lg border px-4 py-2.5 text-center text-sm font-semibold transition ${
            prevId ? 'border-zinc-700 bg-zinc-900/70 text-zinc-200 hover:border-violet-500/50' : 'pointer-events-none border-zinc-800/60 text-zinc-600'
          }`}
        >
          ← Episode before
        </Link>
        <Link
          to={`/anime/${anime.slug}`}
          className="rounded-lg border border-zinc-700 bg-zinc-900/70 px-4 py-2.5 text-center text-sm font-semibold text-zinc-200 transition hover:border-violet-500/50"
        >
          All episodes
        </Link>
        <Link
          to={nextId ? `/watch/${nextId}` : '#'}
          aria-disabled={!nextId}
          className={`flex-1 rounded-lg border px-4 py-2.5 text-center text-sm font-semibold transition ${
            nextId ? 'border-zinc-700 bg-zinc-900/70 text-zinc-200 hover:border-violet-500/50' : 'pointer-events-none border-zinc-800/60 text-zinc-600'
          }`}
        >
          Episode after →
        </Link>
      </div>
    </div>
  );
}
