import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceGroup } from '@/components/ChoiceGroup';
import { ErrorText } from '@/components/FieldText';
import { Row } from '@/components/Row';
import { NumberField, TextField } from '@/components/TextField';
import { writeDate } from '@/diary/dates';
import { useGoBack } from '@/hooks/useGoBack';
import { t } from '@/i18n';
import {
  ALLERGENS,
  currentAge,
  isWithin,
  LIMITS,
  toDateString,
  type Activity,
  type Diet,
  type Goal,
  type Profile,
  type Sex,
} from '@/nutrition/profile';
import {
  cmToFeetInches,
  feetInchesToCm,
  oneDecimal,
  parseNumber,
  readWeight,
  showWeight,
  WEIGHT_ERROR,
  type Units,
} from '@/nutrition/units';
import { useProfile } from '@/profile/ProfileProvider';

import { BodyText, Screen } from './Screen';
import { isAllergen, readAllergies } from './start/answers';

const UNITS = [
  { value: 'metric', label: 'Kilograms and centimetres' },
  { value: 'imperial', label: 'Pounds and feet' },
] as const;
const SEX = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
] as const;
const ACTIVITY = [
  { value: 'low', label: 'Mostly sitting' },
  { value: 'light', label: 'Lightly active' },
  { value: 'moderate', label: 'Active most days' },
  { value: 'high', label: 'Very active' },
] as const;
const GOAL = [
  { value: 'lose', label: 'Lose weight' },
  { value: 'maintain', label: 'Stay the same' },
  { value: 'gain', label: 'Gain weight' },
] as const;
const YES_NO = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
] as const;
const DIET = [
  { value: 'none', label: 'No specific diet' },
  { value: 'mediterranean', label: 'Mediterranean' },
  { value: 'flexitarian', label: 'Flexitarian' },
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'eggetarian', label: 'Vegetarian with eggs' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'pescatarian', label: 'Pescatarian' },
] as const;
const ALLERGY = ALLERGENS.map((value) => ({
  value,
  label: value[0].toUpperCase() + value.slice(1),
}));

const CHOOSE = 'Please choose one.';
const SAVE_FAILED =
  'Your details could not be saved. Check that your phone has free space, then try again.';

/** `value` is the exact metric amount. `text` is only how it is typed, so switching units is safe. */
type Weight = { value: number | null; text: string };
type Height = { value: number | null; cm: string; feet: string; inches: string };

function readCm(text: string): number | null {
  const cm = parseNumber(text);
  return cm === null ? null : oneDecimal(cm);
}

function readFeetInches(feetText: string, inchesText: string): number | null {
  const feet = parseNumber(feetText);
  const inches = inchesText.trim() === '' ? 0 : parseNumber(inchesText);
  if (feet === null || !Number.isInteger(feet) || inches === null || inches >= 12) return null;
  return feetInchesToCm(feet, inches);
}

function showHeight(value: number | null): Height {
  if (value === null) return { value, cm: '', feet: '', inches: '' };
  const { feet, inches } = cmToFeetInches(value);
  return { value, cm: String(value), feet: String(feet), inches: String(inches) };
}

const MAX_ALLERGY_TEXT = 200;

