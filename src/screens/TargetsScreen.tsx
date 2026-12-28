import { useState } from 'react';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/FieldText';
import { NumberField } from '@/components/TextField';
import { useGoBack } from '@/hooks/useGoBack';
import { t } from '@/i18n';
import type { Sex } from '@/nutrition/profile';
import {
  EDIT_LIMITS,
  minimumCalories,
  type TargetEdits,
  type Targets,
} from '@/nutrition/targets';
import { parseWholeNumber } from '@/nutrition/units';
import { useProfile } from '@/profile/ProfileProvider';

import { BodyText, Screen } from './Screen';
import { SetupPrompt, TargetNotes } from './TargetNotes';

type Key = keyof typeof EDIT_LIMITS;

const LABELS: Record<Key, string> = {
  calories: 'Calories (kcal)',
  proteinG: 'Protein (g)',
  carbsG: 'Carbs (g)',
  fatG: 'Fat (g)',
  steps: 'Steps',
};
const KEYS = Object.keys(LABELS) as Key[];

const SAVE_FAILED =
  'Your targets could not be saved. Check that your phone has free space, then try again.';

function findError(key: Key, text: string, sex: Sex): string | undefined {
  const value = parseWholeNumber(text);
  const max = EDIT_LIMITS[key].max;
  const min = key === 'calories' ? minimumCalories(sex) : EDIT_LIMITS[key].min;
  if (value !== null && value >= min && value <= max) return undefined;
  if (key === 'calories' && value !== null && value < min) {
    return t('Enter at least {min} kcal.', { min });
  }
  return t('Enter a number from {min} to {max}.', { min, max });
}

export function TargetsScreen() {
  const { profile, targets } = useProfile();
  const goBack = useGoBack();

  return (
    <Screen title={t('Daily targets')} onBack={goBack}>
      {profile && targets ? (
        <TargetsForm sex={profile.sex} targets={targets} onDone={goBack} />
      ) : (
        <SetupPrompt />
      )}
    </Screen>
  );
}

type FormProps = { sex: Sex; targets: Targets; onDone: () => void };

function TargetsForm({ sex, targets, onDone }: FormProps) {
  const { edits, saveEdits } = useProfile();
  const current: TargetEdits = { ...targets.nutrition, steps: targets.steps };
  const keys = KEYS.filter((key) => current[key] !== undefined);

  /** Only what the user typed. Everything else keeps following the profile. */
  const [typed, setTyped] = useState<Partial<Record<Key, string>>>({});
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const isChanged = (key: Key) =>
    typed[key] !== undefined && parseWholeNumber(typed[key]) !== current[key];
  const errorFor = (key: Key) =>
    isChanged(key) ? findError(key, typed[key] ?? '', sex) : undefined;

  const store = async (next: TargetEdits) => {
    setSaving(true);
    setSaveFailed(false);
    try {
      await saveEdits(next);
      onDone();
    } catch {
      setSaveFailed(true);
      setSaving(false);
    }
  };

  const save = () => {
    setShowErrors(true);
    if (keys.some(errorFor)) return;
    const next = { ...edits };
    for (const key of keys.filter(isChanged)) next[key] = parseWholeNumber(typed[key] ?? '') ?? undefined;
    void store(next);
  };

  return (
    <>
      <TargetNotes notes={targets.notes} />
      {targets.nutrition && (
        <BodyText>{t('Numbers you do not change adjust to your profile and calories.')}</BodyText>
      )}
      {keys.map((key) => (
        <NumberField
          key={key}
          label={t(LABELS[key])}
          value={typed[key] ?? String(current[key])}
          onChangeText={(text) => setTyped({ ...typed, [key]: text })}
          error={showErrors ? errorFor(key) : undefined}
        />
      ))}
      {showErrors && keys.some(errorFor) && (
        <ErrorText>{t('Some numbers need attention. Check the messages above.')}</ErrorText>
      )}
      {saveFailed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button title={t('Save')} primary disabled={saving} onPress={save} />
      <Button title={t('Use suggested targets')} disabled={saving} onPress={() => void store({})} />
    </>
  );
}
