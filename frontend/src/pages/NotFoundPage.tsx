import { Link } from 'react-router-dom';
import { useSeo } from '../hooks/useSeo';

export default function NotFoundPage() {
  useSeo({
    title: 'Page not found',
    description: 'The page you are looking for does not exist.',
    noIndex: true,
  });

  return (
    <div className="mx-auto flex max-w-7xl flex-col items-center px-4 py-24 text-center">
      <p className="bg-gradient-to-r from-violet-500 to-fuchsia-500 bg-clip-text text-7xl font-extrabold tracking-tight text-transparent">
        404
      </p>
      <h1 className="mt-3 text-lg font-bold text-zinc-100">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-zinc-500">
        The anime, episode or page you are looking for does not exist or is no longer
        available.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          to="/"
          className="rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-glow transition hover:opacity-90"
        >
          Back to home
        </Link>
        <Link
          to="/search"
          className="rounded-lg border border-zinc-700 bg-zinc-900/60 px-5 py-2.5 text-sm font-semibold text-zinc-200 transition hover:border-zinc-500"
        >
          Search anime
        </Link>
      </div>
    </div>
  );
}
