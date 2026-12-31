import { ALLERGENS } from '@/nutrition/profile';
import { PROVIDERS } from '@/ai/providers';
import { searchLocalNames } from '@/foods/basicSearch';
import { namesFor } from '@/foods/names';
import { proteinFoods } from '@/recommendations/proteinFoods';

import { inLanguage, LANGUAGES, pluralForms, t, type Texts } from '..';
import { EXTRA_TEXTS, PLURALS } from '../en';
import { languagesReady, readLanguage } from '../translations';

const { collectTexts } = jest.requireActual<{
  collectTexts(): { used: Set<string>; lists: Set<string>; loose: string[] };
}>('../../../scripts/collect-texts');

const { used, lists, loose } = collectTexts();
/** Not shown to people. */
const INTERNAL = ['AiError', 'failed'];
const ALL = [...new Set([...used, ...lists, ...EXTRA_TEXTS])].filter((x) => !INTERNAL.includes(x));

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();

test('no page has a text that cannot be translated', () => {
  expect(loose.filter((found) => !/`AI: |}rad`|}deg`|`muscle-|`own-/.test(found))).toEqual([]);
});

test('texts with forms for one and many are in use', () => {
  expect(Object.keys(PLURALS).filter((text) => !ALL.includes(text))).toEqual([]);
});

test('texts from data are known', () => {
  const fromData = [
    ...ALLERGENS.map((name) => name[0].toUpperCase() + name.slice(1)),
    ...Object.values(PROVIDERS).flatMap(({ models }) => models.flatMap(({ note }) => note ?? [])),
    ...Array.from({ length: 10 }, (_, day) => proteinFoods('none', [], `2026-12-${10 + day}`)).flat(),
  ];
  expect(fromData.filter((text) => !ALL.includes(text))).toEqual([]);
});

/** Names, units and words that are the same in many languages. */
const MAY_STAY = /^(\{\w+\}|[\s(),:.%+-]|Open Food Facts|OpenRouter|Photo Gym|AI|API|BMI|Health Connect|Play Store|Google Drive|kcal|kg|lb|ml|g)*$/;

test('every language but English has a file', () => {
  expect(['en', ...languagesReady].sort()).toEqual(LANGUAGES.map(({ code }) => code).sort());
});

describe.each(languagesReady)('%s', (code) => {
  const texts: Texts = readLanguage(code)?.texts ?? {};

  test('has every text and nothing old', () => {
    expect(ALL.filter((text) => !(text in texts))).toEqual([]);
    expect(Object.keys(texts).filter((text) => !ALL.includes(text))).toEqual([]);
  });

  test('keeps the values, and has a form for each number', () => {
    const wrong = Object.entries(texts).filter(([text, found]) => {
      const forms = typeof found === 'string' ? [found] : found;
      if (typeof found !== 'string' && forms.length !== pluralForms(code)) return true;
      return forms.some((form) => {
        // "One day" may be written without the number.
        const missing = placeholders(form) !== placeholders(text);
        const withoutN = placeholders(form) === placeholders(text.replaceAll('{n}', ''));
        return form.trim() === '' || (missing && !(typeof found !== 'string' && withoutN));
      });
    });
    expect(wrong).toEqual([]);
  });

  test('counts in its own way', () => {
    for (const text of Object.keys(PLURALS)) {
      if (pluralForms(code) > 1) expect([text, typeof texts[text]]).toEqual([text, 'object']);
    }
  });

  test('has no long English left', () => {
    const same = Object.entries(texts).filter(
      ([text, found]) => found === text && !MAY_STAY.test(text) && text.split(' ').length > 3,
    );
    expect(same).toEqual([]);
  });

  test('a text can be shown with its values', () => {
    inLanguage(code, () => {
      expect(t('{n} days', { n: 5 })).toMatch(/5/);
      expect(t('{x} left', { x: '7 kcal' })).toMatch(/7 kcal/);
    });
  });

  test('everyday foods are found by their name', () => {
    inLanguage(code, () => {
      const wrong = [...namesFor()].filter(
        ([, [shown]]) => !searchLocalNames(shown).slice(0, 3).some(({ name }) => name === shown),
      );
      expect(namesFor().size).toBe(149);
      expect(wrong).toEqual([]);
    });
  });
});
