import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ANILIST_GENRES, genreSlug } from '../lib/genres';

function Logo() {
  return (
    <Link to="/" className="flex shrink-0 items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-600 shadow-glow">
        <svg viewBox="0 0 24 24" className="h-4 w-4 fill-white">
          <path d="M8 5.5v13l11-6.5z" />
        </svg>
      </span>
      <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-lg font-extrabold tracking-tight text-transparent">
        Watchanime
      </span>
    </Link>
  );
}

export function Navbar() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length >= 2) {
      setMobileOpen(false);
      navigate(`/search?q=${encodeURIComponent(trimmed)}`);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-zinc-800/60 bg-zinc-950/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4">
        <Logo />

        {/* Desktop search */}
        <form onSubmit={submitSearch} className="hidden flex-1 justify-center sm:flex">
          <div className="relative w-full max-w-md">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            >
              <circle cx="11" cy="11" r="7" strokeLinecap="round" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search anime…"
              aria-label="Search anime"
              className="w-full rounded-full border border-zinc-800 bg-zinc-900/80 py-2 pl-10 pr-4 text-sm text-zinc-200 placeholder-zinc-500 outline-none transition focus:border-violet-500/60 focus:ring-2 focus:ring-violet-500/20"
            />
          </div>
        </form>

        <nav className="ml-auto hidden items-center gap-5 text-sm font-medium text-zinc-400 lg:flex">
          <Link to="/" className="transition hover:text-zinc-100">Home</Link>
          <Link to="/watchlist" className="transition hover:text-zinc-100">Watchlist</Link>
          <Link to="/schedule" className="transition hover:text-zinc-100">Schedule</Link>
          <Link to="/extras" className="transition hover:text-zinc-100">Extras</Link>
          <div className="group relative">
            <button
              type="button"
              className="flex items-center gap-1 transition hover:text-zinc-100"
              aria-haspopup="true"
            >
              Genres
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5">
                <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <div className="invisible absolute right-0 top-full z-50 w-[320px] translate-y-1 rounded-xl border border-zinc-800 bg-zinc-900 p-3 opacity-0 shadow-xl transition group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:visible group-hover:translate-y-0 group-hover:opacity-100">
              <div className="grid grid-cols-2 gap-1">
                {ANILIST_GENRES.map((genre) => (
                  <Link
                    key={genre}
                    to={`/genre/${genreSlug(genre)}`}
                    className="rounded-md px-3 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                  >
                    {genre}
                  </Link>
                ))}
              </div>
            </div>
          </div>
          <Link
            to="/admin"
            className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-400 transition hover:border-violet-500/40 hover:text-zinc-100"
          >
            Admin
          </Link>
        </nav>

        <button
          type="button"
          aria-label="Open menu"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((open) => !open)}
          className="ml-auto grid h-9 w-9 place-items-center rounded-lg border border-zinc-800 text-zinc-400 transition hover:text-zinc-100 lg:hidden"
        >
          {mobileOpen ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
              <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
            </svg>
          )}
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="border-t border-zinc-800/60 bg-zinc-950 px-4 pb-5 pt-3 lg:hidden">
          <form onSubmit={submitSearch} className="mb-4">
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search anime…"
              aria-label="Search anime"
              className="w-full rounded-full border border-zinc-800 bg-zinc-900/80 px-4 py-2.5 text-sm text-zinc-200 placeholder-zinc-500 outline-none focus:border-violet-500/60"
            />
          </form>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link to="/" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-zinc-300">Home</Link>
              <Link to="/watchlist" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-zinc-300">Watchlist</Link>
              <Link to="/schedule" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-zinc-300">Schedule</Link>
              <Link to="/extras" onClick={() => setMobileOpen(false)} className="text-sm font-medium text-zinc-300">Extras</Link>
            </div>
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-400"
            >
              Admin
            </Link>
          </div>
          <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-zinc-600">Genres</p>
          <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
            {ANILIST_GENRES.map((genre) => (
              <Link
                key={genre}
                to={`/genre/${genreSlug(genre)}`}
                onClick={() => setMobileOpen(false)}
                className="rounded-md px-3 py-1.5 text-xs text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
              >
                {genre}
              </Link>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
