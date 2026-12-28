import type { Texts } from '.';

/** English texts with a different form for one: [one, many]. All other texts are their own key. */
export const PLURALS: Texts = {
  '{n} days': ['{n} day', '{n} days'],
  '{n} steps': ['{n} step', '{n} steps'],
  '{n} servings': ['{n} serving', '{n} servings'],
  '{n} damaged items could not be included.': [
    '{n} damaged item could not be included.',
    '{n} damaged items could not be included.',
  ],
  '{n} damaged items in this file will be left out.': [
    '{n} damaged item in this file will be left out.',
    '{n} damaged items in this file will be left out.',
  ],
  '{n} items could not be read, so totals may be too low.': [
    '{n} item could not be read, so totals may be too low.',
    '{n} items could not be read, so totals may be too low.',
  ],
  'Average of {n} finished days with food.': [
    'Average of {n} finished day with food.',
    'Average of {n} finished days with food.',
  ],
  '{n} foods could not be read. Add them yourself.': [
    '{n} food could not be read. Add it yourself.',
    '{n} foods could not be read. Add them yourself.',
  ],
  '{n} sets': ['{n} set', '{n} sets'],
  '{n} reps': ['{n} rep', '{n} reps'],
  'Add {n} exercises': ['Add {n} exercise', 'Add {n} exercises'],
  '{n} sets are not ticked and will be left out.': [
    '{n} set is not ticked and will be left out.',
    '{n} sets are not ticked and will be left out.',
  ],
  '{n} weeks earlier': ['{n} week earlier', '{n} weeks earlier'],
};

/** Texts that the code puts together, so `scripts/collect-texts.js` cannot find them. */
export const EXTRA_TEXTS = [
  ...['kcal', 'g', 'ml', 'kg', 'lb', 'cm', 'ft', 'in'].map((unit) => `{x} ${unit}`),
  ...['breakfast', 'lunch', 'dinner', 'snacks'],
  ...['grams', 'millilitres', 'servings'].map((unit) => `How many ${unit}`),
  ...['Grams', 'Millilitres', 'Servings'].map((unit) => `${unit} of {food}`),
  'Sugars (g)',
  ...['checking', 'ready', 'not working'],
  ...['costs less', 'costs least', 'costs more'],
  'OpenRouter, which passes them to the company that runs the model',
  ...['Milk', 'Eggs', 'Peanuts', 'Tree nuts', 'Fish', 'Shellfish', 'Wheat', 'Soy', 'Sesame'],
  ...['chicken', 'eggs', 'lentils (dal)', 'fish', 'paneer', 'chickpeas (chana)', 'tofu'],
  ...['plain yogurt (curd)', 'kidney beans (rajma)', 'soy chunks'],
];
