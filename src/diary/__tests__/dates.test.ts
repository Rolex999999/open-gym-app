import { formatDate, shortDay } from '../dates';

test('names do not depend on the time zone, which can change while the app is open', () => {
  const format = jest.spyOn(Date.prototype, 'toLocaleDateString');
  expect(formatDate('2026-12-24', '2026-12-26')).toMatch(/24/);
  expect(shortDay('2026-12-24')).toBe('Thu');
  for (const [, options] of format.mock.calls) expect(options?.timeZone).toBe('UTC');
  expect(format).toHaveBeenCalledTimes(2);
  format.mockRestore();
});
