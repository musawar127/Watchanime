import { useEffect } from 'react';

export interface SeoOptions {
  title?: string;
  description?: string;
  canonicalPath?: string;
  ogImage?: string;
  ogType?: string;
  noIndex?: boolean;
}

const DEFAULT_TITLE = 'Watchanime — Anime Discovery & Streaming';
const DEFAULT_DESCRIPTION =
  'Discover trending, popular and newly added anime on Watchanime, and watch episodes through authorized players.';

function upsertMeta(kind: 'name' | 'property', key: string, content: string): void {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${kind}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(kind, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}

/**
 * Client-side SEO metadata: document title, description, canonical URL,
 * Open Graph and Twitter cards. Called on every page render.
 */
export function useSeo(options: SeoOptions): void {
  const serialized = JSON.stringify(options);
  useEffect(() => {
    const opts = JSON.parse(serialized) as SeoOptions;

    document.title = opts.title ? `${opts.title} | Watchanime` : DEFAULT_TITLE;
    const description = opts.description || DEFAULT_DESCRIPTION;

    upsertMeta('name', 'description', description);

    if (opts.noIndex) {
      upsertMeta('name', 'robots', 'noindex, nofollow');
    } else {
      document.head.querySelector('meta[name="robots"]')?.remove();
    }

    const url = opts.canonicalPath
      ? `${window.location.origin}${opts.canonicalPath}`
      : window.location.origin;
    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = url;

    upsertMeta('property', 'og:title', opts.title ?? DEFAULT_TITLE);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:type', opts.ogType ?? 'website');
    upsertMeta('property', 'og:site_name', 'Watchanime');
    upsertMeta('property', 'og:url', url);
    if (opts.ogImage) {
      upsertMeta('property', 'og:image', opts.ogImage);
      upsertMeta('property', 'og:image:alt', opts.title ?? 'Watchanime');
    }

    upsertMeta('name', 'twitter:card', opts.ogImage ? 'summary_large_image' : 'summary');
    upsertMeta('name', 'twitter:title', opts.title ?? DEFAULT_TITLE);
    upsertMeta('name', 'twitter:description', description);
    if (opts.ogImage) {
      upsertMeta('name', 'twitter:image', opts.ogImage);
    }
  }, [serialized]);
}
