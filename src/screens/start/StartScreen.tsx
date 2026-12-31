import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState, type ComponentProps } from 'react';
import { BackHandler } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceCard } from '@/components/ChoiceCard';
import { ErrorText } from '@/components/FieldText';
import { Row } from '@/components/Row';
import { TextField } from '@/components/TextField';
import { NUTRIENT_LABELS } from '@/foods/format';
import { useSave } from '@/hooks/useSave';
import { useToday } from '@/hooks/useToday';
import { formatNumber, t } from '@/i18n';
import { useLanguage } from '@/i18n/LanguageProvider';
import { measure } from '@/i18n/measure';
import { ALLERGENS, type Activity, type Diet, type Goal, type Sex } from '@/nutrition/profile';
import { getTargets } from '@/nutrition/targets';
import { useProfile } from '@/profile/ProfileProvider';
import { getSetting, setSetting, START_ANSWERS } from '@/storage/settings';
import { formatWeight } from '@/weight/weight';

import { BodyText } from '../Screen';
import { TargetNotes } from '../TargetNotes';
import {
  answersFrom,
  firstGoal,
  goalRange,
  isAllergen,
  isAnswers,
  isRightAge,
  MOST_ALLERGY_TEXT,
  newAnswers,
  readAllergies,
  STEPS,
  toProfile,
  type Answers,
  type Step,
} from './answers';
import { BirthAnswer, HeightAnswer, WeightAnswer } from './BodyAnswers';
import { LanguageCards } from './LanguageCards';
import { StartPage } from './StartPage';

type Icon = ComponentProps<typeof ChoiceCard>['icon'];
type Choice<T> = { value: T; title: string; note?: string; icon: Icon };

const SEX: readonly Choice<Sex>[] = [
  { value: 'male', title: 'Male', icon: 'male' },
  { value: 'female', title: 'Female', icon: 'female' },
  {
    value: 'other',
    title: 'Other',
    icon: 'male-female',
  },
];
const ACTIVITY: readonly Choice<Activity>[] = [
  { value: 'low', title: 'Mostly sitting', note: 'Hardly any workouts', icon: 'desktop-outline' },
  { value: 'light', title: 'Lightly active', note: '1 to 2 workouts a week', icon: 'walk' },
  { value: 'moderate', title: 'Active most days', note: '3 to 5 workouts a week', icon: 'bicycle' },
  {
    value: 'high',
    title: 'Very active',
    note: '6 or more workouts a week, or hard physical work',
    icon: 'barbell',
  },
];
const GOAL: readonly Choice<Goal>[] = [
  { value: 'lose', title: 'Lose weight', icon: 'arrow-down' },
  { value: 'maintain', title: 'Stay the same', icon: 'remove' },
  { value: 'gain', title: 'Gain weight', icon: 'arrow-up' },
];
const ADVICE: readonly Choice<boolean>[] = [
  { value: true, title: 'Yes', icon: 'heart-outline' },
  { value: false, title: 'No', icon: 'close' },
];
const DIET: readonly Choice<Diet>[] = [
  { value: 'none', title: 'No specific diet', icon: 'restaurant' },
  {
    value: 'mediterranean',
    title: 'Mediterranean',
    note: 'Plenty of vegetables, beans and fish',
    icon: 'sunny-outline',
  },
  { value: 'flexitarian', title: 'Flexitarian', note: 'Mostly plants, sometimes meat', icon: 'swap-horizontal' },
  { value: 'pescatarian', title: 'Pescatarian', note: 'Fish, but no meat', icon: 'fish' },
  { value: 'vegetarian', title: 'Vegetarian', note: 'No meat, fish or eggs', icon: 'nutrition' },
  { value: 'eggetarian', title: 'Vegetarian with eggs', note: 'No meat or fish', icon: 'egg' },
  { value: 'vegan', title: 'Vegan', note: 'Only plants', icon: 'leaf' },
];

