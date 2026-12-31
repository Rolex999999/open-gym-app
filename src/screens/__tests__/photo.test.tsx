import { act } from '@testing-library/react-native';
import { renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Linking } from 'react-native';

import { getSetting } from '@/storage/settings';
import claudeReply from '@/test-support/aiReplies/claude.json';
import { testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { testPhotos } from '@/test-support/photoMocks';
import { testKeys } from '@/test-support/secureStoreMock';
import { startWith } from '@/test-support/startedDb';
import { press, type } from '@/test-support/ui';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));

const NOTE = 'Anything the photo can’t show?';
const READY = { setupSkipped: true, aiProvider: 'claude', aiAgreed: ['claude'] };
const realFetch = global.fetch;
const fetchMock = jest.fn();
let db: NodeDb;

const reply = (body: unknown, status = 200) => ({ status, text: async () => JSON.stringify(body) });
const noFood = reply({ ...claudeReply, content: [{ type: 'text', text: '{"foods":[]}' }] });
const shows = async (text: string | RegExp) =>
  expect(await screen.findByText(text)).toBeOnTheScreen();
const photo = () => screen.findByLabelText('Your food photo');
const open = async () => {
  await renderRouter('src/app', { initialUrl: '/add' });
  await press('Scan food with a photo');
};
const find = () => press('Find the food');
const sentText = (call = 0) => fetchMock.mock.calls[call][1].body as string;
/** An answer that comes when the test says so. */
const later = () => {
  let answer = (_: unknown) => {};
  fetchMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  return () => act(async () => answer(reply(claudeReply)));
};

beforeEach(async () => {
  fetchMock.mockReset().mockResolvedValue(reply(claudeReply));
  global.fetch = fetchMock;
  testKeys.saved.set('aiKey.claude', 'sk-SECRET');
  db = await startWith(READY);
});
afterEach(() => {
  global.fetch = realFetch;
  testStorage.open = openNodeDb;
  jest.restoreAllMocks();
});

test('without a key, the page explains what is needed', async () => {
  testKeys.saved.clear();
  await open();
  await shows('Photo scanning needs your own AI key. Search, barcodes and typing work without one.');
  expect(screen.queryByRole('button', { name: 'Take a photo' })).toBeNull();
  await press('Set up AI');
  await waitFor(() => expect(screen).toHavePathname('/ai-settings'));
});

test('nothing can be sent before agreeing', async () => {
  await startWith({ ...READY, aiAgreed: [] });
  await open();
  await shows(/^Your photo and note go to Claude \(Anthropic\)\./);
  expect(screen.queryByRole('button', { name: 'Find the food' })).toBeNull();
  await press('I agree');
  expect(await screen.findByRole('button', { name: 'Find the food' })).toBeDisabled();
});

test('a photo and a note are sent once, and lead to the review', async () => {
  await open();
  await press('Take a photo');
  await photo();
  await type(NOTE, '2 spoons of ghee');
  await find();
  await waitFor(() => expect(screen).toHavePathname('/scan-review'));
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(sentText()).toContain('PHOTO2');
  expect(sentText()).toContain('<note>2 spoons of ghee</note>');
});

test('a photo can come from the gallery', async () => {
  await open();
  await press('Choose a photo');
  await photo();
  expect(testPhotos.asked).toBe(0);
});

test('waiting can be cancelled, and the late answer changes nothing', async () => {
  const answer = later();
  await open();
  await press('Take a photo');
  await photo();
  await find();
  await shows('Looking at your food… This can take up to a minute.');
  expect(screen.queryByRole('button', { name: 'Take a photo' })).toBeNull();
  await press('Cancel');
  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  await answer();
  expect(screen).toHavePathname('/photo');
  expect(await screen.findByRole('button', { name: 'Find the food' })).toBeEnabled();
});

test('going back stops the request and deletes the photo', async () => {
  const answer = later();
  await open();
  await press('Take a photo');
  await photo();
  await find();
  await shows(/^Looking at your food/);
  await press('Back');
  expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
  await answer();
  expect(screen).toHavePathname('/add');
  await waitFor(() => expect(testPhotos.files.size).toBe(0));
});

test('leaving while the photo is made smaller leaves nothing behind', async () => {
  let finish = () => {};
  testPhotos.hold = new Promise<void>((resolve) => (finish = resolve));
  await open();
  await press('Take a photo');
  await waitFor(() => expect(testPhotos.files.size).toBe(1));
  await press('Back');
  await act(async () => finish());
  await waitFor(() => expect(testPhotos.files.size).toBe(0));
});

test('a new photo replaces the old one', async () => {
  await open();
  await press('Take a photo');
  await photo();
  await press('Take a photo');
  await waitFor(() => expect([...testPhotos.files]).toEqual(['file:///cache/ImageManipulator/4.jpg']));
  await find();
  await waitFor(() => expect(fetchMock).toHaveBeenCalled());
  expect(sentText()).toContain('PHOTO4');
});

