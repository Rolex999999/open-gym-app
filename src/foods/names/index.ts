import { getLanguage, type Language } from '@/i18n';
import { readLanguage } from '@/i18n/translations';

import LIST from './list.json';

const made = new Map<Language, Map<string, readonly string[]>>();

/**
 * Everyday foods by their name in the basic food list. The first name is shown, the others are what
 * people may also type. Empty in English.
 */
export function namesFor(): Map<string, readonly string[]> {
  const language = getLanguage();
  let names = made.get(language);
  if (!names) {
    const lines = readLanguage(language)?.foods ?? [];
    names = new Map(lines.map((line, i) => [LIST[i], line.split('|')]));
    made.set(language, names);
  }
  return names;
}
