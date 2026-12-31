import { deleteAllKeys } from '@/ai/keyStore';
import { deletePhotos } from '@/scan/photo';
import { STEPS_OFF } from '@/steps/stepStore';
import type { Db } from '@/storage/db';

import { deleteSharedBackups } from './backupFile';
import { deleteAllRows } from './replaceData';

/**
 * Deletes all that Photo Gym keeps on this phone. The keys go first: if that fails, the person still
 * has everything else and can try again.
 */
export async function deleteEverything(db: Db): Promise<void> {
  await deleteAllKeys();
  // Health Connect still has the steps, and Photo Gym may still read them. It must not by itself.
  await deleteAllRows(db, { [STEPS_OFF]: true });
  await deletePhotos();
  deleteSharedBackups();
}
