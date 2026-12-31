import { saveExchange } from '@/chat/chatStore';
import { addEntries } from '@/diary/diaryStore';
import { keepPackagedFood, saveOwnFood } from '@/foods/foodStore';
import { saveSteps } from '@/steps/stepStore';
import type { Db } from '@/storage/db';
import { setSettings } from '@/storage/settings';
import { saveWeight } from '@/weight/weightStore';

import { addWorkout, saveOwnExercise, saveRoutine } from '@/workouts/workoutStore';
import { newSet } from '@/workouts/workout';

import { milk, rice } from './foods';
import { man } from './profiles';

/** Fills a database with a bit of everything Photo Gym stores. All of it is made up. */
export async function fillWithEverything(db: Db): Promise<void> {
  await setSettings(db, {
    profile: man,
    units: 'imperial',
    targetEdits: { calories: 2222 },
    goalWeight: { kg: 75, startKg: 80 },
    aiProvider: 'claude',
    aiModels: { claude: 'claude-test' },
    aiAgreed: ['claude'],
    aiChatAgreed: ['claude'],
    aiChatDetails: ['claude'],
    stepAccessSince: '2026-12-01',
    stepsBlocked: false,
    scanDraft: { note: 'secret note', at: 1 },
  });
  await addEntries(db, [
    { date: '2026-12-25', meal: 'lunch', food: rice, amount: 180 },
    { date: '2026-12-26', meal: 'dinner', food: milk, amount: 250.5 },
  ]);
  await saveOwnFood(db, { ...rice, name: 'Dal', source: 'own' });
  await keepPackagedFood(
    db,
    { ...milk, name: 'Oat drink', source: 'packaged', barcode: '4006381333931' },
    new Date('2026-12-20T10:00:00Z'),
  );
  await saveSteps(db, [
    { date: '2026-12-24', steps: null },
    { date: '2026-12-25', steps: 6400 },
  ]);
  await saveWeight(db, '2026-12-01', 82.4);
  await saveWeight(db, '2026-12-26', 80);
  await saveExchange(db, 'Is dal good?', 'Yes, it has protein.', true);
  const exercises = [
    { exerciseId: 'own-1', restSeconds: 60, note: 'Slow', sets: [{ ...newSet(), kg: 22.5, reps: 8, done: true }] },
  ];
  await saveOwnExercise(db, {
    id: 'own-1', name: 'Rope Climb', muscle: 'lats', also: ['biceps'], equipment: 'other', kind: 'weightReps',
  });
  await addWorkout(db, { title: 'Pull day', startedAt: 1_000_000, endedAt: 2_000_000, exercises });
  await saveRoutine(db, null, { name: 'Pull', exercises });
}
