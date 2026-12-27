import { Link } from 'react-router-dom';
import type { AniListAnime } from '../lib/types';

/** Poster card for AniList-sourced anime. Links to the (stable) /anime/:slug page. */
export function AnimeCard({ anime, priority = false }: { anime: AniListAnime; priority?: boolean }) {
  return (
    <Link to={`/anime/${anime.slug}`} className="group block" title={anime.title}>
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-zinc-800/80 bg-zinc-900 shadow-sm transition duration-200 group-hover:-translate-y-1 group-hover:border-violet-500/40 group-hover:shadow-glow">
        {anime.poster ? (
          <img
            src={anime.poster}
            alt={anime.title}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-900 p-3 text-center text-xs text-zinc-500">
            {anime.title}
          </div>
        )}
        {typeof anime.averageScore === 'number' && anime.averageScore > 0 && (
          <span className="absolute left-2 top-2 rounded-md bg-zinc-950/80 px-1.5 py-0.5 text-[11px] font-semibold text-amber-400 backdrop-blur">
            {(anime.averageScore / 10).toFixed(1)}
          </span>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950 via-zinc-950/70 to-transparent p-2 pt-8">
          <p className="line-clamp-2 text-xs font-medium leading-snug text-zinc-100">{anime.title}</p>
          <p className="mt-0.5 flex items-center gap-1 text-[10px] text-zinc-400">
            {anime.releaseYear ? <span>{anime.releaseYear}</span> : null}
            {anime.releaseYear && anime.genres[0] ? <span aria-hidden>·</span> : null}
            {anime.genres[0] ? <span className="truncate">{anime.genres[0]}</span> : null}
          </p>
        </div>
      </div>
    </Link>
  );
}
