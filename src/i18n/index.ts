import { I18nManager } from 'react-native';

import { PLURALS } from './en';
import { isLanguage, isRightToLeft, LANGUAGES, pluralIndex, type Language } from './languages';
import { readLanguage } from './translations';

export * from './languages';

/** A text, or its forms for different numbers in the order of `pluralIndex`. */
export type Texts = Readonly<Record<string, string | readonly string[]>>;

/** One for the whole app. Changing it needs a restart of the pages, see `LanguageProvider`. */
let current: Language = 'en';
export const getLanguage = () => current;
export const setCurrentLanguage = (language: Language) => {
  current = language;
};

/** Runs something as if this language was chosen. */
export function inLanguage<T>(language: Language, work: () => T): T {
  const before = current;
  current = language;
  try {
    return work();
  } finally {
    current = before;
  }
}

/** Such as "en-IN". Empty when unknown. */
function phoneLocale(): string {
  const identifier = I18nManager.getConstants().localeIdentifier ?? '';
  // Android writes "zh_CN_#Hans", "hi__#Latn" without a country, and "in" for Indonesian.
  const [, language, country] = /^([a-z]{2,3})(?:[_-]([A-Z]{2}|\d{3}))?(?![a-z\d])/i.exec(identifier) ?? [];
  if (!language) return '';
  return [language === 'in' ? 'id' : language, country].filter(Boolean).join('-');
}

export function phoneLanguage(): Language {
  const [language] = phoneLocale().split('-');
  return isLanguage(language) ? language : 'en';
}

/** Languages whose dates a phone may not know, and the closest one it does. */
const CLOSEST: Partial<Record<Language, string[]>> = {
  hinglish: ['en-IN'],
  bho: ['bho', 'hi'],
  as: ['as', 'bn'],
  or: ['or', 'hi'],
  pt: ['pt-BR'],
  zh: ['zh-Hans'],
};

/** For dates and numbers. Undefined means the phone's own way. */
export function localeFor(language: Language): string[] | undefined {
  const phone = phoneLocale();
  if (phone === '' && language === 'en') return undefined;
  if (phone.split('-')[0] === language) return [phone, language];
  return CLOSEST[language] ?? [language];
}

/** What to tell an AI. Null for English, which needs no instruction. */
export function languageForAi(): string | null {
  if (current === 'en') return null;
  if (current === 'hinglish') return 'Hinglish, which is Hindi written in Latin letters';
  if (current === 'pt') return 'Brazilian Portuguese';
  if (current === 'zh') return 'Simplified Chinese';
  return LANGUAGES.find(({ code }) => code === current)?.english ?? null;
}

/** Always with the digits 0 to 9, which is also how numbers are typed. */
export const formatNumber = (n: number, options: Intl.NumberFormatOptions = {}): string =>
  n.toLocaleString(localeFor(current), { ...options, numberingSystem: 'latn' } as Intl.NumberFormatOptions);

const ARABIC_LETTERS = /[\u0600-\u06ff]/;

type Values = Readonly<Record<string, string | number>>;

/**
 * The text in the chosen language. The English text is the key, so a missing translation shows
 * English. Words after ## only tell translators where the text is used. `n` chooses the form.
 */
export function t(text: string, values?: Values): string {
  const n = values?.n;
  const pick = (found: string | readonly string[] | undefined, language: Language) =>
    typeof found === 'object' ? found[pluralIndex(language, typeof n === 'number' ? n : 2)] : found;
  const shown =
    pick(readLanguage(current)?.texts[text], current) ??
    pick(PLURALS[text], 'en') ??
    text.split('##')[0];
  const rightToLeft = isRightToLeft(current);
  // Invisible: the sentence runs from right to left, also when it starts with a Latin name.
  const start = rightToLeft && ARABIC_LETTERS.test(shown) ? '\u200f' : '';
  if (!values) return start + shown;
  return (
    start +
    shown.replace(/\{(\w+)\}/g, (whole, name: string) => {
      const value = values[name];
      if (value === undefined) return whole;
      const words = typeof value === 'number' ? formatNumber(value) : value;
      // Invisible too: "21 g" keeps its own order inside the sentence.
      return rightToLeft ? `\u2068${words}\u2069` : words;
    })
  );
}