test('a photo without food says so and saves nothing', async () => {
  fetchMock.mockResolvedValue(noFood);
  await open();
  await press('Take a photo');
  await photo();
  await find();
  await shows('No food was found in this photo. Try again with more light, or closer.');
  expect(screen).toHavePathname('/photo');
});

test('after an error, the photo and note are still there', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('x'));
  await open();
  await press('Take a photo');
  await photo();
  await type(NOTE, 'no sugar');
  await find();
  await shows('The AI could not be reached. Check your internet connection. The rest of Photo Gym works without it.');
  await photo();
  await find();
  await waitFor(() => expect(screen).toHavePathname('/scan-review'));
  expect(sentText(1)).toContain('no sugar');
});

test('refusing the camera leaves the gallery, then the settings', async () => {
  testPhotos.permission = { granted: false, canAskAgain: true };
  testPhotos.answer = { granted: false, canAskAgain: true };
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  await open();
  await press('Take a photo');
  await shows('The camera is not allowed. You can choose a photo instead.');
  testPhotos.answer = { granted: false, canAskAgain: false };
  await press('Allow camera');
  await press('Open settings');
  expect(openSettings).toHaveBeenCalled();
  await press('Choose a photo');
  await photo();
  expect(screen.queryByText(/not allowed/)).toBeNull();
});

test('a camera or photo that cannot be opened says so', async () => {
  testPhotos.broken = true;
  await open();
  await press('Take a photo');
  await shows('The camera could not be used. You can choose a photo instead.');
  await press('Choose a photo');
  await shows('This photo could not be opened. Try another one.');
});

test('after Android closed the app, the photo, note and day come back', async () => {
  await renderRouter('src/app', { initialUrl: '/add-food?date=2026-12-24&meal=dinner' });
  await press('Scan food with a photo');
  await type(NOTE, 'extra butter');
  let kept: unknown;
  testPhotos.whileOpen = async () => {
    kept = await getSetting(db, 'scanDraft', (v): v is object => v !== null, {});
  };
  await press('Take a photo');
  await photo();
  expect(kept).toEqual({
    note: 'extra butter',
    date: '2026-12-24',
    meal: 'dinner',
    at: expect.any(Number),
  });
  const after = await getSetting<unknown>(db, 'scanDraft', (v): v is unknown => true, 'none');
  expect(after).toBeNull();
  await screen.unmount();

  // The app starts again on Today, with the photo waiting.
  await startWith({ ...READY, scanDraft: kept });
  testPhotos.pending = testPhotos.add();
  await renderRouter('src/app', { initialUrl: '/' });
  await waitFor(() => expect(screen).toHavePathname('/photo'));
  await photo();
  expect(screen.getByLabelText(NOTE).props.value).toBe('extra butter');
});

test('photos left from last time are deleted when the app starts', async () => {
  testPhotos.add();
  await renderRouter('src/app', { initialUrl: '/' });
  await waitFor(() => expect(testPhotos.files.size).toBe(0));
  expect(screen).toHavePathname('/');
});

const DRAFT = { note: 'extra butter', date: '2026-12-24', meal: 'dinner' };

test('the photo comes back from the camera file when Android lost the result', async () => {
  await startWith({ ...READY, scanDraft: { ...DRAFT, at: Date.now() } });
  testPhotos.add();
  await renderRouter('src/app', { initialUrl: '/' });
  await waitFor(() => expect(screen).toHavePathname('/photo'));
  await photo();
  expect(screen.getByLabelText(NOTE).props.value).toBe('extra butter');
});

test('the note comes back even when no photo was taken', async () => {
  await startWith({ ...READY, scanDraft: { ...DRAFT, at: Date.now() } });
  await renderRouter('src/app', { initialUrl: '/' });
  await waitFor(() => expect(screen).toHavePathname('/photo'));
  expect((await screen.findByLabelText(NOTE)).props.value).toBe('extra butter');
  expect(screen.queryByLabelText('Your food photo')).toBeNull();
});

test('a scan from long ago is not brought back', async () => {
  await startWith({ ...READY, scanDraft: { ...DRAFT, at: Date.now() - 2 * 60 * 60 * 1000 } });
  testPhotos.add();
  await renderRouter('src/app', { initialUrl: '/' });
  await waitFor(() => expect(testPhotos.files.size).toBe(0));
  expect(screen).toHavePathname('/');
});

test('nothing else can be opened while the photo is being made small', async () => {
  let done = () => {};
  testPhotos.hold = new Promise<void>((resolve) => (done = resolve));
  await renderRouter('src/app', { initialUrl: '/add' });
  await press('Scan food with a photo');
  await press('Take a photo');
  expect(await screen.findByRole('button', { name: 'AI settings' })).toBeDisabled();
  await act(async () => done());
  await photo();
  expect(screen.getByRole('button', { name: 'AI settings' })).toBeEnabled();
});
