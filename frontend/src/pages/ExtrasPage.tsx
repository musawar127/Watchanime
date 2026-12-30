import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { api } from '../api/client';
import { useSeo } from '../hooks/useSeo';

type ShikimoriItem = { id: string; name: string; russian: string | null; url: string; score: number | null; poster: string | null };
type MangaItem = { id: string; title: string; description: string; cover: string | null; url: string };
type ArtworkItem = { id: number; imageUrl: string; postUrl: string; tags: string[]; score: number; provider: string };
type FactItem = { id: number; fact: string };
type FactAnime = { name: string; image: string | null; provider: string };

function Panel({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <section className="rounded-2xl border border-zinc-800/70 bg-zinc-900/40 p-4 sm:p-5">
    <div className="mb-4"><h2 className="text-lg font-bold text-zinc-100">{title}</h2><p className="mt-1 text-xs text-zinc-500">{subtitle}</p></div>
    {children}
  </section>;
}

function SearchForm({ placeholder, onSearch, busy }: { placeholder: string; onSearch: (q: string) => void; busy?: boolean }) {
  const [value, setValue] = useState('');
  const submit = (event: FormEvent) => { event.preventDefault(); if (value.trim().length >= 2) onSearch(value.trim()); };
  return <form onSubmit={submit} className="flex gap-2">
    <input value={value} onChange={e => setValue(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500" />
    <button disabled={busy} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? 'Loading…' : 'Search'}</button>
  </form>;
}

export default function ExtrasPage() {
  useSeo({ title: 'Anime Extras & Discovery', description: 'Explore anime facts, artwork, manga and discovery tools on Watchanime.', canonicalPath: '/extras' });
  const [shikimori, setShikimori] = useState<ShikimoriItem[]>([]);
  const [manga, setManga] = useState<MangaItem[]>([]);
  const [artwork, setArtwork] = useState<ArtworkItem[]>([]);
  const [facts, setFacts] = useState<FactItem[]>([]);
  const [factAnimeList, setFactAnimeList] = useState<FactAnime[]>([]);
  const [factAnime, setFactAnime] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [identified, setIdentified] = useState<Array<{ anilistId: number | null; title: string | null; episode: number | string | null; similarity: number | null }>>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.extras.factAnimeList().then(result => { if (active) setFactAnimeList(result.animes); }).catch(() => { /* facts search remains available by provider slug if unavailable */ });
    return () => { active = false; };
  }, []);

  async function run<T>(key: string, action: () => Promise<T>, done: (value: T) => void) {
    setBusy(key); setError('');
    try { done(await action()); } catch (e) { setError(e instanceof Error ? e.message : 'This feature is temporarily unavailable.'); }
    finally { setBusy(''); }
  }

  return <div className="mx-auto max-w-7xl px-4 py-8">
    <div className="mb-7"><p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-400">Discover more</p><h1 className="mt-2 text-3xl font-extrabold text-zinc-50">Anime Extras</h1><p className="mt-2 max-w-2xl text-sm text-zinc-400">Explore community artwork, facts, manga and alternative anime discovery sources. These extras stay separate from the main anime and episode catalogue.</p></div>
    {error && <p role="alert" className="mb-5 rounded-lg border border-red-900/60 bg-red-950/30 p-3 text-sm text-red-300">{error}</p>}
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Shikimori discovery" subtitle="Search an additional anime catalogue. Results are suggestions only.">
        <SearchForm placeholder="Search anime title…" busy={busy === 'shikimori'} onSearch={q => void run('shikimori', () => api.extras.shikimoriSearch(q), r => setShikimori(r.results))} />
        <div className="mt-4 space-y-2">{shikimori.map(item => <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg bg-zinc-950/70 p-2 hover:bg-zinc-800">
          {item.poster ? <img src={item.poster} alt="" loading="lazy" className="h-16 w-11 rounded object-cover" /> : <div className="h-16 w-11 rounded bg-zinc-800" />}
          <span className="min-w-0 flex-1"><strong className="block text-sm text-zinc-100">{item.name}</strong><small className="text-zinc-500">{item.russian || 'No alternate title'} · Score {item.score ?? 'N/A'}</small></span><span className="text-xs text-violet-400">Open ↗</span>
        </a>)}</div>
      </Panel>
      <Panel title="MangaDex search" subtitle="Manga results are kept separate; manga chapters are never treated as anime episodes.">
        <SearchForm placeholder="Search manga title…" busy={busy === 'manga'} onSearch={q => void run('manga', () => api.extras.mangaSearch(q), r => setManga(r.results))} />
        <div className="mt-4 space-y-2">{manga.map(item => <a key={item.id} href={item.url} target="_blank" rel="noreferrer" className="flex gap-3 rounded-lg bg-zinc-950/70 p-2 hover:bg-zinc-800">
          {item.cover ? <img src={item.cover} alt="" loading="lazy" className="h-20 w-14 rounded object-cover" /> : <div className="h-20 w-14 rounded bg-zinc-800" />}
          <span className="min-w-0"><strong className="block text-sm text-zinc-100">{item.title}</strong><small className="mt-1 line-clamp-3 block text-xs text-zinc-500">{item.description || 'No description available.'}</small></span>
        </a>)}</div>
      </Panel>
      <Panel title="Safe anime artwork" subtitle="General-rated (SFW) artwork only, with source attribution.">
        <SearchForm placeholder="Search tags, e.g. blue hair…" busy={busy === 'artwork'} onSearch={q => void run('artwork', () => api.extras.artwork(q), r => setArtwork(r.posts))} />
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{artwork.map(item => <a key={item.id} href={item.postUrl} target="_blank" rel="noreferrer" className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
          <img src={item.imageUrl} alt={item.tags.slice(0, 5).join(', ')} loading="lazy" className="h-36 w-full object-cover" /><span className="block truncate p-2 text-[11px] text-zinc-400">Danbooru · Score {item.score}</span>
        </a>)}</div>
      </Panel>
      <Panel title="Anime facts" subtitle="Choose from available titles, then load their trivia.">
        <form onSubmit={e => { e.preventDefault(); if (factAnime) void run('facts', () => api.extras.facts(factAnime.trim()), r => setFacts(r.facts)); }} className="flex gap-2">
          <select value={factAnime} onChange={e => setFactAnime(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"><option value="">Choose an anime…</option>{factAnimeList.map(item => <option key={item.name} value={item.name}>{item.name.replace(/[-_]/g, " ")}</option>)}</select>
          <button disabled={busy === 'facts'} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === 'facts' ? 'Loading…' : 'Get facts'}</button>
        </form>
        <div className="mt-4 space-y-2">{facts.map(fact => <p key={fact.id} className="rounded-lg bg-zinc-950/70 p-3 text-sm text-zinc-300">{fact.fact}</p>)}</div>
      </Panel>
      <Panel title="Identify an anime scene" subtitle="Paste a public HTTPS screenshot URL. It is sent to Trace Moe only when you submit.">
        <form onSubmit={e => { e.preventDefault(); void run('identify', () => api.extras.identify(imageUrl.trim()), r => setIdentified(r.results)); }} className="space-y-2">
          <input type="url" required value={imageUrl} onChange={e => setImageUrl(e.target.value)} placeholder="https://example.com/anime-screenshot.jpg" className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500" />
          <button disabled={busy === 'identify'} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === 'identify' ? 'Identifying…' : 'Identify scene'}</button>
        </form>
        <div className="mt-4 space-y-2">{identified.map((item, i) => <div key={item.anilistId ?? i} className="rounded-lg bg-zinc-950/70 p-3 text-sm text-zinc-300"><strong>{item.title || 'Unknown anime'}</strong><span className="ml-2 text-xs text-zinc-500">Episode {item.episode ?? 'N/A'} · {item.similarity === null ? 'N/A' : Math.round(item.similarity * 100) + '% match'}</span></div>)}</div>
      </Panel>
    </div>
    <p className="mt-5 text-xs text-zinc-600">External services can be unavailable or rate-limited. Artwork is restricted to General-rated results; external links open the original provider.</p>
  </div>;
}
