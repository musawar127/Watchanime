import { useState, type FormEvent } from 'react';

const DEFAULT_URL = 'https://gogoanime.by/solo-leveling-season-2-arise-from-the-shadow-episode-13-english-subbed/';
const ALLOWED_HOSTS = new Set(['gogoanime.by', 'www.gogoanime.by']);

export default function EmbedTestPage() {
  const [url, setUrl] = useState(DEFAULT_URL);
  const [activeUrl, setActiveUrl] = useState(DEFAULT_URL);
  const [error, setError] = useState('');

  const testUrl = (event: FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      const parsed = new URL(url.trim());
      if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
        throw new Error('For this test, use an HTTPS Gogoanime episode page URL.');
      }
      setActiveUrl(parsed.toString());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please enter a valid episode page URL.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">Compatibility check</p>
        <h1 className="mt-2 text-2xl font-bold text-zinc-50">External episode page test</h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
          This test loads the episode page itself in an iframe. It does not extract video links or bypass the provider's embedding restrictions.
        </p>
      </div>

      <form onSubmit={testUrl} className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input
          type="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          aria-label="Gogoanime episode page URL"
          className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-violet-500"
          placeholder="https://gogoanime.by/episode-page/"
          required
        />
        <button type="submit" className="rounded-lg bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-500">
          Test page
        </button>
      </form>
      {error && <p role="alert" className="mb-3 text-sm text-rose-300">{error}</p>}

      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-black shadow-xl">
        <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900 px-3 py-2">
          <span className="text-xs font-medium text-zinc-400">Gogoanime page preview</span>
          <a href={activeUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-violet-300 hover:text-violet-200">
            Open original page ↗
          </a>
        </div>
        <iframe
          key={activeUrl}
          src={activeUrl}
          title="External Gogoanime episode page compatibility test"
          className="aspect-video w-full bg-zinc-950"
          referrerPolicy="no-referrer"
          loading="eager"
          allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </div>

      <div className="mt-4 rounded-xl border border-amber-800/40 bg-amber-950/20 p-4">
        <h2 className="text-sm font-semibold text-amber-200">How to read the test</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-zinc-400">
          <li>If the episode page appears, the browser allowed this page to load in the frame.</li>
          <li>If it stays blank or shows a browser refusal, the provider may block framing through CSP or X-Frame-Options.</li>
          <li>A blank frame alone is not a definitive diagnosis; the browser console or response headers are needed to confirm the exact reason.</li>
          <li>This page is only a test. It does not make the external video an authorized Watchanime player source.</li>
        </ul>
      </div>
    </div>
  );
}
