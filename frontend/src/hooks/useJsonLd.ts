import { useEffect } from 'react';

/**
 * Injects schema.org structured data as a <script type="application/ld+json">
 * via textContent (never innerHTML). Replaces any previous block on change.
 */
export function useJsonLd(data: Record<string, unknown> | null): void {
  const serialized = data ? JSON.stringify(data) : '';
  useEffect(() => {
    document.getElementById('watchanime-jsonld')?.remove();
    if (!serialized) return;
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.id = 'watchanime-jsonld';
    script.textContent = serialized;
    document.head.appendChild(script);
    return () => {
      script.remove();
    };
  }, [serialized]);
}