/** The questions for a new person, starting with their language. */
export function StartScreen() {
  const db = useSQLiteContext();
  const { units, weights } = useProfile();
  const { chosen } = useLanguage();
  const newest = weights.at(-1)?.kg;
  const [start, setStart] = useState<Answers | null>(null);

  useEffect(() => {
    let current = true;
    getSetting<Answers | null>(db, START_ANSWERS, isAnswers, null)
      .catch(() => null)
      .then((draft) => {
        if (current) setStart(draft ?? newAnswers(units, newest));
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [db, units, newest]);

  if (!start) return null;
  return <Questions start={start} first={chosen ? 'welcome' : 'language'} />;
}

/** The same questions for someone who already has a profile, or skipped them before. */
export function QuestionsAgainScreen() {
  const router = useRouter();
  const { profile, units, weights, goal } = useProfile();
  const [start] = useState(() => answersFrom(profile, units, weights.at(-1)?.kg, goal?.kg));
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return <Questions start={start} first="sex" onLeave={leave} />;
}

type Props = {
  start: Answers;
  first: Step;
  /** Set when the pages can be left without answering. */
  onLeave?: () => void;
};

function Questions({ start, first, onLeave }: Props) {
  const db = useSQLiteContext();
  const router = useRouter();
  const today = useToday();
  const { edits, saveProfile } = useProfile();
  const { language, chosen, choose } = useLanguage();
  const { save, saving, failed } = useSave();
  const [answers, setAnswers] = useState(start);
  const [wanted, setWanted] = useState(language);
  const { step } = answers;
  const isNew = onLeave === undefined;

  const range = goalRange(answers, today);
  const steps = STEPS.filter((name) => name !== 'goalWeight' || range !== null);
  const index = steps.indexOf(step);

  const change = (next: Partial<Answers>) => setAnswers((old) => ({ ...old, ...next }));
  const goTo = (at: number) => {
    const next = { ...answers, step: steps[at] };
    if (next.step === 'goalWeight' && range) next.goalKg = firstGoal(answers, range);
    setAnswers(next);
    // Android may close the app at any time. Without this only the answers are lost.
    if (isNew) setSetting(db, START_ANSWERS, next).catch(() => {});
  };
  const canGoBack = step !== first && step !== 'language';
  const back = canGoBack ? () => goTo(index - 1) : onLeave;

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!back) return false;
      back();
      return true;
    });
    return () => subscription.remove();
  });

  const questions = steps.length - steps.indexOf('sex');
  const page = {
    progress: index < steps.indexOf('sex') ? undefined : (index - steps.indexOf('sex') + 1) / questions,
    onBack: back,
  };
  const next = (ready: boolean) => ({
    title: t('Continue'),
    disabled: !ready || saving,
    onPress: () => goTo(index + 1),
  });
  const cards = <T,>(choices: readonly Choice<T>[], chosen: T | null, pick: (value: T) => void) =>
    choices.map(({ value, title, note, icon }) => (
      <ChoiceCard
        key={title}
        title={t(title)}
        note={note && t(note)}
        icon={icon}
        chosen={value === chosen}
        onPress={() => pick(value)}
      />
    ));

  switch (step) {
    case 'language':
      return (
        <StartPage
          title={t('Choose your language')}
          help={t('You can change this later in More.')}
          next={{
            title: t('Continue'),
            disabled: saving,
            onPress: () => {
              // Only looking: nothing to change, and the app does not start again.
              if (chosen && wanted === language) return goTo(index + 1);
              void save(async () => {
                // Saved first, because the app starts again in the new language.
                await setSetting(db, START_ANSWERS, { ...answers, step: 'welcome' });
                await choose(wanted);
              });
            },
          }}>
          <LanguageCards chosen={wanted} onChoose={setWanted} />
          {failed && <ErrorText>{t('This could not be saved. Check that your phone has free space, then try again.')}</ErrorText>}
        </StartPage>
      );
    case 'welcome':
      return (
        <StartPage
          title={t('Welcome to Photo Gym')}
          help={t('A few questions set your daily targets. Your details stay on this phone.')}
          next={{ title: t('Start##questions'), disabled: saving, onPress: () => goTo(index + 1) }}>
          <Button
            title={t('Restore a backup')}
            icon="folder-open-outline"
            disabled={saving}
            onPress={() => router.push('/backup')}
          />
          <Button title={t('Language')} icon="globe-outline" disabled={saving} onPress={() => goTo(0)} />
          {failed && <ErrorText>{t('This could not be saved. Check that your phone has free space, then try again.')}</ErrorText>}
        </StartPage>
      );
    case 'sex':
      return (
        <StartPage
          {...page}
          title={t('Which formula fits your body?')}
          help={t('The calorie formula depends on sex.')}
          next={next(answers.sex !== null)}>
          {cards(SEX, answers.sex, (sex) => change({ sex }))}
        </StartPage>
      );
    case 'activity':
      return (
        <StartPage {...page} title={t('How active are you?')} next={next(answers.activity !== null)}>
          {cards(ACTIVITY, answers.activity, (activity) => change({ activity }))}
        </StartPage>
      );
    case 'height':
      return (
        <StartPage {...page} title={t('What is your height?')} next={next(answers.heightCm !== null)}>
          <HeightAnswer
            units={answers.units}
            onUnits={(units) => change({ units })}
            value={answers.heightCm}
            onChange={(heightCm) => change({ heightCm })}
          />
        </StartPage>
      );
    case 'weight':
      return (
        <StartPage {...page} title={t('What is your weight?')} next={next(answers.weightKg !== null)}>
          <WeightAnswer
            units={answers.units}
            onUnits={(units) => change({ units })}
            value={answers.weightKg}
            onChange={(weightKg) => change({ weightKg })}
          />
        </StartPage>
      );
    case 'birth':
      return (
        <StartPage
          {...page}
          title={t('When were you born?')}
          next={next(answers.birthDate !== null && isRightAge(answers.birthDate, today))}>
          <BirthAnswer
            value={answers.birthDate}
            today={today}
            onChange={(birthDate) => change({ birthDate })}
          />
        </StartPage>
      );
    case 'goal':
      return (
        <StartPage {...page} title={t('What is your goal?')} next={next(answers.goal !== null)}>
          {cards(GOAL, answers.goal, (goal) => change({ goal }))}
        </StartPage>
      );
    case 'goalWeight':
      // Such as after going back and choosing another goal.
      if (!range) return <Unfinished {...page} />;
      return (
        <StartPage
          {...page}
          title={t('What is your goal weight?')}
          help={t('Your calories and steps follow your goal weight.')}
          next={next(answers.goalKg !== null)}>
          <WeightAnswer
            label={t('Goal weight')}
            units={answers.units}
            onUnits={(units) => change({ units })}
            value={answers.goalKg}
            range={range}
            onChange={(goalKg) => change({ goalKg })}
          />
        </StartPage>
      );
    case 'advice':
      return (
        <StartPage
          {...page}
          title={t('Are you pregnant or breastfeeding, or have you ever had an eating disorder?')}
          help={t('We save only yes or no. If yes, Photo Gym tracks your food without setting calorie targets.')}
          next={next(answers.advice !== null)}>
          {cards(ADVICE, answers.advice, (advice) => change({ advice }))}
        </StartPage>
      );
    case 'diet':
      return (
        <StartPage {...page} title={t('Do you follow a diet?')} next={next(answers.diet !== null)}>
          {cards(DIET, answers.diet, (diet) => change({ diet }))}
        </StartPage>
      );
    case 'allergies':
      return (
        <AllergiesPage
          {...page}
          allergies={answers.allergies}
          onChange={(allergies) => change({ allergies })}
          onNext={() => goTo(index + 1)}
        />
      );
    case 'plan': {
      const profile = toProfile(answers, new Date());
      // Such as after the clock was changed.
      if (!profile) return <Unfinished {...page} />;
      const goalKg = range && answers.goalKg;
      const targets = getTargets(profile, edits, new Date(), goalKg);
      const { nutrition, notes } = targets;
      return (
        <StartPage
          {...page}
          title={t('Your plan')}
          help={t('These are estimates. You can change them at any time in Daily targets.')}
          next={{
            title: t('Looks good'),
            disabled: saving,
            onPress: () =>
              void save(async () => {
                await saveProfile(profile, answers.units, goalKg);
                onLeave?.();
              }),
          }}>
          <Card>
            {nutrition && (
              <>
                <Row label={t(NUTRIENT_LABELS.calories)} value={measure(nutrition.calories, 'kcal')} />
                <Row label={t(NUTRIENT_LABELS.proteinG)} value={measure(nutrition.proteinG, 'g')} />
                <Row label={t(NUTRIENT_LABELS.carbsG)} value={measure(nutrition.carbsG, 'g')} />
                <Row label={t(NUTRIENT_LABELS.fatG)} value={measure(nutrition.fatG, 'g')} />
              </>
            )}
            {goalKg !== null && (
              <Row label={t('Goal weight')} value={formatWeight(goalKg, answers.units)} />
            )}
            <Row label={t('Steps')} value={formatNumber(targets.steps)} />
          </Card>
          <TargetNotes notes={notes} />
          {failed && (
            <ErrorText>
              {t('Your details could not be saved. Check that your phone has free space, then try again.')}
            </ErrorText>
          )}
        </StartPage>
      );
    }
  }
}

