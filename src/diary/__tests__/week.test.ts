import { averageDay, countStreak, dayState, weekOf } from '@/diary/week';
import { rice } from '@/test-support/foods';

const TODAY = '2026-12-26';

test('a week runs from Monday to Sunday', () => {
  const week = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', TODAY, '2026-12-27'];
  expect(weekOf(TODAY)).toEqual(week);
  expect(weekOf('2026-12-21')).toEqual(week);
  expect(weekOf('2026-12-27')).toEqual(week);
  expect(weekOf('2026-12-28')[0]).toBe('2026-12-28');
});

test.each([
  [[], 0],
  [[TODAY], 1],
  [['2026-12-24', '2026-12-25', TODAY], 3],
  // Today is not over, so an empty today does not end a streak.
  [['2026-12-24', '2026-12-25'], 2],
  [['2026-12-24'], 0],
  [['2026-12-23', '2026-12-25', TODAY], 2],
])('the streak of %j is %s', (dates, streak) => {
  expect(countStreak(new Set(dates), TODAY)).toBe(streak);
});

test.each([
  [null, 2000, 'empty'],
  [1799, 2000, 'logged'],
  [1800, 2000, 'close'],
  [2200, 2000, 'close'],
  [2201, 2000, 'logged'],
  [2000, null, 'logged'],
] as const)('%s kcal of %s is %s', (calories, target, state) => {
  expect(dayState(calories, target)).toBe(state);
});

test('the average leaves out today and days without food', () => {
  const eat = (date: string, amount: number) => ({
    entries: [{ id: 1, date, meal: 'lunch' as const, food: rice, amount }],
    unreadable: 0,
  });
  const days = new Map([
    ['2026-12-24', eat('2026-12-24', 100)],
    ['2026-12-25', eat('2026-12-25', 300)],
    [TODAY, eat(TODAY, 5000)],
  ]);
  const average = averageDay(days, TODAY);
  expect(average).toMatchObject({ days: 2, totals: { calories: { value: 260, atLeast: false } } });
  expect(average?.totals.sugarsG.atLeast).toBe(true);
  expect(averageDay(new Map([[TODAY, eat(TODAY, 1)]]), TODAY)).toBeNull();
});
