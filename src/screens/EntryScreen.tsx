import { useState } from 'react';

import { DeleteButton } from '@/components/DeleteButton';
import { ErrorText } from '@/components/FieldText';
import { useDay, useDiary } from '@/diary/DiaryProvider';
import type { Entry } from '@/diary/diaryStore';
import { useGoBack } from '@/hooks/useGoBack';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { t } from '@/i18n';

import { FoodForm } from './FoodScreen';
import { BodyText, Screen } from './Screen';

/** Changes or deletes a food that is already in the diary. */
export function EntryScreen({ id, date }: { id: number; date: string }) {
  const goBack = useGoBack();
  const day = useDay(date);
  const current = day?.entries.find((item) => item.id === id);
  // After deleting, the page still shows for a moment while it slides away.
  const [last, setLast] = useState(current);
  if (current && current !== last) setLast(current);
  const entry = current ?? last;

  return (
    <Screen title={entry?.food.name ?? t('Diary')} onBack={goBack}>
      {entry ? (
        <EntryForm entry={entry} onDone={goBack} />
      ) : (
        day && <BodyText>{t('This food is no longer in your diary.')}</BodyText>
      )}
    </Screen>
  );
}

function EntryForm({ entry, onDone }: { entry: Entry; onDone: () => void }) {
  const { change, remove } = useDiary();
  const { save, saving, failed } = useSave();
  return (
    <>
      <FoodForm
        food={entry.food}
        amount={entry.amount}
        meal={entry.meal}
        submitTitle={t('Save changes')}
        onSubmit={async (amount, meal) => {
          await change(entry.id, { amount, meal });
          onDone();
        }}
      />
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <DeleteButton
        question={t('Delete this food from your diary?')}
        disabled={saving}
        onDelete={() =>
          void save(async () => {
            await remove(entry.id);
            onDone();
          })
        }
      />
    </>
  );
}
