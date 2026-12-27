/**
 * Database port. Production binds Cloudflare D1; the test suite provides an
 * equivalent better-sqlite3 implementation, so repositories and routes run
 * identical SQL against either backend.
 */

export interface DbRunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface Db {
  first<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  run(sql: string, params?: unknown[]): Promise<DbRunResult>;
}
