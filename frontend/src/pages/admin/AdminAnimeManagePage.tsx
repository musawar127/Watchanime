import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { ErrorState, EmptyState } from '../../components/States';
import { EPISODE_TYPE_LABELS, formatEpisodeNumber, statusLabel } from '../../lib/format';
import type { EpisodeSourceAdmin } from '../../lib/types';

const inputClass =
  'rounded-lg border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-sm text-zinc-200 placeholder-zinc-600 outline-none transition focus:border-violet-500/60';
const labelClass = 'mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-500';

function AddEpisodeForm({ animeId, onAdded }: { animeId: number; onAdded: () => void }) {
  const [seasonNumber, setSeasonNumber] = useState('1');
  const [episodeNumber, setEpisodeNumber] = useState('');
  const [episodeType, setEpisodeType] = useState('EPISODE');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.admin.addEpisode(animeId, {
        seasonNumber: Number(seasonNumber) || 1,
        episodeNumber: Number(episodeNumber),
        episodeType,
        title: title.trim() || undefined,
      });
      setEpisodeNumber('');
      setTitle('');
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the episode.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-4">
      <p className="text-sm font-semibold text-zinc-200">Add an episode</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div>
          <label htmlFor="ep-season" className={labelClass}>Season</label>
          <input id="ep-season" type="number" min={0} max={100} value={seasonNumber} onChange={(e) => setSeasonNumber(e.target.value)} className={inputClass + ' w-full'} required />
        </div>
        <div>
          <label htmlFor="ep-number" className={labelClass}>Episode #</label>
          <input id="ep-number" type="number" min={0} max={10000} step="0.5" value={episodeNumber} onChange={(e) => setEpisodeNumber(e.target.value)} className={inputClass + ' w-full'} required placeholder="e.g. 1" />
        </div>
        <div>
          <label htmlFor="ep-type" className={labelClass}>Type</label>
          <select id="ep-type" value={episodeType} onChange={(e) => setEpisodeType(e.target.value)} className={inputClass + ' w-full'}>
            {['EPISODE', 'OVA', 'SPECIAL', 'MOVIE'].map((type) => (
              <option key={type} value={type}>{EPISODE_TYPE_LABELS[type]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="ep-title" className={labelClass}>Title (optional)</label>
          <input id="ep-title" type="text" maxLength={300} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass + ' w-full'} placeholder="Episode title" />
        </div>
      </div>
      {error && <p className="mt-3 text-xs text-rose-300">{error}</p>}
      <button
        type="submit"
        disabled={busy || !episodeNumber}
        className="mt-4 rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
      >
        {busy ? 'Adding…' : 'Add episode'}
      </button>
      <p className="mt-3 text-[11px] text-zinc-600">
        Duplicate episodes (same anime + season + number + type) are rejected by the database — add another player source to an existing episode instead.
      </p>
    </form>
  );
}

function BulkEpisodeTools({ animeId, onAdded }: { animeId: number; onAdded: () => void }) {
  const [fromEpisode, setFromEpisode] = useState('1');
  const [toEpisode, setToEpisode] = useState('12');
  const [seasonNumber, setSeasonNumber] = useState('1');
  const [busy, setBusy] = useState<'catalogue' | 'range' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const importCatalogue = async () => {
    setBusy('catalogue');
    setMessage(null);
    setError(null);
    try {
      const result = await api.admin.importEpisodeCatalogue(animeId);
      if (result.total === 0) {
        setMessage('No episode catalogue was found for this anime. You can create episode placeholders by range below.');
      } else {
        const parts = [
          `${result.imported ?? 0} imported`,
          `${result.updated ?? 0} titles filled`,
          `${result.skipped} already existed`,
        ];
        setMessage(`Catalogue checked: ${parts.join(' · ')}.${result.truncated ? ' Only the first 250 entries were processed.' : ''}`);
        onAdded();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not import the episode catalogue.');
    } finally {
      setBusy(null);
    }
  };

  const addRange = async (event: FormEvent) => {
    event.preventDefault();
    setBusy('range');
    setMessage(null);
    setError(null);
    try {
      const result = await api.admin.bulkCreateEpisodes(animeId, {
        fromEpisode: Number(fromEpisode),
        toEpisode: Number(toEpisode),
        seasonNumber: Number(seasonNumber),
        episodeType: 'EPISODE',
      });
      setMessage(`Created ${result.created ?? 0} episodes; ${result.skipped} duplicates were skipped.`);
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the episode range.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-4">
      <h2 className="text-sm font-bold text-zinc-100">Bulk Episode Import</h2>
      <p className="mt-1 text-xs text-zinc-500">
        Import episode numbers and titles from available catalogue metadata, or create a numbered range. This does not add video links.
      </p>
      <button
        type="button"
        onClick={importCatalogue}
        disabled={busy !== null}
        className="mt-3 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3.5 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/20 disabled:opacity-60"
      >
        {busy === 'catalogue' ? 'Checking catalogue…' : 'Import available catalogue episodes'}
      </button>
      <div className="my-4 border-t border-zinc-800/70" />
      <form onSubmit={addRange} className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor="bulk-episode-from" className={labelClass}>From episode</label>
          <input id="bulk-episode-from" type="number" min={1} max={500} value={fromEpisode} onChange={(e) => setFromEpisode(e.target.value)} className={inputClass + ' w-full'} required />
        </div>
        <div>
          <label htmlFor="bulk-episode-to" className={labelClass}>To episode</label>
          <input id="bulk-episode-to" type="number" min={1} max={500} value={toEpisode} onChange={(e) => setToEpisode(e.target.value)} className={inputClass + ' w-full'} required />
        </div>
        <div>
          <label htmlFor="bulk-episode-season" className={labelClass}>Season</label>
          <input id="bulk-episode-season" type="number" min={0} max={100} value={seasonNumber} onChange={(e) => setSeasonNumber(e.target.value)} className={inputClass + ' w-full'} required />
        </div>
        <button type="submit" disabled={busy !== null || !fromEpisode || !toEpisode} className="rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
          {busy === 'range' ? 'Adding…' : 'Create range'}
        </button>
      </form>
      {message && <p className="mt-3 text-xs text-emerald-300">{message}</p>}
      {error && <p className="mt-3 text-xs text-rose-300">{error}</p>}
    </section>
  );
}



function LinkAniListForm({ animeId, currentLinkedId, onLinked }: { animeId: number; currentLinkedId: number | null; onLinked: () => void }) {
  const [value, setValue] = useState(currentLinkedId?.toString() ?? '');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const officialUrl = /^\\d+$/.test(value.trim()) && Number(value) > 0
    ? `https://anilist.co/anime/${Number(value)}`
    : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const result = await api.admin.linkAniList(animeId, Number(value), true);
      setValue(String(result.anime.anilistLinkedId ?? ''));
      setConfirmed(false);
      setMessage('AniList ID saved as an admin-confirmed link. Kitsu metadata and episodes were preserved.');
      onLinked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link AniList ID.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-4">
      <h2 className="text-sm font-bold text-zinc-100">Link AniList ID · Manual confirmation</h2>
      <p className="mt-1 text-xs text-zinc-400">
        AniList is blocking automated requests from this server. Open the official AniList page below, check that its anime title and release year match this Kitsu/manual entry, then confirm. This saves the ID only; it does not import or replace metadata.
      </p>
      <form onSubmit={submit} className="mt-3 space-y-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-full max-w-xs">
            <label htmlFor="link-anilist-id" className={labelClass}>AniList ID</label>
            <input id="link-anilist-id" type="number" min={1} max={10000000} step={1} value={value} onChange={(event) => { setValue(event.target.value); setConfirmed(false); }} required className={inputClass + ' w-full'} placeholder="e.g. 184694" />
          </div>
          {officialUrl && (
            <a href={officialUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-zinc-700 bg-zinc-900/60 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:border-sky-500/40">
              Open official AniList page ↗
            </a>
          )}
        </div>
        <label className="flex items-start gap-2 text-xs text-zinc-300">
          <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} className="mt-0.5 accent-sky-500" />
          <span>I checked the official AniList page and confirm its anime title and release year match this entry.</span>
        </label>
        <button type="submit" disabled={busy || !value.trim() || !confirmed} className="rounded-lg border border-sky-500/40 bg-sky-500/10 px-4 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/20 disabled:opacity-60">
          {busy ? 'Saving link…' : currentLinkedId ? 'Update AniList link' : 'Confirm & link ID'}
        </button>
      </form>
      {currentLinkedId !== null && <p className="mt-2 text-[11px] text-emerald-300">Currently linked: AniList #{currentLinkedId}</p>}
      {message && <p className="mt-2 text-[11px] text-emerald-300">{message}</p>}
      {error && <p className="mt-2 text-[11px] text-rose-300">{error}</p>}
      <p className="mt-2 text-[10px] text-amber-300/80">Manual confirmation is not an automated AniList verification. Check the ID carefully before saving.</p>
    </section>
  );
}

function MegaVidUrlPreview({ anilistId }: { anilistId: number | null }) {
  const [fromEpisode, setFromEpisode] = useState('1');
  const [toEpisode, setToEpisode] = useState('12');
  const [selectedEpisode, setSelectedEpisode] = useState(1);
  const [copied, setCopied] = useState(false);
  const validId = anilistId !== null && Number.isInteger(anilistId) && anilistId > 0;
  const from = Math.max(1, Math.min(500, Number(fromEpisode) || 1));
  const to = Math.max(from, Math.min(500, Number(toEpisode) || from));
  const urls = Array.from({ length: Math.min(to - from + 1, 100) }, (_, i) => ({
    episode: from + i,
    url: `https://megavid.buzz/ani/${anilistId ?? ''}/${from + i}/sub`,
  }));
  const previewUrl = `https://megavid.buzz/ani/${anilistId ?? ''}/${selectedEpisode}/sub`;

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(urls.map((item) => `Episode ${item.episode}: ${item.url}`).join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section className="rounded-xl border border-amber-500/20 bg-amber-500/[0.04] p-4">
      <h2 className="text-sm font-bold text-zinc-100">MegaVid URL Generator · Preview only</h2>
      <p className="mt-1 text-xs text-zinc-400">
        Builds the episode URL pattern from the AniList ID. It does not discover or verify episodes, save sources, or activate playback.
        Use only if you have permission from the provider to embed its content.
      </p>
      {!validId ? (
        <p className="mt-3 text-xs text-amber-300">Link a verified AniList ID above to enable this preview. This does not create or authorize a video source.</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:max-w-sm">
            <div>
              <label htmlFor="megavid-from" className={labelClass}>From episode</label>
              <input id="megavid-from" type="number" min={1} max={500} value={fromEpisode} onChange={(e) => setFromEpisode(e.target.value)} className={inputClass + ' w-full'} />
            </div>
            <div>
              <label htmlFor="megavid-to" className={labelClass}>To episode</label>
              <input id="megavid-to" type="number" min={1} max={500} value={toEpisode} onChange={(e) => setToEpisode(e.target.value)} className={inputClass + ' w-full'} />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={copyAll} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-200">
              {copied ? 'Copied' : 'Copy generated URLs'}
            </button>
            <span className="text-[11px] text-zinc-500">{urls.length} URL pattern(s) generated · max 100 per batch</span>
          </div>
          <div className="mt-3 max-h-40 space-y-1 overflow-auto rounded-lg border border-zinc-800 bg-zinc-950/70 p-2">
            {urls.map((item) => (
              <button key={item.episode} type="button" onClick={() => setSelectedEpisode(item.episode)} className={`block w-full truncate rounded px-2 py-1 text-left text-[11px] ${selectedEpisode === item.episode ? 'bg-violet-500/15 text-violet-200' : 'text-zinc-400 hover:bg-zinc-900'}`}>
                Episode {item.episode} · {item.url}
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-zinc-300">Test episode {selectedEpisode}</p>
            <a href={previewUrl} target="_blank" rel="noreferrer" className="text-[11px] text-violet-300 underline">Open provider page</a>
          </div>
          <div className="mt-2 aspect-video overflow-hidden rounded-lg border border-zinc-800 bg-black">
            <iframe key={previewUrl} src={previewUrl} title={`MegaVid episode ${selectedEpisode} preview`} className="h-full w-full" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
          <p className="mt-2 text-[10px] text-zinc-600">
            A generated URL is only a guess based on the sample URL you supplied. Some episode numbers may not exist or may refuse iframe playback. No player source is added to Watchanime.
          </p>
        </>
      )}
    </section>
  );
}

function SourceRow({ source, onMutate }: { source: EpisodeSourceAdmin; onMutate: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onMutate();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 ${source.isActive ? 'border-zinc-800 bg-zinc-900/50' : 'border-zinc-800/50 bg-zinc-950/60 opacity-70'}`}>
      <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${source.isActive ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-700/30 text-zinc-500'}`}>
        {source.isActive ? 'ACTIVE' : 'OFF'}
      </span>
      <span className="text-xs font-semibold text-zinc-200">{source.providerName}</span>
      <span className="min-w-0 flex-1 truncate text-[11px] text-zinc-500">{source.embedUrl}</span>
      <button
        type="button"
        disabled={busy}
        onClick={() => act(() => api.admin.setSourceActive(source.id, !source.isActive))}
        className="rounded border border-zinc-700 bg-zinc-900/60 px-2 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-amber-600/50 hover:text-amber-300 disabled:opacity-50"
      >
        {source.isActive ? 'Deactivate' : 'Activate'}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => act(() => api.admin.deleteSource(source.id))}
        className="rounded border border-rose-900/50 bg-rose-950/20 px-2 py-1 text-[10px] font-semibold text-rose-300 transition hover:bg-rose-950/40 disabled:opacity-50"
      >
        Remove
      </button>
      {error && <p className="w-full text-[11px] text-rose-300">{error}</p>}
    </div>
  );
}

function EpisodeBlock({
  episode,
  onMutate,
  allowedHint,
}: {
  episode: {
    id: number;
    episodeNumber: number;
    seasonNumber: number;
    episodeType: string;
    title: string;
    sources: EpisodeSourceAdmin[];
  };
  onMutate: () => void;
  allowedHint: string;
}) {
  const [providerName, setProviderName] = useState('');
  const [embedUrl, setEmbedUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const addSource = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.admin.addSource(episode.id, providerName.trim(), embedUrl.trim());
      setProviderName('');
      setEmbedUrl('');
      onMutate();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the source.');
    } finally {
      setBusy(false);
    }
  };

  const deleteEpisode = async () => {
    setBusy(true);
    try {
      await api.admin.deleteEpisode(episode.id);
      onMutate();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the episode.');
    } finally {
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div className="rounded-xl border border-zinc-800/60 bg-zinc-950/30 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md border border-zinc-700/60 bg-zinc-900 px-2 py-1 text-xs font-bold text-violet-300">
          E{formatEpisodeNumber(episode.episodeNumber)}
        </span>
        <span className="text-[11px] text-zinc-500">
          Season {episode.seasonNumber} · {EPISODE_TYPE_LABELS[episode.episodeType] ?? episode.episodeType}
        </span>
        {episode.title && <span className="truncate text-sm font-medium text-zinc-200">{episode.title}</span>}
        <span className="ml-auto text-[11px] text-zinc-500">{episode.sources.length} source{episode.sources.length === 1 ? '' : 's'}</span>
        <Link to={`/watch/${episode.id}`} className="rounded border border-zinc-700 bg-zinc-900/60 px-2 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-violet-500/40">
          Public page ↗
        </Link>
        {confirmDelete ? (
          <span className="flex items-center gap-1">
            <button type="button" onClick={deleteEpisode} disabled={busy} className="rounded border border-rose-900/50 bg-rose-950/30 px-2 py-1 text-[10px] font-semibold text-rose-300">
              Confirm delete
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className="rounded border border-zinc-700 px-2 py-1 text-[10px] font-semibold text-zinc-400">
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirmDelete(true)} className="rounded border border-zinc-700 px-2 py-1 text-[10px] font-semibold text-zinc-400 transition hover:border-rose-800/60 hover:text-rose-300">
            Delete
          </button>
        )}
      </div>

      <div className="mt-3 space-y-1.5">
        {episode.sources.length > 0 ? (
          episode.sources.map((source) => <SourceRow key={source.id} source={source} onMutate={onMutate} />)
        ) : (
          <p className="rounded-lg border border-dashed border-zinc-800/60 px-3 py-2 text-[11px] text-zinc-600">
            No sources yet — add one below so this episode becomes watchable.
          </p>
        )}
      </div>

      <form onSubmit={addSource} className="mt-3 flex flex-wrap items-end gap-2">
        <div className="w-36">
          <label className={labelClass}>Provider</label>
          <input value={providerName} onChange={(e) => setProviderName(e.target.value)} required maxLength={40} className={inputClass + ' w-full'} placeholder="e.g. YouTube" />
        </div>
        <div className="min-w-0 flex-1">
          <label className={labelClass}>Authorized embed URL (https)</label>
          <input value={embedUrl} onChange={(e) => setEmbedUrl(e.target.value)} required maxLength={2048} className={inputClass + ' w-full'} placeholder="https://www.youtube.com/embed/…" />
        </div>
        <button type="submit" disabled={busy} className="rounded-lg border border-violet-500/50 bg-violet-500/10 px-4 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-60">
          {busy ? 'Adding…' : 'Add source'}
        </button>
      </form>
      {error && <p className="mt-2 text-[11px] text-rose-300">{error}</p>}
      <p className="mt-2 text-[10px] text-zinc-600">Allowed hosts: {allowedHint}</p>
    </div>
  );
}

export default function AdminAnimeManagePage() {
  const { id } = useParams<{ id: string }>();
  const animeId = Number(id);
  const state = useApi(() => api.admin.getAnime(animeId), [animeId]);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  if (state.loading) {
    return (
      <div className="space-y-3">
        <div className="h-20 animate-pulse rounded-xl bg-zinc-900/60" />
        <div className="h-40 animate-pulse rounded-xl bg-zinc-900/60" />
      </div>
    );
  }

  if (state.error) {
    return <ErrorState message={state.error} onRetry={state.refetch} />;
  }

  const { anime, episodes } = state.data ?? { anime: null, episodes: [] };
  if (!anime) return null;

  const refresh = async () => {
    setRefreshing(true);
    setNotice(null);
    try {
      await api.admin.refreshAnime(anime.id);
      setNotice('Metadata refreshed from AniList.');
      state.refetch();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Refresh failed.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-4 rounded-xl border border-zinc-800/60 bg-zinc-900/40 p-5">
        <div className="hidden w-20 shrink-0 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900 sm:block">
          {anime.poster ? <img src={anime.poster} alt="" aria-hidden className="aspect-[2/3] w-full object-cover" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold tracking-tight text-zinc-100">{anime.title}</h1>
          <p className="mt-1 text-xs text-zinc-500">
            /anime/{anime.slug} · {anime.metadataSource === 'manual' ? 'Manual metadata' : anime.metadataSource === 'kitsu' ? `Kitsu #${Math.abs(anime.anilistId)}` : `AniList #${anime.anilistId}`}{anime.anilistLinkedId ? ` · AniList linked #${anime.anilistLinkedId}` : ''} · {statusLabel(anime.status)}
            {anime.releaseYear ? ` · ${anime.releaseYear}` : ''} · {anime.genres.join(', ') || 'no genres'}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to={`/anime/${anime.slug}`} className="rounded-lg border border-zinc-700 bg-zinc-900/60 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-violet-500/40">
              View public page ↗
            </Link>
            {anime.metadataSource !== 'manual' && (
              <button type="button" onClick={refresh} disabled={refreshing} className="rounded-lg border border-zinc-700 bg-zinc-900/60 px-3.5 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-violet-500/40 disabled:opacity-60">
                {refreshing ? 'Refreshing…' : 'Refresh metadata'}
              </button>
            )}
          </div>
        </div>
      </div>

      {notice && (
        <p className="rounded-lg border border-zinc-700/60 bg-zinc-900/60 px-3.5 py-2.5 text-xs text-zinc-300">{notice}</p>
      )}

      <AddEpisodeForm animeId={anime.id} onAdded={state.refetch} />
      <BulkEpisodeTools animeId={anime.id} onAdded={state.refetch} />
      {anime.metadataSource !== 'anilist' && <LinkAniListForm animeId={anime.id} currentLinkedId={anime.anilistLinkedId} onLinked={state.refetch} />}
      <MegaVidUrlPreview anilistId={anime.anilistLinkedId ?? (anime.metadataSource === 'anilist' ? anime.anilistId : null)} />

      <div>
        <div className="mb-3 flex items-end justify-between gap-3">
          <h2 className="text-base font-bold text-zinc-100">Episodes ({episodes.length})</h2>
          <span className="text-[11px] text-zinc-600">Embed URLs must pass the host allowlist</span>
        </div>
        {episodes.length > 0 ? (
          <div className="space-y-3">
            {episodes.map((episode) => (
              <EpisodeBlock
                key={episode.id}
                episode={episode}
                onMutate={state.refetch}
                allowedHint="youtube.com · player.vimeo.com · dailymotion.com (see EMBED_ALLOWED_HOSTS)"
              />
            ))}
          </div>
        ) : (
          <EmptyState title="No episodes yet" message="Add the first episode above — then attach authorized player sources to it." />
        )}
      </div>
    </div>
  );
}
