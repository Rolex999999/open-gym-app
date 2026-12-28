import { lastMonths } from '../months';

test('six months across a new year, oldest first', () => {
  expect(lastMonths('2027-02-28', 6)).toEqual([
    { first: '2026-09-01', last: '2026-09-30' },
    { first: '2026-10-01', last: '2026-10-31' },
    { first: '2026-11-01', last: '2026-11-30' },
    { first: '2026-12-01', last: '2026-12-31' },
    { first: '2027-01-01', last: '2027-01-31' },
    { first: '2027-02-01', last: '2027-02-28' },
  ]);
});

test('leap years, and the last day of a long month', () => {
  expect(lastMonths('2028-03-31', 2)).toEqual([
    { first: '2028-02-01', last: '2028-02-29' },
    { first: '2028-03-01', last: '2028-03-31' },
  ]);
});
