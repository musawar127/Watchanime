import { Link } from 'react-router-dom';
import { api } from '../api/client';
import { useApi } from '../hooks/useApi';
import { useSeo } from '../hooks/useSeo';
import { EmptyState, ErrorState, SectionHeading } from '../components/States';
import type { AiringScheduleItem } from '../lib/types';

function dayLabel(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(timestamp * 1000));
}

function timeLabel(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(timestamp * 1000));
}

function countdown(timestamp: number): string {
  const minutes = Math.max(0, Math.floor((timestamp * 1000 - Date.now()) / 60_000));
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours < 24) return remaining ? `in ${hours}h ${remaining}m` : `in ${hours}h`;
  const days = Math.floor(hours / 24);
  return `in ${days} day${days === 1 ? '' : 's'}`;
}

function ScheduleCard({ item }: { item: AiringScheduleItem }) {
  return (
    <Link to={`/anime/${item.slug}`} className="group flex min-w-0 items-center gap-3 rounded-xl border border-zinc-800/70 bg-zinc-900/50 p-3 transition hover:border-violet-500/50">
      <div className="h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-800">
        {item.poster ? <img src={item.poster} alt={item.title} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" /> : null}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 text-sm font-semibold text-zinc-100 group-hover:text-violet-300">{item.title}</h3>
        <p className="mt-1 text-xs font-medium text-violet-300">Episode {item.episode}</p>
        <p className="mt-1 text-xs text-zinc-500">{timeLabel(item.airingAt)}</p>
      </div>
      <span className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-950/70 px-2 py-1.5 text-[10px] font-semibold text-zinc-300">{countdown(item.airingAt)}</span>
    </Link>
  );
}

export default function AiringSchedulePage() {
  const state = useApi(() => api.airingSchedule(), []);
  useSeo({ title: 'Anime Airing Schedule', description: 'Upcoming anime episodes and release times for the next seven days.', noIndex: false });

  const items = [...(state.data?.items ?? [])].sort((a, b) => a.airingAt - b.airingAt);
  const groups = items.reduce<Record<string, AiringScheduleItem[]>>((acc, item) => {
    const key = new Date(item.airingAt * 1000).toLocaleDateString();
    (acc[key] ??= []).push(item);
    return acc;
  }, {});

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-7">
        <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">Release tracker</p>
        <h1 className="mt-1 text-2xl font-extrabold text-zinc-50 sm:text-3xl">Anime Airing Schedule</h1>
        <p className="mt-2 text-sm text-zinc-500">Upcoming episodes for the next 7 days · times shown in your local timezone.</p>
      </div>

      {state.loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-zinc-900/70" />)}
        </div>
      ) : state.error ? (
        <ErrorState message={state.error} onRetry={state.refetch} />
      ) : items.length === 0 ? (
        <EmptyState title="No upcoming episodes found" message="The schedule provider has no airing entries in this time window. Try again later." />
      ) : (
        <div className="space-y-8">
          {Object.entries(groups).map(([key, dayItems]) => (
            <section key={key}>
              <SectionHeading title={dayLabel(dayItems[0].airingAt)} action={<span className="text-xs text-zinc-500">{dayItems.length} episodes</span>} />
              <div className="grid gap-3 md:grid-cols-2">
                {dayItems.map((item) => <ScheduleCard key={`${item.anilistId}-${item.episode}`} item={item} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
