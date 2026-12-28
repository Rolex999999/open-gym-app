import { Redirect, useNavigation, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceGroup } from '@/components/ChoiceGroup';
import { ErrorText, HelpText } from '@/components/FieldText';
import { Row } from '@/components/Row';
import { NumberField } from '@/components/TextField';
import { useDiary } from '@/diary/DiaryProvider';
import { mealFor, type Meal } from '@/diary/diaryStore';
import { MEAL_OPTIONS } from '@/diary/labels';
import { MAX_AMOUNT, nutrientsFor, NUTRIENTS, type Food } from '@/foods/food';
import { formatAmount, formatNutrient, NUTRIENT_LABELS, UNIT_LABELS } from '@/foods/format';
import { useGoBack } from '@/hooks/useGoBack';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { t } from '@/i18n';
import { toDateString } from '@/nutrition/profile';
import { parseAmount } from '@/nutrition/units';
import { useScan } from '@/scan/ScanProvider';

import { Screen } from './Screen';
import type { AddParams } from './useAddParams';

const SOURCE_NOTES: Record<Food['source'], string | null> = {
  basic: 'From USDA food data. Your recipe may differ.',
  packaged: 'From Open Food Facts. Check it against the label.',
  own: null,
  ai: 'AI estimate from a photo. The real numbers may differ.',
};

/** Hides tiny leftovers of the maths, such as 85.05000000000001. */
const showNumber = (n: number) => String(Math.round(n * 100) / 100);

/** The amount is counted in the food's own unit instead of a portion. */
const BY_UNIT = 'unit';

/** Adds the food picked on the page before. Without a day, to the day it is by then. */
export function FoodScreen({ date, meal, to }: AddParams) {
  const router = useRouter();
  const navigation = useNavigation();
  const goBack = useGoBack();
  const { picked, add, openDay } = useDiary();
  const scan = useScan();

  // Android may have closed the app in between, and then the choice is gone.
  if (!picked) return <Redirect href="/add" />;

  const addToDiary = async (amount: number, chosenMeal: Meal) => {
    const day = date ?? toDateString(new Date());
    await add([{ date: day, meal: chosenMeal, food: picked, amount }]);
    if (!navigation.isFocused()) return; // They left while it was saving.
    openDay(day);
    router.dismissTo('/diary');
  };

  const addToScan = async (amount: number) => {
    scan.addFood(picked, amount);
    router.dismissTo('/scan-review');
  };

  return (
    <Screen title={picked.name} onBack={goBack}>
      {to === 'scan' ? (
        <FoodForm food={picked} submitTitle={t('Add to scan')} withoutMeal onSubmit={addToScan} />
      ) : (
        <FoodForm food={picked} meal={meal} submitTitle={t('Add to diary')} onSubmit={addToDiary} />
      )}
      {picked.source === 'packaged' && (
        <Button
          title={t('Correct these numbers')}
          onPress={() =>
            router.push({ pathname: '/own-food', params: { correct: 'yes', date, meal, to } })
          }
        />
      )}
    </Screen>
  );
}

type FormProps = {
  food: Food;
  /** Starts with the first portion when left out. */
  amount?: number;
  meal?: Meal;
  submitTitle: string;
  /** The meal is chosen elsewhere. */
  withoutMeal?: boolean;
  onSubmit: (amount: number, meal: Meal) => Promise<void>;
};

export function FoodForm({
  food,
  amount: savedAmount,
  meal: savedMeal,
  submitTitle,
  withoutMeal = false,
  onSubmit,
}: FormProps) {
  const { unit, portions } = food;
  // A prepared food's portion may be its dry weight, so that is never picked for the person.
  const startsByUnit = savedAmount !== undefined || portions.length === 0 || food.prepared;
  const [choice, setChoice] = useState(startsByUnit ? BY_UNIT : '0');
  const [count, setCount] = useState(
    showNumber(savedAmount ?? (startsByUnit && unit !== 'serving' ? 100 : 1)),
  );
  const [meal, setMeal] = useState<Meal>(() => savedMeal ?? mealFor(new Date()));
  const [showErrors, setShowErrors] = useState(false);
  const { save, saving, failed } = useSave();

  const portion = choice === BY_UNIT ? null : portions[Number(choice)];
  const typed = parseAmount(count);
  const amount = typed === null ? null : typed * (portion?.amount ?? 1);
  const amountOk = amount !== null && amount > 0 && amount <= MAX_AMOUNT;

  const choose = (next: string) => {
    if (next === choice) return;
    setChoice(next);
    if (next !== BY_UNIT) setCount('1');
    // Keeps the same amount, now in grams or millilitres.
    else if (amountOk) setCount(showNumber(amount));
  };

  const submit = () => {
    setShowErrors(true);
    if (amountOk) void save(() => onSubmit(amount, meal));
  };

  const note = SOURCE_NOTES[food.source];
  return (
    <>
      {food.brand && <HelpText>{food.brand}</HelpText>}
      {note && <HelpText>{t(note)}</HelpText>}
      {food.prepared && (
        <HelpText>{t('These numbers are for the prepared food, not the dry product.')}</HelpText>
      )}
      {portions.length > 0 && (
        <ChoiceGroup
          label={t('Portion')}
          options={[
            ...portions.map((p, i) => ({
              value: String(i),
              label: `${p.label} (${formatAmount(p.amount, unit)})`,
            })),
            { value: BY_UNIT, label: t(UNIT_LABELS[unit]) },
          ]}
          selected={[choice]}
          onPress={choose}
        />
      )}
      <NumberField
        label={portion ? t('How many') : t(`How many ${UNIT_LABELS[unit].toLowerCase()}`)}
        value={count}
        onChangeText={setCount}
        error={showErrors && !amountOk ? t('Enter an amount above 0, up to 10,000.') : undefined}
      />
      {amountOk && <NutrientCard food={food} amount={amount} />}
      {!withoutMeal && (
        <ChoiceGroup label={t('Meal')} options={MEAL_OPTIONS} selected={[meal]} onPress={setMeal} />
      )}
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button title={submitTitle} primary disabled={saving} onPress={submit} />
    </>
  );
}

function NutrientCard({ food, amount }: { food: Food; amount: number }) {
  const nutrients = nutrientsFor(food, amount);
  return (
    <Card>
      <HelpText>{t('In {amount}', { amount: formatAmount(amount, food.unit) })}</HelpText>
      {NUTRIENTS.map((key) => (
        <Row key={key} label={t(NUTRIENT_LABELS[key])} value={formatNutrient(key, nutrients[key])} />
      ))}
    </Card>
  );
}