/** Everything at once, for changing one thing. New people get one question at a time instead. */
export function ProfileFormScreen() {
  const router = useRouter();
  const goBack = useGoBack();
  const { profile, units: savedUnits, saveProfile } = useProfile();

  const [savedAge] = useState(() => profile && currentAge(profile, new Date()));
  const [units, setUnits] = useState(savedUnits);
  const [age, setAge] = useState(savedAge === null ? '' : String(savedAge));
  const [height, setHeight] = useState(() => showHeight(profile?.heightCm ?? null));
  const [weight, setWeight] = useState<Weight>(() => ({
    value: profile?.weightKg ?? null,
    text: profile ? showWeight(profile.weightKg, savedUnits) : '',
  }));
  const [sex, setSex] = useState<Sex | null>(profile?.sex ?? null);
  const [activity, setActivity] = useState<Activity | null>(profile?.activity ?? null);
  const [goal, setGoal] = useState<Goal | null>(profile?.goal ?? null);
  const [advice, setAdvice] = useState<'yes' | 'no' | null>(
    profile ? (profile.needsProfessionalAdvice ? 'yes' : 'no') : null,
  );
  const [diet, setDiet] = useState<Diet>(profile?.diet ?? 'none');
  const [allergens, setAllergens] = useState(() => (profile?.allergies ?? []).filter(isAllergen));
  const [otherAllergies, setOtherAllergies] = useState(() =>
    (profile?.allergies ?? []).filter((name) => !isAllergen(name)).join(', '),
  );

  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const metric = units === 'metric';
  const birthDate = profile?.birthDate;
  const ageNumber = parseNumber(age);
  // A saved age may have grown past the limit since it was entered.
  const ageOk =
    ageNumber !== null &&
    (birthDate !== undefined ||
      ageNumber === savedAge || (Number.isInteger(ageNumber) && isWithin(ageNumber, LIMITS.age)));
  const heightOk = isWithin(height.value, LIMITS.heightCm);
  const weightOk = isWithin(weight.value, LIMITS.weightKg);
  const others = readAllergies(otherAllergies);
  // Measured as it will be shown next time, so saved text always fits.
  const allergiesOk = others.join(', ').length <= MAX_ALLERGY_TEXT;
  const complete =
    ageOk && heightOk && weightOk && sex && activity && goal && advice && allergiesOk;

  const errorIf = (wrong: boolean, message: string) =>
    showErrors && wrong ? message : undefined;
  const heightError = errorIf(
    !heightOk,
    metric
      ? t('Enter a height from 100 to 250 cm.')
      : t('Enter a height from 3 ft 4 in to 8 ft 2 in.'),
  );

  const changeUnits = (next: Units) => {
    if (next === units) return;
    setUnits(next);
    // Unreadable text moves along unchanged, so nothing typed disappears.
    setHeight(
      height.value !== null
        ? showHeight(height.value)
        : metric
          ? { ...height, feet: height.cm, inches: '' }
          : { ...height, cm: height.feet },
    );
    if (weight.value !== null) setWeight({ ...weight, text: showWeight(weight.value, next) });
  };

  const changeFeetInches = (feet: string, inches: string) =>
    setHeight({ ...height, feet, inches, value: readFeetInches(feet, inches) });

  /** On success the screen goes away, so only a failure turns the buttons back on. */
  const run = async (save: () => Promise<void>) => {
    setSaving(true);
    setSaveFailed(false);
    try {
      await save();
    } catch {
      setSaveFailed(true);
      setSaving(false);
    }
  };

  const save = () => {
    setShowErrors(true);
    if (!complete || ageNumber === null || height.value === null || weight.value === null) return;
    const next: Profile = {
      ...(birthDate && { birthDate }),
      age: ageNumber,
      ageRecordedOn: toDateString(new Date()),
      heightCm: height.value,
      weightKg: weight.value,
      sex,
      activity,
      goal,
      needsProfessionalAdvice: advice === 'yes',
      diet,
      allergies: [...new Set([...allergens, ...others])],
    };
    // An unchanged age keeps its date, or every edit would push the next birthday back.
    if (profile && (birthDate || ageNumber === savedAge)) {
      next.age = profile.age;
      next.ageRecordedOn = profile.ageRecordedOn;
    }
    void run(async () => {
      await saveProfile(next, units);
      goBack();
    });
  };

  return (
    <Screen
      title={t('Your profile')}
      onBack={goBack}>
      <BodyText>{t('Your details stay on this phone.')}</BodyText>
      <Button
        title={t('Answer the questions again')}
        disabled={saving}
        onPress={() => router.replace('/questions')}
      />

      <ChoiceGroup label={t('Units')} options={UNITS} selected={[units]} onPress={changeUnits} />
      {birthDate ? (
        <Card>
          <Row label={t('Date of birth')} value={writeDate(birthDate)} />
        </Card>
      ) : (
        <NumberField
          label={t('Age')}
          value={age}
          onChangeText={setAge}
          error={errorIf(!ageOk, t('Enter an age from 13 to 100.'))}
        />
      )}
      {metric ? (
        <NumberField
          label={t('Height (cm)')}
          value={height.cm}
          onChangeText={(cm) => setHeight({ ...height, cm, value: readCm(cm) })}
          error={heightError}
        />
      ) : (
        <>
          <NumberField
            label={t('Height (feet)')}
            value={height.feet}
            onChangeText={(feet) => changeFeetInches(feet, height.inches)}
          />
          <NumberField
            label={t('Height (inches)')}
            value={height.inches}
            onChangeText={(inches) => changeFeetInches(height.feet, inches)}
            error={heightError}
          />
        </>
      )}
      <NumberField
        label={metric ? t('Weight (kg)') : t('Weight (lb)')}
        value={weight.text}
        onChangeText={(text) => setWeight({ text, value: readWeight(text, units) })}
        error={errorIf(!weightOk, t(WEIGHT_ERROR[units]))}
      />
      <ChoiceGroup
        label={t('Sex used in the calorie formula')}
        help={t('Pick the one that fits your body best. Other uses the middle of the two formulas.')}
        options={SEX}
        selected={sex ? [sex] : []}
        onPress={setSex}
        error={errorIf(!sex, t(CHOOSE))}
      />
      <ChoiceGroup
        label={t('How active are you?')}
        options={ACTIVITY}
        selected={activity ? [activity] : []}
        onPress={setActivity}
        error={errorIf(!activity, t(CHOOSE))}
      />
      <ChoiceGroup
        label={t('Your goal')}
        options={GOAL}
        selected={goal ? [goal] : []}
        onPress={setGoal}
        error={errorIf(!goal, t(CHOOSE))}
      />
      <ChoiceGroup
        label={t('Are you pregnant or breastfeeding, or have you ever had an eating disorder?')}
        help={t('We save only yes or no. If yes, Photo Gym tracks your food without setting calorie targets.')}
        options={YES_NO}
        selected={advice ? [advice] : []}
        onPress={setAdvice}
        error={errorIf(!advice, t(CHOOSE))}
      />
      <ChoiceGroup label={t('Diet')} options={DIET} selected={[diet]} onPress={setDiet} />
      <ChoiceGroup
        label={t('Allergies')}
        multiple
        options={ALLERGY}
        selected={allergens.filter(isAllergen) as (typeof ALLERGENS)[number][]}
        onPress={(name) =>
          setAllergens(
            allergens.includes(name)
              ? allergens.filter((other) => other !== name)
              : [...allergens, name],
          )
        }
      />
      <TextField
        label={t('Other allergies')}
        help={t('Separate them with commas. Up to 200 characters.')}
        value={otherAllergies}
        onChangeText={setOtherAllergies}
        error={errorIf(!allergiesOk, t('Use 200 characters or fewer.'))}
      />

      {showErrors && !complete && (
        <ErrorText>{t('Some answers need attention. Check the messages above.')}</ErrorText>
      )}
      {saveFailed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button title={t('Save')} primary disabled={saving} onPress={save} />
    </Screen>
  );
}
