import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import { useApi } from '../../hooks/useApi';
import { AnimeCard } from '../../components/AnimeCard';
import { AnimeGridSkeleton, PageSpinner } from '../../components/Skeletons';
import { EmptyState, ErrorState, SectionHeading } from '../../components/States';
import { statusLabel } from '../../lib/format';
import type { AniListAnime, AnimeRecord, AnimeStatus } from '../../lib/types';

type ImportStatus = { state: 'idle' | 'importing' | 'imported' | 'exists' | 'error'; message?: string };

function ImportCard({ anime }: { anime: AniListAnime }) {
  const [status, setStatus] = useState<ImportStatus>({ state: 'idle' });

  const runImport = async () => {
    setStatus({ state: 'importing' });
    try {
      const result = await api.admin.importAnime(anime.anilistId);
      const catalogue = await api.admin.importEpisodeCatalogue(result.anime.id);
      const summary = ` · ${catalogue.imported} episodes added${catalogue.updated ? `, ${catalogue.updated} titles filled` : ''}${catalogue.skipped ? `, ${catalogue.skipped} duplicates skipped` : ''}`;
      setStatus(result.alreadyImported
        ? { state: 'exists', message: `Already in library${summary}` }
        : { state: 'imported', message: `Anime imported${summary}` });
    } catch (error) {
      setStatus({
        state: 'error',
        message: error instanceof Error ? error.message : 'Import failed',
      });
    }
  };

  return (
    <div>
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
        {anime.anilistId < 0 ? 'Kitsu catalogue' : 'AniList catalogue'}
      </p>
      <AnimeCard anime={anime} />
      <button
        type="button"
        onClick={runImport}
        disabled={status.state === 'importing' || status.state === 'imported' || status.state === 'exists'}
        className={`mt-2 w-full rounded-lg px-3 py-2 text-xs font-semibold transition ${
          status.state === 'imported'
            ? 'border border-emerald-700/50 bg-emerald-900/30 text-emerald-300'
            : status.state === 'exists'
              ? 'border border-zinc-700 bg-zinc-900/60 text-zinc-500'
              : status.state === 'error'
                ? 'border border-rose-700/50 bg-rose-900/20 text-rose-300'
                : 'bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white hover:opacity-90'
        }`}
      >
        {status.state === 'importing'
          ? 'Importing…'
          : status.state === 'imported'
            ? status.message
            : status.state === 'exists'
              ? status.message
              : status.state === 'error'
                ? `Retry — ${status.message}`
                : 'Import to library'}
      </button>
      <p className="mt-1 text-center text-[10px] text-zinc-600">
        {anime.releaseYear ?? ''} {anime.releaseYear ? '·' : ''} {statusLabel(anime.status)}
      </p>
    </div>
  );
}

