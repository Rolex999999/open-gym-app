import { useState } from 'react';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/FieldText';
import { NumberField } from '@/components/TextField';
import { useGoBack } from '@/hooks/useGoBack';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { t } from '@/i18n';
import { measure } from '@/i18n/measure';
import { isWithin, LIMITS } from '@/nutrition/profile';
import { KG_PER_LB, readWeight, showWeight, WEIGHT_ERROR, type Units } from '@/nutrition/units';
import { useProfile } from '@/profile/ProfileProvider';
import { lowestGoal } from '@/weight/weight';

import { BodyText, Screen } from './Screen';
import { SetupPrompt } from './TargetNotes';

export function GoalWeightScreen() {
  const goBack = useGoBack();
  const { profile, targets } = useProfile();
  return (
    <Screen title={t('Goal weight')} onBack={goBack}>
      {!profile ? (
        <SetupPrompt />
      ) : targets?.nutrition ? (
        <GoalForm heightCm={profile.heightCm} />
      ) : (
        <BodyText>
          {t('Photo Gym does not set a goal weight for you. Your doctor or dietitian can help.')}
        </BodyText>
      )}
    </Screen>
  );
}

const nameLowest = (kg: number, units: Units) =>
  units === 'imperial' ? measure(Math.ceil(kg / KG_PER_LB), 'lb') : measure(kg, 'kg');

function GoalForm({ heightCm }: { heightCm: number }) {
  const goBack = useGoBack();
  const { units, goal: saved, saveGoal } = useProfile();
  const { save, saving, failed } = useSave();
  const shown = saved ? showWeight(saved.kg, units) : '';
  const [text, setText] = useState(shown);
  const [showError, setShowError] = useState(false);
  // Pounds are shown rounded, so an unchanged number keeps the exact goal.
  const kg = saved && text === shown ? saved.kg : readWeight(text, units);
  const lowest = lowestGoal(heightCm);
  const error =
    kg === null || !isWithin(kg, LIMITS.weightKg)
      ? t(WEIGHT_ERROR[units])
      : kg < lowest
        ? t(
            'For your height, the lowest goal Photo Gym accepts is {weight}. For less, talk to a doctor or dietitian.',
            { weight: nameLowest(lowest, units) },
          )
        : undefined;
  const store = (goal: number | null) =>
    void save(async () => {
      await saveGoal(goal);
      goBack();
    });

  return (
    <>
      <NumberField
        label={units === 'metric' ? t('Goal weight (kg)') : t('Goal weight (lb)')}
        help={t('Your calories and steps follow your goal weight.')}
        value={text}
        onChangeText={setText}
        error={showError ? error : undefined}
      />
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button
        title={t('Save')}
        primary
        disabled={saving}
        onPress={() => {
          setShowError(true);
          if (!error) store(kg);
        }}
      />
      {saved && (
        <Button title={t('Remove goal')} disabled={saving} onPress={() => store(null)} />
      )}
    </>
  );
}
