import { HelpText } from '@/components/FieldText';
import type { Day } from '@/diary/diaryStore';
import { addUpDay } from '@/diary/week';
import { NUTRIENTS } from '@/foods/food';
import { t } from '@/i18n';

/** Says when the totals of a day may be wrong, and why. */
export function DayNotes({ day }: { day: Day }) {
  const totals = addUpDay(day);
  const { unreadable } = day;
  return (
    <>
      {NUTRIENTS.some((key) => totals[key].atLeast) && (
        <HelpText>{t('Some foods have missing values, so totals may be higher.')}</HelpText>
      )}
      {unreadable > 0 && (
        <HelpText>
          {t('{n} items could not be read, so totals may be too low.', { n: unreadable })}
        </HelpText>
      )}
    </>
  );
}
