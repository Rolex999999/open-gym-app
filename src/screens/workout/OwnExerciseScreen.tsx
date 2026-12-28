import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/Button';
import { ChoiceGroup } from '@/components/ChoiceGroup';
import { ErrorText } from '@/components/FieldText';
import { TextField } from '@/components/TextField';
import { useGoBack } from '@/hooks/useGoBack';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { t } from '@/i18n';
import {
  EQUIPMENT,
  EQUIPMENT_NAMES,
  KINDS,
  LONGEST_NAME,
  MUSCLE_NAMES,
  MUSCLES,
  type Equipment,
  type Kind,
  type Muscle,
} from '@/workouts/exercises';
import { useWorkouts } from '@/workouts/WorkoutProvider';

import { Screen } from '../Screen';

const KIND_NAMES: Record<Kind, string> = {
  weightReps: 'Weight and reps',
  reps: 'Reps only',
  time: 'Time only',
  distanceTime: 'Distance and time',
};

export function OwnExerciseScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const goBack = useGoBack();
  const { own, saveOwnExercise } = useWorkouts();
  const { save, saving, failed } = useSave();
  const [old] = useState(() => own.find((e) => e.id === id) ?? null);
  const [name, setName] = useState(old?.name ?? '');
  const [muscle, setMuscle] = useState<Muscle | null>(old?.muscle ?? null);
  const [equipment, setEquipment] = useState<Equipment>(old?.equipment ?? 'barbell');
  const [kind, setKind] = useState<Kind>(old?.kind ?? 'weightReps');
  const [showErrors, setShowErrors] = useState(false);

  return (
    <Screen title={old ? t('Edit exercise') : t('Your own exercise')} onBack={goBack}>
      <TextField
        label={t('Name')}
        value={name}
        onChangeText={setName}
        maxLength={LONGEST_NAME}
        error={showErrors && !name.trim() ? t('Enter a name.') : undefined}
      />
      <ChoiceGroup
        label={t('Main muscle')}
        options={MUSCLES.map((value) => ({ value, label: MUSCLE_NAMES[value] }))}
        selected={muscle ? [muscle] : []}
        onPress={setMuscle}
        error={showErrors && !muscle ? t('Choose a muscle.') : undefined}
      />
      <ChoiceGroup
        label={t('Equipment')}
        options={EQUIPMENT.map((value) => ({ value, label: EQUIPMENT_NAMES[value] }))}
        selected={[equipment]}
        onPress={setEquipment}
      />
      {/* Changing this later would make old sets unreadable. */}
      {!old && (
        <ChoiceGroup
          label={t('What do you count?')}
          options={KINDS.map((value) => ({ value, label: KIND_NAMES[value] }))}
          selected={[kind]}
          onPress={setKind}
        />
      )}
      {showErrors && (!name.trim() || !muscle) && <ErrorText>{t('Check the fields above.')}</ErrorText>}
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button
        title={t('Save')}
        primary
        disabled={saving}
        onPress={() => {
          setShowErrors(true);
          if (!name.trim() || !muscle) return;
          void save(async () => {
            await saveOwnExercise({
              id: old?.id ?? `own-${Date.now()}`,
              name: name.trim(),
              muscle,
              also: old?.also.filter((m) => m !== muscle) ?? [],
              equipment,
              kind,
            });
            goBack();
          });
        }}
      />
    </Screen>
  );
}
