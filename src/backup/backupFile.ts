import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { toDateString } from '@/nutrition/profile';

const TYPE = 'application/json';
const SHARED_FOLDER = 'backups';
/** Many years of food take about 10 MB. */
const LARGEST_FILE = 50 * 1024 * 1024;

export const nameBackup = (now: Date) => `photo-gym-backup-${toDateString(now)}.json`;

const sharedFolder = () => new Directory(Paths.cache, SHARED_FOLDER);

/** The copies made for other apps. They cannot be deleted sooner, as an upload may take a while. */
export function deleteSharedBackups(): void {
  try {
    const folder = sharedFolder();
    if (folder.exists) folder.delete();
  } catch {
    // Tried again at the next backup and the next start.
  }
}

/** Opens Android's share menu. Android does not tell whether the person sent it. */
export async function sendBackup(text: string, now: Date): Promise<void> {
  deleteSharedBackups();
  const folder = sharedFolder();
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, nameBackup(now));
  // The other app may read it at once, so it must be complete.
  await file.write(text);
  await shareAsync(file.uri, { mimeType: TYPE, dialogTitle: 'Send your backup' });
}

/** The error's code comes from a class name, which is different in the finished app. */
const wasClosed = (error: unknown) =>
  error instanceof Error && error.message.includes('picker was cancelled');

/** Asks for a folder. Android adds a number when the name is taken. */
export async function saveBackup(text: string, now: Date): Promise<'saved' | 'cancelled'> {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (wasClosed(error)) return 'cancelled';
    throw error;
  }
  const file = folder.createFile(nameBackup(now), TYPE);
  try {
    await file.write(text);
    // A full phone or a removed SD card must not look like a good backup.
    if ((await file.text()) !== text) throw new Error('The backup is not complete');
  } catch (error) {
    try {
      file.delete();
    } catch {
      // Then an incomplete file stays. Restoring refuses it.
    }
    throw error;
  }
  return 'saved';
}

/** Any type of file, because other apps do not always call a backup JSON. */
export async function pickBackup(): Promise<{ text: string } | 'cancelled' | 'tooLarge'> {
  const { result } = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (!result) return 'cancelled';
  if ((result.size ?? 0) > LARGEST_FILE) return 'tooLarge';
  return { text: await result.text() };
}
