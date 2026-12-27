/**
 * Strict iframe embed URL validation.
 *
 * Watchanime never hosts video files — episodes are played through authorized
 * external embeds only. A URL is accepted (server-side, on write) and rendered
 * (client-side, on read) only when it passes this allowlist check.
 *
 * Providers are NOT invented by this project: the default allowlist contains
 * only official, documented embed hosts (YouTube, Vimeo, Dailymotion).
 * Operators must extend the list solely with providers that have authorized
 * embed functionality (see docs/ARCHITECTURE.md §6).
 */

export interface EmbedUrlValidation {
  valid: boolean;
  reason?: string;
  normalizedUrl?: string;
}

function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

export function validateEmbedUrl(
  rawUrl: string,
  allowedHosts: string[],
): EmbedUrlValidation {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0) {
    return { valid: false, reason: 'Embed URL is required' };
  }
  if (rawUrl.length > 2048) {
    return { valid: false, reason: 'Embed URL is too long (max 2048 characters)' };
  }

  let url: URL;
  try {
    url = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: 'Embed URL is malformed' };
  }

  const isHttps = url.protocol === 'https:';
  const isLocalHttp = url.protocol === 'http:' && isLocalHost(url.hostname);
  if (!isHttps && !isLocalHttp) {
    return {
      valid: false,
      reason: 'Only https:// embed URLs are accepted (plain http only for localhost during development)',
    };
  }

  if (url.username || url.password) {
    return { valid: false, reason: 'Embed URLs with embedded credentials are not allowed' };
  }
  if (url.port !== '') {
    return { valid: false, reason: 'Embed URLs with custom ports are not allowed' };
  }

  const host = url.hostname.toLowerCase();
  const matches = allowedHosts.some((entry) => {
    const base = entry.trim().toLowerCase();
    if (!base) return false;
    return host === base || host.endsWith('.' + base);
  });
  if (!matches) {
    return {
      valid: false,
      reason: `Embed host "${host}" is not in the allowlist — add the authorized provider host to EMBED_ALLOWED_HOSTS first`,
    };
  }

  return { valid: true, normalizedUrl: url.toString() };
}

/** Parses a comma-separated host list from an environment variable. */
export function parseAllowedHosts(raw: string | undefined | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => entry.length > 0);
}