function ManualAnimeForm() {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [poster, setPoster] = useState('');
  const [banner, setBanner] = useState('');
  const [genres, setGenres] = useState('');
  const [releaseYear, setReleaseYear] = useState('');
  const [status, setStatus] = useState<AnimeStatus>('RELEASING');
  const [initialEpisodes, setInitialEpisodes] = useState('0');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<AnimeRecord | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setCreated(null);
    try {
      const result = await api.admin.createManualAnime({
        title: title.trim(),
        description: description.trim(),
        poster: poster.trim(),
        banner: banner.trim(),
        genres: genres.split(',').map((value) => value.trim()).filter(Boolean),
        releaseYear: releaseYear ? Number(releaseYear) : null,
        status,
        initialEpisodes: Number(initialEpisodes) || 0,
      });
      setCreated(result.anime);
      setTitle('');
      setDescription('');
      setPoster('');
      setBanner('');
      setGenres('');
      setReleaseYear('');
      setInitialEpisodes('0');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add this anime.');
    } finally {
      setBusy(false);
    }
  };

  const inputClass = 'w-full rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 placeholder-zinc-600 outline-none focus:border-violet-500/60';
  const labelClass = 'mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-zinc-500';

  return (
    <section className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-4 sm:p-5">
      <h2 className="text-base font-bold text-zinc-100">Anime not found? Add it manually</h2>
      <p className="mt-1 text-xs leading-relaxed text-zinc-500">
        Use this only when the anime is missing from both catalogues. You can add its episode count now and attach authorised player sources later.
      </p>
      <form onSubmit={submit} className="mt-4 space-y-3">
        <div>
          <label className={labelClass} htmlFor="manual-anime-title">Anime title *</label>
          <input id="manual-anime-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} maxLength={150} required placeholder="e.g. My New Anime" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="manual-anime-poster">Poster image URL</label>
            <input id="manual-anime-poster" type="url" value={poster} onChange={(e) => setPoster(e.target.value)} className={inputClass} placeholder="https://..." />
          </div>
          <div>
            <label className={labelClass} htmlFor="manual-anime-banner">Banner image URL</label>
            <input id="manual-anime-banner" type="url" value={banner} onChange={(e) => setBanner(e.target.value)} className={inputClass} placeholder="https://..." />
          </div>
        </div>
        <div>
          <label className={labelClass} htmlFor="manual-anime-description">Description</label>
          <textarea id="manual-anime-description" value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} rows={3} maxLength={2000} placeholder="Anime story / synopsis" />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className={labelClass} htmlFor="manual-anime-genres">Genres (comma separated)</label>
            <input id="manual-anime-genres" value={genres} onChange={(e) => setGenres(e.target.value)} className={inputClass} placeholder="Action, Fantasy" />
          </div>
          <div>
            <label className={labelClass} htmlFor="manual-anime-year">Release year</label>
            <input id="manual-anime-year" type="number" min={1900} max={2100} value={releaseYear} onChange={(e) => setReleaseYear(e.target.value)} className={inputClass} placeholder="2026" />
          </div>
          <div>
            <label className={labelClass} htmlFor="manual-anime-status">Status</label>
            <select id="manual-anime-status" value={status} onChange={(e) => setStatus(e.target.value as AnimeStatus)} className={inputClass}>
              {(['RELEASING', 'FINISHED', 'NOT_YET_RELEASED', 'HIATUS', 'CANCELLED'] as AnimeStatus[]).map((value) => (
                <option key={value} value={value}>{statusLabel(value)}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="max-w-xs">
          <label className={labelClass} htmlFor="manual-anime-episodes">Create episode placeholders (optional)</label>
          <input id="manual-anime-episodes" type="number" min={0} max={250} value={initialEpisodes} onChange={(e) => setInitialEpisodes(e.target.value)} className={inputClass} />
          <p className="mt-1 text-[10px] text-zinc-600">For example, enter 12 to create Episodes 1–12 without video links.</p>
        </div>
        {error && <p className="text-xs text-rose-300">{error}</p>}
        <button type="submit" disabled={busy || !title.trim()} className="rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">
          {busy ? 'Adding anime…' : 'Add anime manually'}
        </button>
      </form>
      {created && (
        <p className="mt-3 rounded-lg border border-emerald-700/40 bg-emerald-900/20 px-3 py-2 text-xs text-emerald-200">
          Anime added successfully. <Link className="font-semibold underline" to={`/admin/anime/${created.id}`}>Manage episodes and sources ↗</Link>
        </p>
      )}
    </section>
  );
}

export default function AdminImportPage() {
  const [seriesUrl, setSeriesUrl] = useState('');
  const [seriesUrlMessage, setSeriesUrlMessage] = useState('');
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 350);
    return () => clearTimeout(timer);
  }, [query]);

  const search = useApi(
    () =>
      debounced.length >= 2
        ? api.search(debounced, 1)
        : Promise.resolve({ anime: [], page: 1, hasNextPage: false }),
    [debounced],
  );

  const importFromSeriesUrl = (event: FormEvent) => {
    event.preventDefault();
    try {
      const parsed = new URL(seriesUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error();
      const slug = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
      if (!slug || !/series|anime/i.test(parsed.pathname)) throw new Error();
      const title = slug.replace(/-gogoanime-online.*$/i, '').replace(/-gogoanime.*$/i, '').replace(/-online.*$/i, '').replace(/-episode-\d+.*$/i, '').replace(/[-_]+/g, ' ').trim();
      if (!title) throw new Error();
      setQuery(title);
      setSeriesUrlMessage(`Title detected: ${title}. Select the matching season below to import its metadata and episode catalogue.`);
    } catch {
      setSeriesUrlMessage('Paste a valid series page URL to continue.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-zinc-100">Import anime</h1>
        <p className="mt-1 text-sm text-zinc-500">Search AniList and Kitsu together, or paste a series URL to detect the title and fetch episode metadata.</p>
      </div>

      <section className="rounded-xl border border-violet-800/40 bg-violet-950/20 p-4">
        <h2 className="text-sm font-bold text-zinc-100">Paste Series URL</h2>
        <p className="mt-1 text-xs text-zinc-500">The page slug is used to search trusted metadata catalogues. Video streams are not scraped.</p>
        <form onSubmit={importFromSeriesUrl} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input type="url" value={seriesUrl} onChange={(e) => setSeriesUrl(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2 text-sm text-zinc-200 placeholder-zinc-600" placeholder="https://site.example/series/anime-name-online/" required />
          <button type="submit" className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white">Fetch Anime & Episodes</button>
        </form>
        {seriesUrlMessage && <p className="mt-2 text-xs text-violet-200">{seriesUrlMessage}</p>}
      </section>

      <div className="relative max-w-xl">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
        >
          <circle cx="11" cy="11" r="7" strokeLinecap="round" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search AniList + Kitsu — e.g. “Sousou no Frieren”"
          aria-label="Search anime catalogues"
          className="w-full rounded-xl border border-zinc-800 bg-zinc-900/70 py-2.5 pl-10 pr-4 text-sm text-zinc-200 placeholder-zinc-600 outline-none transition focus:border-violet-500/60"
        />
      </div>

      {debounced.length < 2 ? (
        <EmptyState
          title="Search to get started"
          message="Type at least 2 characters to search both AniList and Kitsu. Imported anime appear in the Library for episode and source management."
        />
      ) : search.loading ? (
        <div className="space-y-4">
          <PageSpinner />
          <AnimeGridSkeleton count={6} />
        </div>
      ) : search.error ? (
        <ErrorState message={search.error} onRetry={search.refetch} />
      ) : (search.data?.anime.length ?? 0) > 0 ? (
        <div className="animate-fadein">
          <SectionHeading
            title="Catalogue results"
            action={<span className="text-xs text-zinc-500">{search.data?.anime.length} found</span>}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {search.data?.anime.map((anime) => (
              <ImportCard key={anime.anilistId} anime={anime} />
            ))}
          </div>
        </div>
      ) : (
        <EmptyState title="No catalogue results" message="Try another spelling, or add the anime manually below." />
      )}

      <ManualAnimeForm />
    </div>
  );
}
