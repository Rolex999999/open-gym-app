import { DatabaseSync } from 'node:sqlite';

import type { Db } from '@/storage/db';

export type NodeDb = Db & { close(): void; closeAsync(): Promise<void> };

/** Real SQLite for tests, through Node's built-in module. */
export function openNodeDb(path = ':memory:'): NodeDb {
  const db = new DatabaseSync(path);
  const opened: NodeDb = {
    execAsync: async (sql) => db.exec(sql),
    runAsync: async (sql, ...params) => db.prepare(sql).run(...params),
    getFirstAsync: async <T>(sql: string, ...params: (string | number | null)[]) =>
      (db.prepare(sql).get(...params) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, ...params: (string | number | null)[]) =>
      db.prepare(sql).all(...params) as T[],
    withExclusiveTransactionAsync: async (task) => {
      db.exec('BEGIN');
      try {
        await task(opened);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
    closeAsync: async () => db.close(),
  };
  return opened;
}
