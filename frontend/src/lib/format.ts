export function formatEpisodeNumber(episodeNumber: number): string {
  return Number.isInteger(episodeNumber) ? String(episodeNumber) : episodeNumber.toFixed(1);
}

export function truncate(text: string, maxLength = 160): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 1).trimEnd() + '…';
}

export const STATUS_LABELS: Record<string, string> = {
  RELEASING: 'Airing',
  FINISHED: 'Finished',
  NOT_YET_RELEASED: 'Upcoming',
  CANCELLED: 'Cancelled',
  HIATUS: 'Hiatus',
};

export const STATUS_BADGE_CLASSES: Record<string, string> = {
  RELEASING: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
  FINISHED: 'border-sky-500/30 bg-sky-500/10 text-sky-400',
  NOT_YET_RELEASED: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-400',
  CANCELLED: 'border-rose-500/30 bg-rose-500/10 text-rose-400',
  HIATUS: 'border-amber-500/30 bg-amber-500/10 text-amber-400',
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

export function statusBadgeClass(status: string): string {
  return STATUS_BADGE_CLASSES[status] ?? 'border-zinc-500/30 bg-zinc-500/10 text-zinc-400';
}

export const EPISODE_TYPE_LABELS: Record<string, string> = {
  EPISODE: 'Episode',
  OVA: 'OVA',
  SPECIAL: 'Special',
  MOVIE: 'Movie',
};
