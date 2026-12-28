import { describeProgress } from '@/nutrition/progress';

test.each([
  [1240, false, 2760, 'kcal', '1,240 of 2,760 kcal', '1,520 kcal left', 1240 / 2760],
  [45, true, 128, 'g', 'At least 45 of 128 g', 'Up to 83 g left', 45 / 128],
  [2960, false, 2760, 'kcal', '2,960 of 2,760 kcal', '200 kcal over', 1],
  [140, true, 128, 'g', 'At least 140 of 128 g', 'At least 12 g over', 1],
  [1240, false, null, 'kcal', '1,240 kcal', null, null],
  [1240, true, null, 'kcal', 'At least 1,240 kcal', null, null],
  [128, false, 128, 'g', '128 of 128 g', '0 g left', 1],
  [0, false, 0, 'g', '0 of 0 g', '0 g left', 0],
  [127.6, false, 128, 'g', '128 of 128 g', '0 g left', 127.6 / 128],
] as const)('%d (at least: %s) of %s %s', (value, atLeast, target, unit, eaten, left, share) => {
  expect(describeProgress({ value, atLeast }, target, unit)).toEqual({ eaten, left, share });
});
