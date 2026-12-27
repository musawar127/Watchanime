import { describe, expect, it } from 'vitest';
import { signAdminJwt, verifyAdminJwt } from '../src/lib/jwt';
import { hashPassword, verifyPassword } from '../src/lib/password';

describe('admin JWT', () => {
  it('roundtrips a valid token', async () => {
    const token = await signAdminJwt({ sub: 1, email: 'admin@test.dev', role: 'admin' }, 'secret-1');
    const claims = await verifyAdminJwt(token, 'secret-1');
    expect(claims).not.toBeNull();
    expect(claims?.sub).toBe(1);
    expect(claims?.email).toBe('admin@test.dev');
    expect(claims?.role).toBe('admin');
    expect(claims && claims.exp).toBeGreaterThan(Date.now() / 1000);
  });

  it('rejects a token signed with a different secret', async () => {
    const token = await signAdminJwt({ sub: 1, email: 'admin@test.dev', role: 'admin' }, 'secret-1');
    expect(await verifyAdminJwt(token, 'secret-2')).toBeNull();
  });

  it('rejects tampered payloads and malformed tokens', async () => {
    const token = await signAdminJwt({ sub: 1, email: 'admin@test.dev', role: 'admin' }, 'secret-1');
    const [header, body, signature] = token.split('.');
    const forgedClaims = Buffer.from(
      JSON.stringify({ sub: 2, email: 'hacker@test.dev', role: 'admin', iat: 1, exp: 9999999999 }),
    )
      .toString('base64url');
    expect(await verifyAdminJwt(`${header}.${forgedClaims}.${signature}`, 'secret-1')).toBeNull();
    expect(await verifyAdminJwt('not.a.jwt', 'secret-1')).toBeNull();
    expect(await verifyAdminJwt('abc.def', 'secret-1')).toBeNull();
  });

  it('rejects expired tokens', async () => {
    const token = await signAdminJwt({ sub: 1, email: 'admin@test.dev', role: 'admin' }, 'secret-1', -60);
    expect(await verifyAdminJwt(token, 'secret-1')).toBeNull();
  });
});

describe('password hashing', () => {
  it('hashes and verifies a password', async () => {
    const hash = await hashPassword('correct horse battery staple', 1000);
    expect(hash.startsWith('pbkdf2$1000$')).toBe(true);
    expect(await verifyPassword('correct horse battery staple', hash)).toBe(true);
    expect(await verifyPassword('wrong password', hash)).toBe(false);
  });

  it('produces a unique salt per hash', async () => {
    const a = await hashPassword('same password', 1000);
    const b = await hashPassword('same password', 1000);
    expect(a).not.toBe(b);
  });

  it('rejects malformed stored hashes', async () => {
    expect(await verifyPassword('x', 'not-a-valid-hash')).toBe(false);
  });
});
