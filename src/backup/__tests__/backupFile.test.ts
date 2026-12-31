import { CHOSEN_FOLDER, testPhotos } from '@/test-support/photoMocks';

import { deleteSharedBackups, nameBackup, pickBackup, saveBackup, sendBackup } from '../backupFile';

const NOW = new Date(2026, 11, 7, 23, 50);
const NAME = 'photo-gym-backup-2026-12-07.json';

test('the name has the day it is on this phone', () => {
  expect(nameBackup(NOW)).toBe(NAME);
});

test('sends exactly the text, as a file', async () => {
  await sendBackup('{"a":"ä"}', NOW);
  expect(testPhotos.shared).toEqual([
    {
      uri: `file:///cache/backups/${NAME}`,
      text: '{"a":"ä"}',
      options: expect.objectContaining({ mimeType: 'application/json' }),
    },
  ]);
});

test('the copy stays for the other app, until the next backup or start', async () => {
  testPhotos.add();
  await sendBackup('one', NOW);
  expect(testPhotos.files.size).toBe(2);
  await sendBackup('two', new Date(2026, 11, 8));
  expect([...testPhotos.files].filter((uri) => uri.includes('backups'))).toEqual([
    'file:///cache/backups/photo-gym-backup-2026-12-08.json',
  ]);
  deleteSharedBackups();
  expect([...testPhotos.files]).toEqual(['file:///cache/ImagePicker/1.jpg']);
  expect(deleteSharedBackups).not.toThrow();
});

test('a failure to share is not hidden', async () => {
  testPhotos.sharingFails = true;
  await expect(sendBackup('text', NOW)).rejects.toThrow();
});

test('saves in the chosen folder', async () => {
  expect(await saveBackup('text', NOW)).toBe('saved');
  expect(testPhotos.texts.get(CHOSEN_FOLDER + NAME)).toBe('text');
});

test('a file that is not complete is not called saved, and does not stay', async () => {
  testPhotos.losesText = true;
  await expect(saveBackup('some long text', NOW)).rejects.toThrow();
  expect(testPhotos.files.size).toBe(0);
});

test('closing a question is not an error', async () => {
  testPhotos.folder = 'closed';
  expect(await saveBackup('text', NOW)).toBe('cancelled');
  expect(await pickBackup()).toBe('cancelled');
});

test('other folder problems are errors', async () => {
  testPhotos.folder = 'broken';
  await expect(saveBackup('text', NOW)).rejects.toThrow('no app');
});

test('opens the picked file', async () => {
  testPhotos.picks = 'content://drive/7';
  testPhotos.texts.set('content://drive/7', '{}');
  expect(await pickBackup()).toEqual({ text: '{}' });
});

test('does not read a file that is far too large', async () => {
  testPhotos.picks = 'content://drive/film';
  testPhotos.size = 51 * 1024 * 1024;
  expect(await pickBackup()).toBe('tooLarge');
});

test('a backup that could not be written is never offered to other apps', async () => {
  testPhotos.phoneFull = true;
  await expect(sendBackup('text', NOW)).rejects.toThrow('no space left');
  expect(testPhotos.shared).toEqual([]);
  await expect(saveBackup('text', NOW)).rejects.toThrow('no space left');
  expect(testPhotos.files.has(CHOSEN_FOLDER + NAME)).toBe(false);
});
