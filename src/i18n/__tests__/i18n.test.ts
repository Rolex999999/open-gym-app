import { I18nManager } from 'react-native';

import { measure } from '../measure';
import { formatNumber, inLanguage, isRightToLeft, LANGUAGES, localeFor, pluralIndex, phoneLanguage, t } from '..';

const phone = (localeIdentifier: string) =>
  jest.spyOn(I18nManager, 'getConstants').mockReturnValue({
    isRTL: false,
    doLeftAndRightSwapInRTL: true,
    localeIdentifier,
  });
afterEach(() => jest.restoreAllMocks());

test('English is the text itself, with values filled in', () => {
  expect(t('Save')).toBe('Save');
  expect(t('Your target: {steps}', { steps: '8,000 steps' })).toBe('Your target: 8,000 steps');
});

test('one and many', () => {
  expect(t('{n} days', { n: 1 })).toBe('1 day');
  expect(t('{n} days', { n: 2 })).toBe('2 days');
  expect(t('{n} days', { n: 1200 })).toBe('1,200 days');
});

test('a note for translators is not shown', () => {
  expect(t('Start##weight')).toBe('Start');
});

test('a value cannot be read as another placeholder', () => {
  expect(t('Repeat {food} today', { food: '{n} $& cake' })).toBe('Repeat {n} $& cake today');
});

test('an unknown text is shown as it is', () => {
  inLanguage('de', () => expect(t('Not a known text')).toBe('Not a known text'));
});

test.each([
  ['en', [1], [0, 2, 5]],
  ['hi', [0, 1], [2, 5]],
  ['fr', [0, 1], [2, 5]],
  ['de', [1], [0, 2]],
] as const)('%s has one and many', (code, one, many) => {
  for (const n of one) expect([n, pluralIndex(code, n)]).toEqual([n, 0]);
  for (const n of many) expect([n, pluralIndex(code, n)]).toEqual([n, 1]);
});

test('languages with more forms', () => {
  expect([1, 21, 2, 24, 5, 11, 12, 112].map((n) => pluralIndex('ru', n))).toEqual([0, 0, 1, 1, 2, 2, 2, 2]);
  expect([1, 2, 22, 5, 12, 21].map((n) => pluralIndex('pl', n))).toEqual([0, 1, 1, 2, 2, 2]);
  expect([0, 1, 2, 3, 10, 11, 99, 100, 103].map((n) => pluralIndex('ar', n))).toEqual([0, 1, 2, 3, 3, 4, 4, 5, 3]);
  expect([0, 1, 5].map((n) => pluralIndex('ja', n))).toEqual([0, 0, 0]);
});

test.each([
  ['ta_IN', 'ta'],
  ['pt_PT', 'pt'],
  ['zh_CN_#Hans', 'zh'],
  ['in_ID', 'id'],
  ['de-AT', 'de'],
  ['sw_KE', 'en'],
  ['hi__#Latn', 'hi'],
  ['en__#u-mu-celsius', 'en'],
  ['', 'en'],
  
])('a phone set to %s starts in %s', (identifier, code) => {
  phone(identifier);
  expect(phoneLanguage()).toBe(code);
});

test('dates keep the region of the phone when the language is the same', () => {
  phone('en_GB');
  expect(localeFor('en')).toContain('en-GB');
  expect(localeFor('de')).toEqual(['de']);
  // Not every phone knows Bhojpuri.
  expect(localeFor('bho')).toEqual(['bho', 'hi']);
});

test('a phone language without a country never breaks numbers and dates', () => {
  for (const identifier of ['en__#u-mu-celsius', 'hi__#Latn', 'de_', 'x']) {
    phone(identifier);
    for (const { code } of LANGUAGES) {
      expect(inLanguage(code, () => formatNumber(1.5))).toMatch(/^1[.,]5$/);
    }
  }
});

test('half portions have a form in every language', () => {
  for (const { code } of LANGUAGES.filter(({ code: c }) => c !== 'en')) {
    for (const n of [0.5, 1.5, 2.5]) {
      expect([code, Number.isInteger(pluralIndex(code, n))]).toEqual([code, true]);
    }
  }
  expect(pluralIndex('ru', 1.5)).toBe(1);
  expect(pluralIndex('pl', 2.5)).toBe(2);
  expect(pluralIndex('fr', 1.5)).toBe(0);
});

test('thirty languages, two from right to left', () => {
  expect(LANGUAGES).toHaveLength(30);
  expect(new Set(LANGUAGES.map(({ code }) => code)).size).toBe(30);
  expect(LANGUAGES.filter(({ code }) => isRightToLeft(code)).map(({ code }) => code)).toEqual(['ur', 'ar']);
});

describe('Latin words and numbers inside Urdu and Arabic', () => {
  const RLM = '\u200f';
  test('a sentence runs from right to left, also when it starts with a Latin name', () => {
    inLanguage('ur', () => {
      expect(t('Welcome to Photo Gym').startsWith(RLM)).toBe(true);
      expect(t('{n} days', { n: 3 }).startsWith(RLM)).toBe(true);
    });
  });

  test('a number and its unit stay together in their own order', () => {
    inLanguage('ur', () => {
      const amount = measure(21, 'g');
      expect(amount.replace(/[\u2066-\u2069\u200f]/g, '')).toBe('21 g');
      expect(amount.startsWith(RLM)).toBe(false);
      expect(t('At least {x}', { x: amount })).toContain(`\u2068${amount}\u2069`);
    });
  });

  test('other languages have no invisible marks', () => {
    for (const { code } of LANGUAGES.filter(({ code: c }) => !isRightToLeft(c))) {
      const text = inLanguage(code, () => t('At least {x}', { x: measure(21, 'g') }));
      expect(text).not.toMatch(/[\u200e\u200f\u2066-\u2069]/);
    }
  });
});
