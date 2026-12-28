import { getLanguage, localeFor, t } from '@/i18n';
import { toDateString } from '@/nutrition/profile';

/** Local midnight at the start of the day. */
export const readDate = (date: string) => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export function addDays(date: string, days: number): string {
  const next = readDate(date);
  next.setDate(next.getDate() + days);
  return toDateString(next);
}

/**
 * Writes a date in the phone's language. It uses UTC on both sides, because after travelling the
 * phone's new time zone reaches this formatting before it reaches the rest of the app.
 */
function write(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(localeFor(getLanguage()), {
    ...options,
    timeZone: 'UTC',
    numberingSystem: 'latn',
    calendar: 'gregory',
  });
}

/** Such as "Thu". */
export const shortDay = (date: string): string => write(date, { weekday: 'short' });

/** Such as "April 17, 1996". */
export const writeDate = (date: string): string =>
  write(date, { year: 'numeric', month: 'long', day: 'numeric' });

/** Such as "December". */
export const monthName = (month: number): string =>
  write(`2000-${String(month).padStart(2, '0')}-01`, { month: 'long' });

/** Such as "Dec". */
export const shortMonth = (date: string): string => write(date, { month: 'short' });

const yearIfOther = (date: string, today: string) =>
  date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric';

/** Such as "December", with the year when it is another one. */
export const nameMonth = (date: string, today: string): string =>
  write(date, { month: 'long', year: yearIfOther(date, today) });

/** Such as "Thursday, December 24". */
export function formatDate(date: string, today: string): string {
  return write(date, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: yearIfOther(date, today),
  });
}

export function nameDay(date: string, today: string): string {
  if (date === today) return t('Today');
  return date === addDays(today, -1) ? t('Yesterday') : formatDate(date, today);
}

const DAY_MS = 86_400_000;

/** How many whole weeks of seven days, ending today, lie after this day. */
export const weeksBefore = (date: string, today: string): number =>
  Math.floor(Math.round((readDate(today).getTime() - readDate(date).getTime()) / DAY_MS) / 7);

export function nameWeek(weeksBack: number): string {
  if (weeksBack === 0) return t('Last 7 days');
  return weeksBack === 1 ? t('1 week earlier') : t('{n} weeks earlier', { n: weeksBack });
}
