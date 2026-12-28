import type { Texts } from '..';
import type { Language } from '../languages';

type LanguageFile = { texts: Texts; foods: readonly string[] };

/** Each file is read only when its language is used, so many languages do not slow the start. */
const FILES: Partial<Record<Language, () => LanguageFile>> = {
  hi: () => require('./hi') as LanguageFile,
  hinglish: () => require('./hinglish') as LanguageFile,
  bn: () => require('./bn') as LanguageFile,
  mr: () => require('./mr') as LanguageFile,
  te: () => require('./te') as LanguageFile,
  ta: () => require('./ta') as LanguageFile,
  gu: () => require('./gu') as LanguageFile,
  ur: () => require('./ur') as LanguageFile,
  kn: () => require('./kn') as LanguageFile,
  or: () => require('./or') as LanguageFile,
  ml: () => require('./ml') as LanguageFile,
  pa: () => require('./pa') as LanguageFile,
  as: () => require('./as') as LanguageFile,
  bho: () => require('./bho') as LanguageFile,
  es: () => require('./es') as LanguageFile,
  pt: () => require('./pt') as LanguageFile,
  fr: () => require('./fr') as LanguageFile,
  de: () => require('./de') as LanguageFile,
  it: () => require('./it') as LanguageFile,
  nl: () => require('./nl') as LanguageFile,
  pl: () => require('./pl') as LanguageFile,
  ru: () => require('./ru') as LanguageFile,
  tr: () => require('./tr') as LanguageFile,
  ar: () => require('./ar') as LanguageFile,
  id: () => require('./id') as LanguageFile,
  vi: () => require('./vi') as LanguageFile,
  ja: () => require('./ja') as LanguageFile,
  ko: () => require('./ko') as LanguageFile,
  zh: () => require('./zh') as LanguageFile,
};

export const languagesReady = Object.keys(FILES) as Language[];

/** Null for English, whose texts are in the code itself. */
export const readLanguage = (language: Language): LanguageFile | null => FILES[language]?.() ?? null;
