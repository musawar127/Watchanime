/**
 * Minimal HS256 JWT implementation on Web Crypto — available in both
 * Cloudflare Workers and Node 18+ (used by the test suite).
 * Admin sessions only; no third-party tokens are accepted.
 */

const encoder = new TextEncoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const b64 = padded.padEnd(Math.ceil(padded.length / 4) * 4, '=');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret) as unknown as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export interface AdminJwtClaims {
  sub: number;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

export async function signAdminJwt(
  payload: { sub: number; email: string; role: string },
  secret: string,
  ttlSeconds = 24 * 60 * 60,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const body: AdminJwtClaims = { ...payload, iat: now, exp: now + ttlSeconds };
  const header = bytesToBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const claims = bytesToBase64Url(encoder.encode(JSON.stringify(body)));
  const signingInput = `${header}.${claims}`;
  const signature = await crypto.subtle.sign(
    'HMAC',
    await hmacKey(secret),
    encoder.encode(signingInput) as unknown as ArrayBuffer,
  );
  return `${signingInput}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

export async function verifyAdminJwt(token: string, secret: string): Promise<AdminJwtClaims | null> {
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) return null;
  const [header, claims, signature] = parts;

  let signatureBytes: Uint8Array;
  try {
    signatureBytes = base64UrlToBytes(signature);
  } catch {
    return null;
  }

  try {
    const ok = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret),
      signatureBytes.buffer as ArrayBuffer,
      encoder.encode(`${header}.${claims}`) as unknown as ArrayBuffer,
    );
    if (!ok) return null;

    const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(claims))) as Partial<AdminJwtClaims>;
    if (
      typeof payload.sub !== 'number' ||
      typeof payload.email !== 'string' ||
      typeof payload.exp !== 'number' ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      email: payload.email,
      role: typeof payload.role === 'string' ? payload.role : 'admin',
      iat: typeof payload.iat === 'number' ? payload.iat : 0,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}
