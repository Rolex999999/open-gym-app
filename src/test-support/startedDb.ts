import { migrate } from '@/storage/migrations';
import { setSettings } from '@/storage/settings';

import { testStorage } from './expoSqliteMock';
import { openNodeDb, type NodeDb } from './nodeDb';

/** Makes the app open on a database that already holds these settings. */
export async function startWith(settings: Record<string, unknown>): Promise<NodeDb> {
  const db = openNodeDb();
  await migrate(db);
  if (Object.keys(settings).length > 0) await setSettings(db, settings);
  testStorage.open = () => db;
  return db;
}
