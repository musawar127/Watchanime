import type { ReactNode } from 'react';

export function SectionHeading({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-4 mt-12 flex items-end justify-between gap-4 first:mt-0">
      <h2 className="text-lg font-bold tracking-tight text-zinc-100 sm:text-xl">{title}</h2>
      {action}
    </div>
  );
}

function EmptyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-10 w-10">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375"
      />
    </svg>
  );
}

export function EmptyState({
  title,
  message,
  children,
}: {
  title: string;
  message?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 px-6 py-14 text-center">
      <div className="mb-3 text-zinc-600">
        <EmptyIcon />
      </div>
      <p className="text-sm font-semibold text-zinc-300">{title}</p>
      {message && <p className="mt-1 max-w-sm text-xs leading-relaxed text-zinc-500">{message}</p>}
      {children}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-900/40 bg-rose-950/20 px-6 py-12 text-center">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mb-3 h-10 w-10 text-rose-400">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 9v3.75m9.375-1.5c0 4.97-4.03 9-9.375 9s-9.375-4.03-9.375-9 4.03-9 9.375-9 9.375 4.03 9.375 9Zm-9.375 0h.008v.008H12Z"
        />
      </svg>
      <p className="text-sm font-semibold text-rose-200">Something went wrong</p>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-rose-300/70">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-lg border border-rose-700/50 bg-rose-900/20 px-4 py-1.5 text-xs font-semibold text-rose-200 transition hover:bg-rose-900/40"
        >
          Try again
        </button>
      )}
    </div>
  );
}
