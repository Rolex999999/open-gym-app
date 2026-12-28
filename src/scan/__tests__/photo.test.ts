import { testPhotos } from '@/test-support/photoMocks';

import { choosePhoto, deletePhotos, recoverPhoto, takePhoto } from '../photo';

test('a photo is made small while it is opened, so a huge one cannot fill the memory', async () => {
  expect(await takePhoto()).toEqual({ uri: 'file:///cache/ImageManipulator/2.jpg', jpeg: 'PHOTO2' });
  expect(testPhotos.loads).toEqual([
    ['file:///cache/ImagePicker/1.jpg', { maxWidth: 1024, maxHeight: 1024 }],
  ]);
  expect(testPhotos.saves).toEqual([{ format: 'jpeg', compress: 0.8, base64: true }]);
});

test('the original, with its location, is deleted and never asked about', async () => {
  await choosePhoto();
  expect([...testPhotos.files]).toEqual(['file:///cache/ImageManipulator/2.jpg']);
  expect(testPhotos.options).toEqual([{ mediaTypes: ['images'], exif: false, quality: 1 }]);
});

test('the original is deleted also when it cannot be read', async () => {
  testPhotos.hold = Promise.reject(new Error('damaged'));
  await expect(choosePhoto()).rejects.toThrow();
  expect(testPhotos.files.size).toBe(0);
});

test('cancelling gives nothing', async () => {
  testPhotos.cancels = true;
  expect(await takePhoto()).toBe('cancelled');
  expect(await choosePhoto()).toBe('cancelled');
});

test('the camera needs permission, the gallery does not', async () => {
  testPhotos.permission = { granted: false, canAskAgain: true };
  testPhotos.answer = { granted: false, canAskAgain: true };
  expect(await takePhoto()).toBe('notAllowed');
  testPhotos.answer = { granted: false, canAskAgain: false };
  expect(await takePhoto()).toBe('blocked');
  expect(testPhotos.options).toEqual([]);
  expect(await choosePhoto()).toHaveProperty('jpeg');
});

test('a photo survives Android closing the app', async () => {
  expect(await recoverPhoto()).toBeNull();
  testPhotos.pending = testPhotos.add();
  expect(await recoverPhoto()).toMatchObject({ jpeg: 'PHOTO2' });
  testPhotos.pending = { canceled: true, assets: null };
  expect(await recoverPhoto()).toBeNull();
  testPhotos.pending = { code: 'E', message: 'failed' } as never;
  expect(await recoverPhoto()).toBeNull();
});

test('deleting removes every photo, and nothing else', async () => {
  await deletePhotos();
  testPhotos.files.add('file:///cache/other/keep.jpg');
  testPhotos.add();
  await takePhoto();
  await deletePhotos();
  expect([...testPhotos.files]).toEqual(['file:///cache/other/keep.jpg']);
});

test('without a waiting result, the newest file the camera wrote is used', async () => {
  testPhotos.add();
  testPhotos.add();
  testPhotos.empty.add(testPhotos.add().assets?.[0].uri ?? '');
  expect(await recoverPhoto()).toHaveProperty('jpeg');
  expect(testPhotos.loads).toEqual([['file:///cache/ImagePicker/2.jpg', expect.anything()]]);
});

test('a camera that still seems open is opened again', async () => {
  testPhotos.stuck = true;
  expect(await takePhoto()).toHaveProperty('jpeg');
});
