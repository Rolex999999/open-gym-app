import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import type { Db } from '@/storage/db';

import { openNodeDb, type NodeDb } from './nodeDb';

/** Stands in for expo-sqlite, but runs on real SQLite. Tests can replace `open`. */
export const testStorage: { open: () => NodeDb } = { open: openNodeDb };

const DbContext = createContext<Db | null>(null);

type Props = {
  children: ReactNode;
  onInit?: (db: NodeDb) => Promise<void>;
  onError?: (error: Error) => void;
};

export function SQLiteProvider({ children, onInit, onError }: Props) {
  const [db, setDb] = useState<Db | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        const opened = testStorage.open();
        await onInit?.(opened);
        setDb(opened);
      } catch (e) {
        setError(e as Error);
      }
    })();
  }, [onInit]);

  // Like the real provider, this reports the error while rendering.
  if (error) onError?.(error);
  return db ? <DbContext.Provider value={db}>{children}</DbContext.Provider> : null;
}

export function useSQLiteContext(): Db {
  const db = useContext(DbContext);
  if (!db) throw new Error('useSQLiteContext must be used within a <SQLiteProvider>');
  return db;
}
