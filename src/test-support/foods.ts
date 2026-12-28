import type { Food } from '@/foods/food';

export const rice: Food = {
  name: 'Rice',
  brand: null,
  source: 'basic',
  barcode: null,
  unit: 'g',
  per: 100,
  nutrients: { calories: 130, proteinG: 2.7, carbsG: 28, sugarsG: null, fatG: 0.3 },
  portions: [{ label: '1 cup', amount: 160 }],
  prepared: false,
};

export const milk: Food = {
  ...rice,
  name: 'Milk',
  unit: 'ml',
  nutrients: { calories: 60, proteinG: 3, carbsG: 5, sugarsG: 5, fatG: 3 },
  portions: [],
};
