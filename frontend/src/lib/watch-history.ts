export interface WatchHistoryItem {
  episodeId: number;
  animeSlug: string;
  animeTitle: string;
  animePoster: string;
  episodeNumber: number;
  episodeTitle: string;
  watchedAt: number;
}

const STORAGE_KEY = 'watchanime:watch-history:v1';
const MAX_ITEMS = 24;

export function getWatchHistory(): WatchHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is WatchHistoryItem =>
      !!item &&
      typeof item.episodeId === 'number' &&
      typeof item.animeSlug === 'string' &&
      typeof item.animeTitle === 'string' &&
      typeof item.episodeNumber === 'number' &&
      typeof item.watchedAt === 'number',
    );
  } catch {
    return [];
  }
}

export function recordWatchHistory(item: Omit<WatchHistoryItem, 'watchedAt'>): void {
  if (typeof window === 'undefined') return;
  const next: WatchHistoryItem = { ...item, watchedAt: Date.now() };
  const history = getWatchHistory().filter((entry) => entry.episodeId !== item.episodeId);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([next, ...history].slice(0, MAX_ITEMS)));
  } catch {
    // Private browsing or storage limits should never prevent episode playback.
  }
}
