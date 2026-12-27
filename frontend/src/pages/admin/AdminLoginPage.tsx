import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import { useSeo } from '../../hooks/useSeo';
import { setAdminToken } from '../../lib/admin-auth';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useSeo({ title: 'Admin sign in', noIndex: true });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { token } = await api.admin.login(email, password);
      setAdminToken(token);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16">
      <h1 className="text-xl font-bold tracking-tight text-zinc-100">Admin sign in</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Access the Watchanime dashboard to import anime and manage episodes and sources.
      </p>

      <form onSubmit={submit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="admin-email" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Email
          </label>
          <input
            id="admin-email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 text-sm text-zinc-200 placeholder-zinc-600 outline-none transition focus:border-violet-500/60"
            placeholder="admin@example.com"
          />
        </div>
        <div>
          <label htmlFor="admin-password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Password
          </label>
          <input
            id="admin-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 text-sm text-zinc-200 placeholder-zinc-600 outline-none transition focus:border-violet-500/60"
            placeholder="••••••••"
          />
        </div>

        {error && (
          <p className="rounded-lg border border-rose-900/50 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-glow transition hover:opacity-90 disabled:opacity-60"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-zinc-600">
        First time here?{' '}
        <Link to="/admin/setup" className="font-semibold text-violet-400 hover:text-violet-300">
          Create the first admin account
        </Link>
      </p>
    </div>
  );
}
