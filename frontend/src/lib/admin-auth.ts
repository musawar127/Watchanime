/**
 * Admin session token storage. Phase 1 uses sessionStorage — upgrade path to
 * httpOnly cookies is documented in docs/ARCHITECTURE.md. The token is only
 * ever attached as an Authorization header to /api/admin/* requests.
 */

const TOKEN_KEY = 'watchanime_admin_token';

export function getAdminToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token: string): void {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
  } catch {
    // storage unavailable — session simply won't persist
  }
}

export function clearAdminToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}
