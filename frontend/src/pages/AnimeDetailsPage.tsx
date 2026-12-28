import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useSeo } from '../hooks/useSeo';
import { useJsonLd } from '../hooks/useJsonLd';
import { EmptyState, ErrorState, SectionHeading } from '../components/States';
import { genreSlug } from '../lib/genres';
import { EPISODE_TYPE_LABELS, formatEpisodeNumber, statusBadgeClass, statusLabel, truncate } from '../lib/format';
import type { EpisodeCatalogItem, EpisodeSummary } from '../lib/types';
import { isInWatchlist, toggleWatchlist } from '../lib/watchlist';

function Banner({ image, fallbackTitle }: { image: string; fallbackTitle: string }) {
  if (image) {
    return (
      <div className="relative h-44 overflow-hidden rounded-2xl border border-zinc-800/60 sm:h-60 md:h-72">
        <img src={image} alt="" aria-hidden className="h-full w-full object-cover opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-zinc-950/10" />
      </div>
    );
  }
  return (
    <div className="h-28 overflow-hidden rounded-2xl border border-zinc-800/60 bg-gradient-to-r from-violet-950/60 via-zinc-900 to-zinc-950 sm:h-36">
      <span className="sr-only">{fallbackTitle}</span>
    </div>
  );
}

function CatalogEpisodeRow({ episode }: { episode: EpisodeCatalogItem }) {
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-zinc-800/60 bg-zinc-900/40 px-4 py-3">
      <span className="w-16 shrink-0 rounded-md border border-zinc-700/60 bg-zinc-900 px-2 py-1 text-center text-xs font-bold text-violet-300">
        {formatEpisodeNumber(episode.episodeNumber)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-zinc-200">
          {episode.title || `Episode ${formatEpisodeNumber(episode.episodeNumber)}`}
        </span>
        <span className="mt-0.5 block text-[11px] text-zinc-500">
          Season {episode.seasonNumber}{episode.airDate ? ` · ${episode.airDate}` : ''}
          {episode.length ? ` · ${episode.length} min` : ''}
        </span>
      </span>
      <span className="shrink-0 rounded-md border border-amber-500/20 bg-amber-500/5 px-2 py-1 text-[10px] font-semibold text-amber-300">
        Player not added
      </span>
    </div>
  );
}

