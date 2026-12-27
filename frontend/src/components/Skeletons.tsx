/** Loading skeletons — shown for every asynchronous section. */

export function AnimeCardSkeleton() {
  return <div className="aspect-[2/3] animate-pulse rounded-xl border border-zinc-800/60 bg-zinc-900/70" />;
}

export function AnimeGridSkeleton({ count = 12 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
      {Array.from({ length: count }, (_, index) => (
        <AnimeCardSkeleton key={index} />
      ))}
    </div>
  );
}

export function EpisodeRowSkeleton() {
  return (
    <div className="flex gap-3 rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-3">
      <div className="h-[105px] w-[74px] shrink-0 animate-pulse rounded-lg bg-zinc-800" />
      <div className="w-full space-y-2 py-1">
        <div className="h-4 w-3/4 animate-pulse rounded bg-zinc-800" />
        <div className="h-3 w-1/3 animate-pulse rounded bg-zinc-800" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-zinc-800" />
      </div>
    </div>
  );
}

export function EpisodeListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, index) => (
        <EpisodeRowSkeleton key={index} />
      ))}
    </div>
  );
}

export function HeroSkeleton() {
  return (
    <div className="relative h-56 animate-pulse overflow-hidden rounded-2xl border border-zinc-800/60 bg-zinc-900/60 sm:h-72" />
  );
}

export function PageSpinner() {
  return (
    <div className="flex items-center justify-center py-24" role="status" aria-label="Loading">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-zinc-800 border-t-violet-500" />
    </div>
  );
}
