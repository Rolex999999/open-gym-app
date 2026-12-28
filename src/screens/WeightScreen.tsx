import { useState } from 'react';

import { Button } from '@/components/Button';
import { DayPicker } from '@/components/DayPicker';
import { DeleteButton } from '@/components/DeleteButton';
import { ErrorText, HelpText } from '@/components/FieldText';
import { NumberField } from '@/components/TextField';
import { nameDay } from '@/diary/dates';
import { useGoBack } from '@/hooks/useGoBack';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { useToday } from '@/hooks/useToday';
import { t } from '@/i18n';
import { isWithin, LIMITS } from '@/nutrition/profile';
import { readWeight, showWeight, WEIGHT_ERROR } from '@/nutrition/units';
import { useProfile } from '@/profile/ProfileProvider';

import { Heading, Screen } from './Screen';

export function WeightScreen() {
  const today = useToday();
  const [date, setDate] = useState(today);
  return (
    <Screen title={t('Log weight')} onBack={useGoBack()}>
      <Heading>{nameDay(date, today)}</Heading>
      <DayPicker date={date} today={today} onChange={setDate} />
      <WeightForm key={date} date={date} />
    </Screen>
  );
}

function WeightForm({ date }: { date: string }) {
  const goBack = useGoBack();
  const { units, weights, profile, saveWeight, removeWeight } = useProfile();
  const { save, saving, failed } = useSave();
  // Kept from the start, so the field does not change under the person while saving.
  const [logged] = useState(() => weights.find((weight) => weight.date === date) ?? null);
  const shown = logged ? showWeight(logged.kg, units) : '';
  const [text, setText] = useState(shown);
  const [showError, setShowError] = useState(false);
  // Pounds are shown rounded, so an unchanged number keeps the exact weight.
  const kg = logged && text === shown ? logged.kg : readWeight(text, units);
  const ok = isWithin(kg, LIMITS.weightKg);

  return (
    <>
      <NumberField
        label={units === 'metric' ? t('Weight (kg)') : t('Weight (lb)')}
        value={text}
        onChangeText={setText}
        error={showError && !ok ? t(WEIGHT_ERROR[units]) : undefined}
      />
      {profile && <HelpText>{t('Your newest weight also updates your profile and targets.')}</HelpText>}
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button
        title={t('Save')}
        primary
        disabled={saving}
        onPress={() => {
          setShowError(true);
          if (kg === null || !ok) return;
          void save(async () => {
            await saveWeight(date, kg);
            goBack();
          });
        }}
      />
      {logged && (
        <DeleteButton
          question={t('Delete this weight?')}
          confirmTitle={t('Delete weight')}
          disabled={saving}
          onDelete={() =>
            void save(async () => {
              await removeWeight(date);
              goBack();
            })
          }
        />
      )}
    </>
  );
}
