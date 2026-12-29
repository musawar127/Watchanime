import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useSeo } from '../hooks/useSeo';
import { AnimeCard } from '../components/AnimeCard';
import { AnimeGridSkeleton, EpisodeListSkeleton, HeroSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorState, SectionHeading } from '../components/States';
import { ANILIST_GENRES, genreSlug } from '../lib/genres';
import { formatEpisodeNumber, statusBadgeClass, statusLabel, truncate } from '../lib/format';
import type { AniListAnime, EpisodeFeedItem } from '../lib/types';
import { getWatchHistory, type WatchHistoryItem } from '../lib/watch-history';

function Hero({ anime }: { anime: AniListAnime }) {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-zinc-800/60">
      <img
        src={anime.banner || anime.poster}
        alt=""
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover opacity-30"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/90 to-zinc-950/40" />
      <div className="relative z-10 max-w-2xl p-6 sm:p-10">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-violet-400">
          <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400" />
          Trending now
        </p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-zinc-50 sm:text-4xl">
          {anime.title}
        </h1>
        <p className="mt-3 line-clamp-3 max-w-xl text-sm leading-relaxed text-zinc-300">
          {truncate(anime.description, 240) || 'No description available yet.'}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {anime.releaseYear ? (
            <span className="rounded-md border border-zinc-700/60 bg-zinc-900/60 px-2 py-0.5 text-[11px] text-zinc-300">
              {anime.releaseYear}
            </span>
          ) : null}
          <span className={`rounded-md border px-2 py-0.5 text-[11px] ${statusBadgeClass(anime.status)}`}>
            {statusLabel(anime.status)}
          </span>
          {anime.genres.slice(0, 2).map((genre) => (
            <Link
              key={genre}
              to={`/genre/${genreSlug(genre)}`}
              className="rounded-md border border-zinc-700/60 bg-zinc-900/60 px-2 py-0.5 text-[11px] text-zinc-300 transition hover:border-violet-500/40"
            >
              {genre}
            </Link>
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to={`/anime/${anime.slug}`}
            className="rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-glow transition hover:opacity-90"
          >
            View details
          </Link>
          <a
            href="#trending"
            className="rounded-lg border border-zinc-700 bg-zinc-900/60 px-5 py-2.5 text-sm font-semibold text-zinc-200 backdrop-blur transition hover:border-zinc-500"
          >
            Browse trending
          </a>
        </div>
      </div>
    </section>
  );
}

function LatestEpisodeCard({ item }: { item: EpisodeFeedItem }) {
  return (
    <Link
      to={`/watch/${item.episodeId}`}
      className="group flex gap-3 rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-3 transition hover:border-violet-500/40"
    >
      <div className="h-[105px] w-[74px] shrink-0 overflow-hidden rounded-lg bg-zinc-800">
        {item.animePoster ? (
          <img
            src={item.animePoster}
            alt={item.animeTitle}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="grid h-full w-full place-items-center p-1 text-center text-[10px] text-zinc-500">
            {item.animeTitle}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm font-semibold text-zinc-100 group-hover:text-violet-300">
          {item.animeTitle}
        </p>
        <p className="mt-1 text-xs font-medium text-violet-400">
          Episode {formatEpisodeNumber(item.episodeNumber)}
        </p>
        <p className="mt-1 text-[11px] text-zinc-500">
          {item.episodeType !== 'EPISODE' ? `${item.episodeType} · ` : ''}Season {item.seasonNumber}
        </p>
        <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400">
          <svg viewBox="0 0 24 24" className="h-3 w-3 fill-violet-400">
            <path d="M8 5.5v13l11-6.5z" />
          </svg>
          Watch now
        </span>
      </div>
    </Link>
  );
}

export default function HomePage() {
  useSeo({
    description: 'Discover trending anime, the latest library episodes and the most popular series — all in one place.',
    canonicalPath: '/',
  });

  const trending = useApi(() => api.trending(), []);
  const popular = useApi(() => api.popular(), []);
  const latest = useApi(() => api.latestEpisodes(), []);
  const quote = useApi(() => api.extras.quote(), []);
  const communityImage = useApi(() => api.extras.image('nekosbest'), []);
  const animeNews = useApi(() => api.extras.news(), []);
  const ghibli = useApi(() => api.extras.ghibliFilms(), []);
  const [watchHistory, setWatchHistory] = useState<WatchHistoryItem[]>([]);

  useEffect(() => {
    setWatchHistory(getWatchHistory());
  }, []);

  const hero = trending.data?.anime[0];
  const trendingRest = trending.data?.anime.slice(1) ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
      <div className="animate-fadein">
        {trending.loading ? (
          <HeroSkeleton />
        ) : hero ? (
          <Hero anime={hero} />
        ) : trending.error ? (
          <ErrorState message={trending.error} onRetry={trending.refetch} />
        ) : (
          <EmptyState title="No trending anime available" message="AniList could not be reached or returned no data." />
        )}
      </div>

      <div id="trending">
        <SectionHeading title="Trending anime" />
        {trending.loading ? (
          <AnimeGridSkeleton count={11} />
        ) : trendingRest.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {trendingRest.map((anime) => (
              <AnimeCard key={anime.anilistId} anime={anime} />
            ))}
          </div>
        ) : (
          !trending.error && (
            <EmptyState title="No trending anime" message="Check back in a few minutes." />
          )
        )}
      </div>

      {watchHistory.length > 0 && (
        <section className="mb-7">
          <SectionHeading title="Continue watching" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {watchHistory.slice(0, 6).map((item) => (
              <Link
                key={item.episodeId}
                to={`/watch/${item.episodeId}`}
                className="group flex items-center gap-3 rounded-xl border border-zinc-800/70 bg-zinc-900/50 p-3 transition hover:border-violet-500/40"
              >
                <div className="h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
                  {item.animePoster ? <img src={item.animePoster} alt={item.animeTitle} className="h-full w-full object-cover" loading="lazy" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold text-zinc-100 group-hover:text-violet-300">{item.animeTitle}</p>
                  <p className="mt-1 text-xs text-violet-400">Episode {formatEpisodeNumber(item.episodeNumber)}</p>
                  {item.episodeTitle ? <p className="mt-1 truncate text-[11px] text-zinc-500">{item.episodeTitle}</p> : null}
                  <p className="mt-2 text-[11px] font-semibold text-zinc-400">Resume episode →</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <SectionHeading title="Latest episodes" />
      {latest.loading ? (
        <EpisodeListSkeleton />
      ) : latest.error ? (
        <ErrorState message={latest.error} onRetry={latest.refetch} />
      ) : (latest.data?.episodes.length ?? 0) > 0 ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {latest.data?.episodes.map((item) => (
            <LatestEpisodeCard key={item.episodeId} item={item} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No episodes in the library yet"
          message="Episodes appear here as soon as an admin imports anime and adds episodes with authorized player sources."
        />
      )}

      <SectionHeading title="Popular anime" />
      {popular.loading ? (
        <AnimeGridSkeleton />
      ) : popular.error ? (
        <ErrorState message={popular.error} onRetry={popular.refetch} />
      ) : (popular.data?.anime.length ?? 0) > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {popular.data?.anime.map((anime) => (
            <AnimeCard key={`popular-${anime.anilistId}`} anime={anime} />
          ))}
        </div>
      ) : (
        <EmptyState title="No popular anime available" />
      )}

      <SectionHeading title="Anime community" />
      <section className="mb-8 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="overflow-hidden rounded-2xl border border-zinc-800/70 bg-zinc-900/50">
          <div className="border-b border-zinc-800/70 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">Quote of the moment</p>
          </div>
          <div className="p-5">
            {quote.loading ? (
              <p className="text-sm text-zinc-500">Loading an anime quote…</p>
            ) : quote.data ? (
              <>
                <blockquote className="text-base font-medium leading-relaxed text-zinc-100">“{quote.data.quote.quote}”</blockquote>
                <p className="mt-4 text-xs text-zinc-400">{quote.data.quote.character} · {quote.data.quote.anime}</p>
                <a href={quote.data.attribution} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[11px] text-violet-400 hover:text-violet-300">Source: Animechan ↗</a>
              </>
            ) : (
              <p className="text-sm text-zinc-500">Anime quotes are temporarily unavailable.</p>
            )}
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl border border-zinc-800/70 bg-zinc-900/50">
          <div className="border-b border-zinc-800/70 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">Community art</p>
          </div>
          {communityImage.data ? (
            <img src={communityImage.data.image.url} alt="SFW anime community artwork" loading="lazy" className="h-56 w-full object-cover" />
          ) : (
            <div className="grid h-56 place-items-center text-sm text-zinc-500">{communityImage.loading ? 'Loading artwork…' : 'Artwork is temporarily unavailable.'}</div>
          )}
          <div className="flex items-center justify-between px-4 py-3 text-[11px] text-zinc-500">
            <span>Safe-for-work artwork</span>
            <button type="button" onClick={communityImage.refetch} className="font-semibold text-violet-400 hover:text-violet-300">Refresh image</button>
          </div>
        </div>
      </section>

      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-zinc-100 sm:text-xl">Anime news</h2>
          <span className="text-[11px] text-zinc-500">Anime News Network</span>
        </div>
        {animeNews.data?.items.length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {animeNews.data.items.slice(0, 6).map((item) => (
              <a key={item.url} href={item.url} target="_blank" rel="noreferrer" className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-3 transition hover:border-violet-500/40">
                <p className="line-clamp-2 text-sm font-medium text-zinc-200">{item.title}</p>
                {item.publishedAt ? <p className="mt-2 text-[11px] text-zinc-500">{item.publishedAt}</p> : null}
              </a>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-4 text-sm text-zinc-500">{animeNews.loading ? 'Loading anime news…' : 'Anime news is temporarily unavailable.'}</p>
        )}
      </section>

      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-zinc-100 sm:text-xl">Studio Ghibli collection</h2>
          <span className="text-[11px] text-zinc-500">Studio Ghibli API</span>
        </div>
        {ghibli.data?.films.length ? (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {ghibli.data.films.slice(0, 10).map((film) => (
              <article key={film.id} className="w-40 shrink-0 overflow-hidden rounded-xl border border-zinc-800/70 bg-zinc-900/50">
                {film.image ? <img src={film.image} alt="" loading="lazy" className="h-28 w-full object-cover" /> : <div className="h-28 bg-zinc-800" />}
                <div className="p-3">
                  <p className="line-clamp-2 text-xs font-semibold text-zinc-100">{film.title}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">{film.releaseDate || 'Release date unavailable'}</p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-4 text-sm text-zinc-500">{ghibli.loading ? 'Loading Studio Ghibli films…' : 'Studio Ghibli catalogue is temporarily unavailable.'}</p>
        )}
      </section>

      <SectionHeading title="Browse by genre" />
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
  );
}
