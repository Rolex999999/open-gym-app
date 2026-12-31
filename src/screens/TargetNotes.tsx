import { useRouter } from 'expo-router';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { HelpText } from '@/components/FieldText';
import { t } from '@/i18n';
import type { Note } from '@/nutrition/targets';

import { BodyText } from './Screen';

const NOTES: Record<Note, string> = {
  minimumCalories:
    'This is the lowest calorie target Photo Gym suggests. For less, talk to a doctor or dietitian.',
  goalReached: 'You reached your goal weight, so this target keeps your weight steady.',
  underweight:
    'Your weight is low for your height, so this target keeps your weight steady. A doctor or dietitian can help you choose a goal.',
  underweightEdited:
    'Your weight is low for your height. A doctor or dietitian can help you choose a goal.',
  under18:
    'Photo Gym does not set calorie targets for under-18s. A doctor or dietitian can help with food goals.',
  professionalAdvice:
    'Photo Gym does not set calorie targets for you. Your doctor, midwife or dietitian can help with food goals.',
};

export function TargetNotes({ notes }: { notes: Note[] }) {
  return (
    <Card kind="tinted">
      {notes.map((note) => (
        <BodyText key={note}>{t(NOTES[note])}</BodyText>
      ))}
      <HelpText>{t('These are estimates, not medical advice.')}</HelpText>
    </Card>
  );
}

/** Shown wherever targets would be when setup was skipped. */
export function SetupPrompt() {
  const router = useRouter();
  return (
    <>
      <BodyText>{t('Set up your profile to get daily targets.')}</BodyText>
      <Button title={t('Set up')} primary onPress={() => router.push('/questions')} />
    </>
  );
}
