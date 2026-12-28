import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSeo } from '../hooks/useSeo';
import { getWatchlist, removeFromWatchlist, type WatchlistItem } from '../lib/watchlist';

export default function WatchlistPage() {
  const [items, setItems] = useState<WatchlistItem[]>([]);

  useSeo({ title: 'My Watchlist', description: 'Your saved anime on Watchanime.', noIndex: true });

  useEffect(() => {
    setItems(getWatchlist());
  }, []);

  const remove = (slug: string) => {
    removeFromWatchlist(slug);
    setItems((current) => current.filter((item) => item.slug !== slug));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">Your collection</p>
          <h1 className="mt-1 text-2xl font-extrabold text-zinc-50">My Watchlist</h1>
          <p className="mt-1 text-sm text-zinc-500">{items.length} saved anime</p>
        </div>
        <Link to="/" className="rounded-lg border border-zinc-700 px-4 py-2 text-xs font-semibold text-zinc-300 transition hover:border-violet-500/50">
          Discover anime
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-16 text-center">
          <div className="text-3xl">♡</div>
          <h2 className="mt-3 text-lg font-bold text-zinc-100">Your watchlist is empty</h2>
          <p className="mt-1 text-sm text-zinc-500">Save anime from its details page and it will appear here.</p>
          <Link to="/" className="mt-5 inline-flex rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500">
            Browse anime
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {items.map((item) => (
            <article key={item.slug} className="group overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/50">
              <Link to={`/anime/${item.slug}`} className="block">
                <div className="aspect-[2/3] overflow-hidden bg-zinc-800">
                  {item.poster ? <img src={item.poster} alt={item.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" /> : null}
                </div>
                <div className="p-3">
                  <h2 className="line-clamp-2 text-sm font-semibold text-zinc-100 group-hover:text-violet-300">{item.title}</h2>
                  {item.year ? <p className="mt-1 text-xs text-zinc-500">{item.year}</p> : null}
                </div>
              </Link>
              <div className="px-3 pb-3">
                <button type="button" onClick={() => remove(item.slug)} className="w-full rounded-lg border border-zinc-700 px-3 py-2 text-xs font-semibold text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-300">
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
