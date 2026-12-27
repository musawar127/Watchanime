import type { D1Database } from '@cloudflare/workers-types';
import type { Db } from './db';

/** Adapts a Cloudflare D1 binding to the Db port. All statements are prepared and bound. */
export function createD1Db(d1: D1Database): Db {
  return {
    async first<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const row = await d1.prepare(sql).bind(...params).first<T>();
      return row === null || row === undefined ? undefined : row;
    },
    async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      const result = await d1.prepare(sql).bind(...params).all<T>();
      return (result?.results ?? []) as T[];
    },
    async run(sql: string, params: unknown[] = []) {
      const result = await d1.prepare(sql).bind(...params).run();
      return {
        changes: result?.meta?.changes ?? 0,
        lastInsertRowid: result?.meta?.last_row_id ?? 0,
      };
    },
  };
}
