import { averageSteps, weekEnding } from '../days';

const TODAY = '2026-12-26';

test('a week is seven days, oldest first', () => {
  expect(weekEnding('2027-01-02')).toEqual([
    '2026-12-27',
    '2026-12-28',
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
  ]);
});

test('the average leaves out today and days without data', () => {
  const days = [
    { date: '2026-12-23', steps: 4000 },
    { date: '2026-12-24', steps: null },
    { date: '2026-12-25', steps: 6001 },
    { date: TODAY, steps: 100 },
  ];
  expect(averageSteps(days, TODAY)).toBe(5001);
  expect(averageSteps(days.slice(3), TODAY)).toBeNull();
  expect(averageSteps([{ date: '2026-12-25', steps: 0 }], TODAY)).toBe(0);
});
