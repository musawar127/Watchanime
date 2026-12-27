import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import { useSeo } from '../../hooks/useSeo';
import { setAdminToken } from '../../lib/admin-auth';

export default function AdminSetupPage() {
  const navigate = useNavigate();
  const [setupKey, setSetupKey] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useSeo({ title: 'Admin setup', noIndex: true });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { token } = await api.admin.setup(setupKey, email, password);
      setAdminToken(token);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-16">
      <h1 className="text-xl font-bold tracking-tight text-zinc-100">First-time admin setup</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Creates the very first admin account. This works only while no admin exists and requires
        the <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-[11px] text-violet-300">ADMIN_SETUP_KEY</code>{' '}
        worker secret (see <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-[11px] text-violet-300">docs/ENVIRONMENT.md</code>).
      </p>

      <form onSubmit={submit} className="mt-8 space-y-4">
        <div>
          <label htmlFor="setup-key" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Setup key
          </label>
          <input
            id="setup-key"
            type="password"
            required
            value={setupKey}
            onChange={(event) => setSetupKey(event.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5 text-sm text-zinc-200 placeholder-zinc-600 outline-none transition focus:border-violet-500/60"
            placeholder="ADMIN_SETUP_KEY value"
          />
        </div>
        <div>
          <label htmlFor="setup-email" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Admin email
          </label>
          <input
            id="setup-email"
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
          <label htmlFor="setup-password" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Password (min 8 characters)
          </label>
          <input
            id="setup-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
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
          {busy ? 'Creating…' : 'Create admin account'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-zinc-600">
        Already have an account?{' '}
        <Link to="/admin/login" className="font-semibold text-violet-400 hover:text-violet-300">
          Sign in
        </Link>
      </p>
    </div>
  );
}
