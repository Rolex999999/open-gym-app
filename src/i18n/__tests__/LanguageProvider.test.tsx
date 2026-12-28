import { reloadAppAsync } from '../reload';
import { useEffect } from 'react';
import { I18nManager, Text } from 'react-native';
import { render, screen, waitFor, act } from '@testing-library/react-native';

import { StorageProvider } from '@/storage/StorageProvider';
import { getSetting } from '@/storage/settings';
import { testStorage } from '@/test-support/expoSqliteMock';
import { openNodeDb, type NodeDb } from '@/test-support/nodeDb';
import { startWith } from '@/test-support/startedDb';

import { getLanguage, isLanguage, setCurrentLanguage, type Language } from '..';
import { useLanguage } from '../LanguageProvider';

jest.mock('expo-sqlite', () => jest.requireActual('@/test-support/expoSqliteMock'));
jest.mock('../reload', () => ({ reloadAppAsync: jest.fn(async () => {}) }));

let db: NodeDb;
let choose: (language: Language) => Promise<void>;
const saved = () => getSetting<Language>(db, 'language', isLanguage, 'en');
const phone = (localeIdentifier: string, isRTL = false) =>
  jest
    .spyOn(I18nManager, 'getConstants')
    .mockReturnValue({ isRTL, doLeftAndRightSwapInRTL: true, localeIdentifier });

function Page() {
  const language = useLanguage();
  useEffect(() => {
    choose = language.choose;
  });
  return <Text testID="page">{`${getLanguage()} ${language.chosen}`}</Text>;
}
const open = async () => {
  await render(
    <StorageProvider>
      <Page />
    </StorageProvider>,
  );
};
const shows = (text: string) =>
  waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent(text));

beforeEach(async () => {
  jest.mocked(reloadAppAsync).mockClear();
  jest.spyOn(I18nManager, 'forceRTL').mockImplementation(() => {});
  jest.spyOn(I18nManager, 'allowRTL').mockImplementation(() => {});
  db = await startWith({});
});
afterEach(() => {
  jest.restoreAllMocks();
  testStorage.open = openNodeDb;
  setCurrentLanguage('en');
});

test('starts in the language of the phone, without counting as a choice', async () => {
  phone('ta_IN');
  await open();
  await shows('ta false');
});

test('a choice is saved, shown at once and there after a restart', async () => {
  phone('en_IN');
  await open();
  await shows('en false');
  await act(() => choose('de'));
  await shows('de true');
  expect(await saved()).toBe('de');
  expect(reloadAppAsync).not.toHaveBeenCalled();
});

test('Urdu turns the layout around and restarts the app once', async () => {
  phone('en_IN');
  await open();
  await shows('en false');
  await act(() => choose('ur'));
  expect(I18nManager.forceRTL).toHaveBeenLastCalledWith(true);
  expect(reloadAppAsync).toHaveBeenCalledTimes(1);
  expect(await saved()).toBe('ur');
});

test('English on an Arabic phone runs from left to right', async () => {
  phone('ar_EG', true);
  await open();
  await shows('ar false');
  await act(() => choose('en'));
  expect(I18nManager.allowRTL).toHaveBeenLastCalledWith(false);
  expect(I18nManager.forceRTL).toHaveBeenLastCalledWith(false);
  expect(reloadAppAsync).toHaveBeenCalledTimes(1);
});

test('a restored language in the other direction restarts once, never again and again', async () => {
  phone('en_IN');
  db = await startWith({ language: 'ar' });
  await open();
  await waitFor(() => expect(reloadAppAsync).toHaveBeenCalledTimes(1));
  // The phone did not turn around. The app must open anyway.
  jest.mocked(reloadAppAsync).mockClear();
  await screen.unmount();
  await open();
  await shows('ar true');
  expect(reloadAppAsync).not.toHaveBeenCalled();
});

test('a choice that cannot be saved changes nothing', async () => {
  phone('en_IN');
  await open();
  await shows('en false');
  jest.spyOn(db, 'runAsync').mockRejectedValueOnce(new Error('full'));
  await act(() => expect(choose('de')).rejects.toThrow('full'));
  expect(getLanguage()).toBe('en');
});

test('closed while turning around: the next start finishes it', async () => {
  phone('en_IN');
  db = await startWith({ language: 'ar', turnedFor: 'ar' });
  await open();
  await shows('ar true');
  expect(I18nManager.forceRTL).toHaveBeenLastCalledWith(true);
});

test('English stays from left to right when the phone turns Arabic later', async () => {
  phone('en_IN');
  await open();
  await shows('en false');
  await act(() => choose('en'));
  await shows('en true');
  await screen.unmount();
  phone('ar_EG', true);
  await open();
  await waitFor(() => expect(reloadAppAsync).toHaveBeenCalledTimes(1));
  expect(I18nManager.forceRTL).toHaveBeenLastCalledWith(false);
});

test('without a choice, the pages run the way of the language that is shown', async () => {
  // Left over from Urdu, before everything was deleted.
  phone('en_IN', true);
  await open();
  await waitFor(() => expect(reloadAppAsync).toHaveBeenCalledTimes(1));
  expect(I18nManager.forceRTL).toHaveBeenLastCalledWith(false);
});