function EpisodeRow({ episode }: { episode: EpisodeSummary }) {
  return (
    <Link
      to={`/watch/${episode.id}`}
      className="flex items-center gap-3 rounded-xl border border-zinc-800/60 bg-zinc-900/40 px-4 py-3 transition hover:border-violet-500/40 hover:bg-zinc-900/70"
    >
      <span className="w-16 shrink-0 rounded-md border border-zinc-700/60 bg-zinc-900 px-2 py-1 text-center text-xs font-bold text-violet-300">
        {formatEpisodeNumber(episode.episodeNumber)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-zinc-200">
          {episode.title || `${EPISODE_TYPE_LABELS[episode.episodeType] ?? episode.episodeType} ${formatEpisodeNumber(episode.episodeNumber)}`}
        </span>
        <span className="mt-0.5 block text-[11px] text-zinc-500">
          Season {episode.seasonNumber} · {EPISODE_TYPE_LABELS[episode.episodeType] ?? episode.episodeType}
        </span>
      </span>
      <span
        className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-semibold ${
          episode.hasSource
            ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
            : 'border border-zinc-700/60 bg-zinc-800/50 text-zinc-500'
        }`}
      >
        {episode.hasSource ? 'Ready' : 'No source'}
      </span>
    </Link>
  );
}

export default function AnimeDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const state = useApi(() => api.anime(slug ?? ''), [slug]);
  const [expanded, setExpanded] = useState(false);
  const [saved, setSaved] = useState(() => isInWatchlist(slug ?? ''));

  useEffect(() => {
    setSaved(isInWatchlist(slug ?? ''));
  }, [slug]);

  const data = state.data;

  useSeo({
    title: data ? data.anime.title : undefined,
    description: data ? truncate(data.anime.description, 200) : undefined,
    canonicalPath: slug ? `/anime/${slug}` : undefined,
    ogImage: data?.anime.poster || data?.anime.banner || undefined,
    ogType: 'video.tv_show',
  });

  useJsonLd(
    data
      ? {
          '@context': 'https://schema.org',
          '@type': 'TVSeries',
          name: data.anime.title,
          description: truncate(data.anime.description, 300) || undefined,
          image: data.anime.poster || undefined,
          genre: data.anime.genres,
          ...(data.imported && data.anime.releaseYear
            ? { datePublished: String(data.anime.releaseYear) }
            : {}),
          ...(data.imported ? { numberOfEpisodes: data.episodeCount || undefined } : {}),
        }
      : null,
  );

  if (state.loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6">
        <div className="h-44 animate-pulse rounded-2xl bg-zinc-900/70 sm:h-60 md:h-72" />
        <div className="mt-4 flex gap-6">
          <div className="hidden w-44 shrink-0 animate-pulse rounded-xl bg-zinc-900/70 sm:block" />
          <div className="flex-1 space-y-3">
            <div className="h-7 w-2/3 animate-pulse rounded bg-zinc-900/70" />
            <div className="h-4 w-1/3 animate-pulse rounded bg-zinc-900/70" />
            <div className="h-24 w-full animate-pulse rounded bg-zinc-900/70" />
          </div>
        </div>
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12">
        <ErrorState message={state.error} onRetry={state.refetch} />
      </div>
    );
  }

  if (!data) return null;

  const anilistView = !data.imported ? data.anime : null;
  const imported = data.imported ? data : null;

  const title = data.anime.title;
  const altTitles = imported?.anime.anilist?.altTitles ?? anilistView?.altTitles ?? null;
  const description = data.anime.description;
  const poster = data.anime.poster;
  const banner = data.anime.banner;
  const genres = data.anime.genres;
  const releaseYear = data.anime.releaseYear;
  const status = data.anime.status;
  const score = imported?.anime.anilist?.averageScore ?? anilistView?.averageScore ?? null;
  const format = imported?.anime.anilist?.format ?? anilistView?.format ?? null;
  const episodesPlanned = imported?.anime.anilist?.episodesPlanned ?? anilistView?.episodesPlanned ?? null;

  const altNames = [altTitles?.english, altTitles?.native].filter(
    (value): value is string => !!value && value !== title,
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <Banner image={banner} fallbackTitle={title} />

      <div className="relative -mt-14 flex flex-col gap-6 sm:-mt-20 sm:flex-row">
        <div className="mx-auto w-36 shrink-0 overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-900 shadow-xl sm:mx-0 sm:w-44 md:w-52">
          {poster ? (
            <img src={poster} alt={title} className="h-full w-full object-cover" />
          ) : (
            <div className="grid aspect-[2/3] place-items-center p-3 text-center text-xs text-zinc-500">{title}</div>
          )}
        </div>

        <div className="min-w-0 flex-1 pb-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-extrabold tracking-tight text-zinc-50 md:text-3xl">{title}</h1>
            <button
              type="button"
              onClick={() => setSaved(toggleWatchlist({ slug: data.anime.slug, title, poster, banner, year: releaseYear }))}
              aria-pressed={saved}
              className={`rounded-lg border px-4 py-2 text-xs font-semibold transition ${saved ? 'border-violet-500/50 bg-violet-500/10 text-violet-200' : 'border-zinc-700 bg-zinc-900/60 text-zinc-300 hover:border-violet-500/50'}`}
            >
              {saved ? '♥ Saved to watchlist' : '♡ Add to watchlist'}
            </button>
          </div>
          {altTitles?.romaji && altTitles.romaji !== title && (
            <p className="mt-1 text-sm text-zinc-400">{altTitles.romaji}</p>
          )}
          {altNames.length > 0 && (
            <p className="mt-1 text-xs text-zinc-500">Also known as {altNames.join(' · ')}</p>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(status)}`}>
              {statusLabel(status)}
            </span>
            {releaseYear ? (
              <span className="rounded-md border border-zinc-700/60 bg-zinc-900/60 px-2 py-0.5 text-[11px] text-zinc-300">
                {releaseYear}
              </span>
            ) : null}
            {format ? (
              <span className="rounded-md border border-zinc-700/60 bg-zinc-900/60 px-2 py-0.5 text-[11px] text-zinc-300">
                {format}
              </span>
            ) : null}
            {score ? (
              <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-400">
                ★ {(score / 10).toFixed(1)}
              </span>
            ) : null}
            {imported && (
              <span className="rounded-md border border-zinc-700/60 bg-zinc-900/60 px-2 py-0.5 text-[11px] text-zinc-300">
                {imported.episodeCount} episode{imported.episodeCount === 1 ? '' : 's'} available
              </span>
            )}
            {episodesPlanned ? (
              <span className="rounded-md border border-zinc-700/60 bg-zinc-900/60 px-2 py-0.5 text-[11px] text-zinc-500">
                {episodesPlanned} planned
              </span>
            ) : null}
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {genres.map((genre) => (
              <Link
                key={genre}
                to={`/genre/${genreSlug(genre)}`}
                className="rounded-full border border-zinc-800 bg-zinc-900/60 px-3 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-violet-500/50 hover:text-violet-200"
              >
                {genre}
              </Link>
            ))}
          </div>

          <div className="mt-4 max-w-3xl">
            <p
              className={`whitespace-pre-line text-sm leading-relaxed text-zinc-300 ${expanded ? '' : 'line-clamp-5'}`}
            >
              {description || 'No description available.'}
            </p>
            {description.length > 400 && (
              <button
                type="button"
                onClick={() => setExpanded((value) => !value)}
                className="mt-1 text-xs font-semibold text-violet-400 transition hover:text-violet-300"
              >
                {expanded ? 'Show less' : 'Read more'}
              </button>
            )}
          </div>
        </div>
      </div>

      {(() => {
        const catalogue = [...(data.catalogEpisodes ?? [])].sort(
          (a, b) => b.seasonNumber - a.seasonNumber || b.episodeNumber - a.episodeNumber,
        );
        const libraryEpisodes = imported?.episodes ?? [];
        const episodeCount = catalogue.length || libraryEpisodes.length;
        return (
          <div className="animate-fadein">
            <SectionHeading
              title="Episodes"
              action={<span className="text-xs text-zinc-500">{episodeCount} listed · newest first</span>}
            />
            {catalogue.length > 0 ? (
              <>
                <div className="grid gap-2 lg:grid-cols-2">
                  {catalogue.map((episode) => {
                    const libraryEpisode = libraryEpisodes.find(
                      (item) =>
                        item.seasonNumber === episode.seasonNumber &&
                        item.episodeNumber === episode.episodeNumber,
                    );
                    return libraryEpisode ? (
                      <EpisodeRow key={`library-${libraryEpisode.id}`} episode={libraryEpisode} />
                    ) : (
                      <CatalogEpisodeRow key={`catalog-${episode.externalId}`} episode={episode} />
                    );
                  })}
                </div>
                <p className="mt-3 text-[11px] text-zinc-500">
                  Episode names and numbers are catalogue information. A video player appears only when an authorised source is added.
                </p>
              </>
            ) : libraryEpisodes.length > 0 ? (
              <div className="grid gap-2 lg:grid-cols-2">
                {[...libraryEpisodes]
                  .sort((a, b) => b.seasonNumber - a.seasonNumber || b.episodeNumber - a.episodeNumber)
                  .map((episode) => <EpisodeRow key={episode.id} episode={episode} />)}
              </div>
            ) : (
              <EmptyState
                title="Episode list not available yet"
                message={imported
                  ? "No episodes are listed by the catalogue provider and none have been added in the admin library yet."
                  : "Episode metadata could not be found for this anime. An admin can still add episode details and authorised player sources."}
              >
                {!imported && (
                  <Link
                    to="/admin"
                    className="mt-4 rounded-lg border border-zinc-700 bg-zinc-900/60 px-4 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-violet-500/40"
                  >
                    Open admin dashboard
                  </Link>
                )}
              </EmptyState>
            )}
          </div>
        );
      })()}
    </div>
  );
}
