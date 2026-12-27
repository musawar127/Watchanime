import { describe, expect, it } from 'vitest';
import { parseAllowedHosts, validateEmbedUrl } from '../src/lib/embed-url';

const HOSTS = ['youtube.com', 'youtube-nocookie.com', 'player.vimeo.com', 'localhost', '127.0.0.1'];

describe('validateEmbedUrl', () => {
  it('accepts allowlisted https URLs and subdomains', () => {
    const ok = validateEmbedUrl('https://www.youtube.com/embed/dQw4w9WgXcQ', HOSTS);
    expect(ok.valid).toBe(true);
    expect(ok.normalizedUrl).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ');
    expect(validateEmbedUrl('https://player.vimeo.com/video/12345', HOSTS).valid).toBe(true);
  });

  it('rejects hosts that are not allowlisted', () => {
    const result = validateEmbedUrl('https://evil.example.com/embed/123', HOSTS);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('not in the allowlist');
  });

  it('rejects javascript: and data: schemes', () => {
    expect(validateEmbedUrl('javascript:alert(1)', HOSTS).valid).toBe(false);
    expect(validateEmbedUrl('data:text/html,<script>1</script>', HOSTS).valid).toBe(false);
  });

  it('rejects plain http for non-local hosts but allows localhost during development', () => {
    expect(validateEmbedUrl('http://evil.example.com/embed/1', HOSTS).valid).toBe(false);
    expect(validateEmbedUrl('http://localhost/embed/1', HOSTS).valid).toBe(true);
    expect(validateEmbedUrl('http://127.0.0.1/embed/1', HOSTS).valid).toBe(true);
    // Custom ports are rejected even on localhost.
    expect(validateEmbedUrl('http://localhost:8080/embed/1', HOSTS).valid).toBe(false);
  });

  it('rejects URLs with credentials or custom ports', () => {
    expect(validateEmbedUrl('https://user:pass@www.youtube.com/embed/1', HOSTS).valid).toBe(false);
    expect(validateEmbedUrl('https://www.youtube.com:8443/embed/1', HOSTS).valid).toBe(false);
  });

  it('rejects malformed and oversized URLs', () => {
    expect(validateEmbedUrl('not a url', HOSTS).valid).toBe(false);
    expect(validateEmbedUrl('', HOSTS).valid).toBe(false);
    expect(validateEmbedUrl(`https://www.youtube.com/embed/${'a'.repeat(3000)}`, HOSTS).valid).toBe(false);
  });

  it('does not allow a host that merely ends with an allowlisted name', () => {
    // "notyoutube.com" must NOT match the "youtube.com" entry.
    expect(validateEmbedUrl('https://notyoutube.com/embed/1', HOSTS).valid).toBe(false);
  });
});

describe('parseAllowedHosts', () => {
  it('parses comma separated hosts, trims and lowercases', () => {
    expect(parseAllowedHosts('YouTube.com, player.vimeo.com ,, ')).toEqual([
      'youtube.com',
      'player.vimeo.com',
    ]);
  });

  it('returns an empty list for missing input', () => {
    expect(parseAllowedHosts(undefined)).toEqual([]);
  });
});
