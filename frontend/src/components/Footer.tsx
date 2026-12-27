import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="mt-16 border-t border-zinc-800/60 bg-zinc-950">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-600">
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-white">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            </span>
            <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-base font-extrabold tracking-tight text-transparent">
              Watchanime
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-zinc-500">
            Anime discovery and streaming index. Watchanime does not host or store video
            files — playback uses authorized external embeds only. Anime metadata is
            provided by the AniList API.
          </p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600">Browse</p>
          <ul className="mt-3 space-y-2 text-sm text-zinc-400">
            <li><Link to="/" className="transition hover:text-zinc-100">Home</Link></li>
            <li><Link to="/search" className="transition hover:text-zinc-100">Search</Link></li>
            <li><Link to="/genre/action" className="transition hover:text-zinc-100">Action anime</Link></li>
            <li><Link to="/genre/fantasy" className="transition hover:text-zinc-100">Fantasy anime</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600">About</p>
          <ul className="mt-3 space-y-2 text-sm text-zinc-400">
            <li><Link to="/admin" className="transition hover:text-zinc-100">Admin dashboard</Link></li>
            <li>
              <a
                href="https://github.com/musawar127/Watchanime"
                target="_blank"
                rel="noreferrer"
                className="transition hover:text-zinc-100"
              >
                Source code (GitHub)
              </a>
            </li>
            <li>
              <a
                href="https://anilist.co"
                target="_blank"
                rel="noreferrer"
                className="transition hover:text-zinc-100"
              >
                Metadata by AniList
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-zinc-800/40 py-5 text-center text-[11px] text-zinc-600">
        Watchanime is a metadata index. All anime information © AniList and the respective
        rights holders.
      </div>
    </footer>
  );
}
