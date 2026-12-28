import {
  bmiGroup,
  bmiOf,
  changeOver,
  describeChange,
  formatWeight,
  goalShare,
  lowestGoal,
  since,
  thin,
  shouldCelebrate,
} from '@/weight/weight';

const TODAY = '2026-12-26';
const log = [
  { date: '2026-11-01', kg: 82 },
  { date: '2026-12-19', kg: 81 },
  { date: '2026-12-25', kg: 80.4 },
];

test('a change starts from the last weight on or before that day', () => {
  expect(changeOver(log, 7, TODAY)).toBeCloseTo(-0.6);
  expect(changeOver(log, 30, TODAY)).toBeCloseTo(-1.6);
  expect(changeOver(log, null, TODAY)).toBeCloseTo(-1.6);
});

test('without an older weight there is no change to show', () => {
  expect(changeOver(log, 90, TODAY)).toBeNull();
  expect(changeOver([], 3, TODAY)).toBeNull();
  // Nothing was measured in those days, which is not the same as no change.
  expect(changeOver(log.slice(0, 2), 3, TODAY)).toBeNull();
  expect(changeOver(log.slice(0, 1), 3, TODAY)).toBeNull();
  expect(changeOver(log.slice(2), null, TODAY)).toBeNull();
});

test.each([
  [-0.6, 'metric', '−0.6 kg'],
  [1.25, 'metric', '+1.3 kg'],
  [0.04, 'metric', 'No change'],
  [-1, 'imperial', '−2.2 lb'],
  [null, 'metric', 'Not enough data'],
] as const)('%s in %s is %s', (kg, units, text) => {
  expect(describeChange(kg, units)).toBe(text);
});

test('weights follow the units', () => {
  expect(formatWeight(72.5, 'metric')).toBe('72.5 kg');
  expect(formatWeight(72, 'imperial')).toBe('159 lb');
});

test.each([
  [80, 80, 70, 0],
  [80, 75, 70, 0.5],
  [80, 69, 70, 1],
  [80, 85, 70, 0],
  [60, 65, 70, 0.5],
  [70, 70, 70, 1],
  [70, 72, 70, 0],
])('from %s, now %s, to %s is %s', (start, now, goal, share) => {
  expect(goalShare(start, now, goal)).toBeCloseTo(share);
});

test.each([
  [18.4, 'Underweight'],
  [18.5, 'Healthy'],
  [24.9, 'Healthy'],
  [25, 'Overweight'],
  [30, 'Obese'],
])('BMI %s is %s', (bmi, name) => {
  expect(bmiGroup(bmi)).toBe(name);
});

test('BMI and the lowest goal weight', () => {
  expect(bmiOf(80, 180)).toBeCloseTo(24.69);
  // Rounded up, so the shown number is itself allowed.
  expect(lowestGoal(180)).toBe(60);
  expect(bmiOf(lowestGoal(173), 173)).toBeGreaterThanOrEqual(18.5);
});

test('a period keeps only its own weights', () => {
  expect(since(log, 7, TODAY)).toEqual(log.slice(1));
  expect(since(log, null, TODAY)).toEqual(log);
});

test('many weights are averaged into fewer points, first and last included', () => {
  const many = Array.from({ length: 1000 }, (_, i) => ({ day: i, kg: 80 + (i % 2) }));
  const points = thin(many, 60);
  expect(points.length).toBeLessThanOrEqual(60);
  expect(points[0]).toEqual(many[0]);
  expect(points.at(-1)).toEqual(many[999]);
  expect(thin(many.slice(0, 5), 60)).toEqual(many.slice(0, 5));
});

describe('a reached goal is celebrated', () => {
  const lose = { kg: 72, startKg: 80 };
  const log = (...kgs: number[]) => kgs.map((kg, i) => ({ date: `2026-12-0${i + 1}`, kg }));

  test('when the newest weight gets there, down or up', () => {
    expect(shouldCelebrate(lose, log(80, 72.1), 175)).toBe(false);
    expect(shouldCelebrate(lose, log(80, 72), 175)).toBe(true);
    expect(shouldCelebrate(lose, log(80, 71, 73), 175)).toBe(false);
    expect(shouldCelebrate({ kg: 70, startKg: 60 }, log(60, 69), 175)).toBe(false);
    expect(shouldCelebrate({ kg: 70, startKg: 60 }, log(60, 71), 175)).toBe(true);
    expect(shouldCelebrate(lose, [], 175)).toBe(false);
  });

  test('not when nothing had to change, and not below a healthy weight', () => {
    expect(shouldCelebrate({ kg: 72, startKg: 72 }, log(72), 175)).toBe(false);
    expect(shouldCelebrate(lose, log(80, 55), 175)).toBe(false);
  });

  test('once, also when the weight goes a little up and down', () => {
    const done = { ...lose, celebratedOn: '2026-12-02' };
    expect(shouldCelebrate(done, log(80, 72), 175)).toBe(false);
    expect(shouldCelebrate(done, log(80, 72, 72.5, 71.9), 175)).toBe(false);
  });

  test('again when the first time was a typing mistake', () => {
    const done = { ...lose, celebratedOn: '2026-12-02' };
    expect(shouldCelebrate(done, log(80, 79, 72), 175)).toBe(true);
  });
});
