/**
 * In-memory SQLite implementation of the Db port for tests.
 * Runs the REAL D1 migration file, so migrations are verified on every run.
 */

import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import type { Db } from '../../src/db/db';

export function createTestDb(): Db {
  const database = new Database(':memory:');
  const migration = readFileSync(
    new URL('../../migrations/0001_init.sql', import.meta.url),
    'utf8',
  );
  database.exec(migration);
  const metadataSourceMigration = readFileSync(
    new URL('../../migrations/0002_metadata_source.sql', import.meta.url),
    'utf8',
  );
  database.exec(metadataSourceMigration);
  const anilistLinkMigration = readFileSync(new URL('../../migrations/0003_anilist_link_id.sql', import.meta.url), 'utf8');
  database.exec(anilistLinkMigration);
  database.pragma('foreign_keys = ON');

  return {
    async first<T>(sql: string, params: unknown[] = []) {
      const row = database.prepare(sql).get(...(params as unknown[])) as T | undefined;
      return row === undefined ? undefined : row;
    },
    async all<T>(sql: string, params: unknown[] = []) {
      return database.prepare(sql).all(...(params as unknown[])) as T[];
    },
    async run(sql: string, params: unknown[] = []) {
      const info = database.prepare(sql).run(...(params as unknown[]));
      return { changes: info.changes, lastInsertRowid: Number(info.lastInsertRowid) };
    },
  };
}
