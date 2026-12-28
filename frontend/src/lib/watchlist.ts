export interface WatchlistItem {
  slug: string;
  title: string;
  poster: string;
  banner: string;
  year: number | null;
  addedAt: number;
}

const STORAGE_KEY = 'watchanime:watchlist:v1';

export function getWatchlist(): WatchlistItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is WatchlistItem =>
      !!item && typeof item.slug === 'string' && typeof item.title === 'string' &&
      typeof item.poster === 'string' && typeof item.addedAt === 'number',
    );
  } catch {
    return [];
  }
}

export function isInWatchlist(slug: string): boolean {
  return getWatchlist().some((item) => item.slug === slug);
}

export function toggleWatchlist(item: Omit<WatchlistItem, 'addedAt'>): boolean {
  if (typeof window === 'undefined') return false;
  const current = getWatchlist();
  const exists = current.some((entry) => entry.slug === item.slug);
  const next = exists
    ? current.filter((entry) => entry.slug !== item.slug)
    : [{ ...item, addedAt: Date.now() }, ...current].slice(0, 200);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return exists;
  }
  return !exists;
}

export function removeFromWatchlist(slug: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(getWatchlist().filter((item) => item.slug !== slug)));
  } catch {
    // Keep the page usable if browser storage is unavailable.
  }
}