function Unfinished(page: { progress?: number; onBack?: () => void }) {
  return (
    <StartPage {...page} title={t('Your plan')}>
      <BodyText>{t('Some answers need attention. Go back to check them.')}</BodyText>
    </StartPage>
  );
}

type AllergiesProps = {
  progress?: number;
  onBack?: () => void;
  allergies: string[] | null;
  onChange: (allergies: string[] | null) => void;
  onNext: () => void;
};

function AllergiesPage({ allergies, onChange, onNext, ...page }: AllergiesProps) {
  // Kept apart from the text, where "milk" may become "milkshake".
  const [listed, setListed] = useState(() => (allergies ?? []).filter(isAllergen));
  const [text, setText] = useState(() =>
    (allergies ?? []).filter((name) => !isAllergen(name)).join(', '),
  );
  const tooLong = text.length > MOST_ALLERGY_TEXT;
  const update = (nextListed: string[], nextText: string) => {
    setListed(nextListed);
    const all = [...nextListed, ...readAllergies(nextText)];
    onChange(all.length > 0 ? all : null);
  };
  return (
    <StartPage
      {...page}
      title={t('Do you have any allergies?')}
      help={t('Tips leave these foods out. Always check the label yourself.')}
      next={{ title: t('Continue'), disabled: allergies === null || tooLong, onPress: onNext }}>
      <ChoiceCard
        title={t('None')}
        chosen={allergies?.length === 0}
        onPress={() => {
          setText('');
          setListed([]);
          onChange([]);
        }}
      />
      {ALLERGENS.map((name) => {
        const chosen = listed.includes(name);
        return (
          <ChoiceCard
            key={name}
            multiple
            title={t(name[0].toUpperCase() + name.slice(1))}
            chosen={chosen}
            onPress={() =>
              update(chosen ? listed.filter((other) => other !== name) : [...listed, name], text)
            }
          />
        );
      })}
      <TextField
        label={t('Other allergies')}
        help={t('Separate them with commas. Up to 200 characters.')}
        value={text}
        onChangeText={(next) => {
          setText(next);
          update(listed, next);
        }}
        error={tooLong ? t('Use 200 characters or fewer.') : undefined}
      />
    </StartPage>
  );
}
