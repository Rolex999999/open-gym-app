import { useNavigation, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';

import { Button } from '@/components/Button';
import { ChoiceGroup } from '@/components/ChoiceGroup';
import { DeleteButton } from '@/components/DeleteButton';
import { ErrorText } from '@/components/FieldText';
import { NumberField, TextField } from '@/components/TextField';
import { useDiary } from '@/diary/DiaryProvider';
import { NUTRIENTS, nutrientsFor, type Food, type Nutrient, type Unit } from '@/foods/food';
import { deleteOwnFood, listOwnFoods, saveOwnFood } from '@/foods/foodStore';
import { NUTRIENT_LABELS } from '@/foods/format';
import { useGoBack } from '@/hooks/useGoBack';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { t } from '@/i18n';
import { parseAmount } from '@/nutrition/units';

import { BodyText, Screen } from './Screen';
import type { AddParams } from './useAddParams';

const PER: { value: Unit; label: string }[] = [
  { value: 'g', label: '100 g' },
  { value: 'ml', label: '100 ml' },
  { value: 'serving', label: '1 serving' },
];

/** The other parameters say where the food goes when it is added next. */
type Props = AddParams & {
  /** The saved food to change. Without it, this makes a new one. */
  id?: number;
  /** Known from a product that had no calories. */
  name?: string;
  barcode?: string;
  /** Starts with the packaged food that was picked, to correct its numbers. */
  correct?: boolean;
};

/** Measured per 100 g, 100 ml or 1 serving, as the form asks for it. */
function forForm(food: Food): Food {
  const per = food.unit === 'serving' ? 1 : 100;
  const nutrients = nutrientsFor(food, per);
  for (const key of NUTRIENTS) {
    const value = nutrients[key];
    // Hides tiny leftovers of the maths, such as 85.05000000000001.
    if (value !== null) nutrients[key] = Math.round(value * 100) / 100;
  }
  return { ...food, per, nutrients };
}

export function OwnFoodScreen({ id, correct = false, ...start }: Props) {
  const db = useSQLiteContext();
  const goBack = useGoBack();
  const { picked } = useDiary();
  // Android may have closed the app in between. Then this is an empty form.
  const [wrong] = useState(() => (correct && picked ? forForm(picked) : undefined));
  const [saved, setSaved] = useState<Food | 'loading' | 'missing'>('loading');

  useEffect(() => {
    if (id === undefined) return;
    let current = true;
    listOwnFoods(db).then(
      (foods) => current && setSaved(foods.find((item) => item.id === id)?.food ?? 'missing'),
      () => current && setSaved('missing'),
    );
    return () => {
      current = false;
    };
  }, [db, id]);

  return (
    <Screen title={wrong ? t('Correct the numbers') : id === undefined ? t('Type in a food') : t('Change food')} onBack={goBack}>
      {id === undefined ? (
        <>
          {wrong && (
            <BodyText>
              {t('Photo Gym saves this as your own food and uses it when you scan the product again.')}
            </BodyText>
          )}
          <OwnFoodForm food={wrong} {...start} />
        </>
      ) : saved === 'missing' ? (
        <BodyText>{t('This food could not be opened.')}</BodyText>
      ) : (
        saved !== 'loading' && <OwnFoodForm id={id} food={saved} {...start} />
      )}
    </Screen>
  );
}

function OwnFoodForm({ id, food, name: startName, barcode, date, meal, to }: Props & { food?: Food }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const navigation = useNavigation();
  const goBack = useGoBack();
  const { pick } = useDiary();
  const { save, saving, failed } = useSave();

  const [name, setName] = useState(food?.name ?? startName ?? '');
  const [unit, setUnit] = useState<Unit>(food?.unit ?? 'g');
  const [typed, setTyped] = useState<Record<Nutrient, string>>(() => ({
    calories: String(food?.nutrients.calories ?? ''),
    proteinG: String(food?.nutrients.proteinG ?? ''),
    carbsG: String(food?.nutrients.carbsG ?? ''),
    sugarsG: String(food?.nutrients.sugarsG ?? ''),
    fatG: String(food?.nutrients.fatG ?? ''),
  }));
  const [showErrors, setShowErrors] = useState(false);

  // 100 g of food cannot hold more than 100 g of anything, but a large serving can.
  const maxGrams = unit === 'serving' ? 1000 : 100;
  // Pure fat has 900 kcal per 100 g. More is often kilojoules from the label.
  const maxCalories = unit === 'serving' ? 10000 : 900;

  const findError = (key: Nutrient): string | undefined => {
    const value = parseAmount(typed[key]);
    if (key === 'calories') {
      return value === null || value > maxCalories
        ? t('Enter the calories (kcal), from 0 to {max}.', { max: maxCalories })
        : undefined;
    }
    if (typed[key].trim() === '') return undefined;
    return value === null || value > maxGrams
      ? t('Enter 0 to {max}, or leave it empty.', { max: maxGrams })
      : undefined;
  };

  const submit = () => {
    setShowErrors(true);
    if (name.trim() === '' || NUTRIENTS.some(findError)) return;
    const next: Food = {
      name: name.trim(),
      brand: food?.brand ?? null,
      source: 'own',
      barcode: food?.barcode ?? barcode ?? null,
      unit,
      per: unit === 'serving' ? 1 : 100,
      nutrients: {
        calories: parseAmount(typed.calories),
        proteinG: parseAmount(typed.proteinG),
        carbsG: parseAmount(typed.carbsG),
        sugarsG: parseAmount(typed.sugarsG),
        fatG: parseAmount(typed.fatG),
      },
      // Such as the size of a can, which only fits the unit it was measured in.
      portions: food?.unit === unit ? food.portions : [],
      prepared: food?.prepared ?? false,
    };
    void save(async () => {
      await saveOwnFood(db, next, id);
      if (id !== undefined) return goBack();
      if (!navigation.isFocused()) return; // They left while it was saving.
      pick(next);
      router.replace({ pathname: '/food', params: { date, meal, to } });
    });
  };

  const remove = (savedId: number) =>
    void save(async () => {
      await deleteOwnFood(db, savedId);
      goBack();
    });

  return (
    <>
      <TextField
        label={t('Name')}
        value={name}
        onChangeText={setName}
        error={showErrors && name.trim() === '' ? t('Enter a name.') : undefined}
      />
      <ChoiceGroup label={t('Amounts are for')} options={PER} selected={[unit]} onPress={setUnit} />
      {NUTRIENTS.map((key) => (
        <NumberField
          key={key}
          label={t(`${NUTRIENT_LABELS[key]} (${key === 'calories' ? 'kcal' : 'g'})`)}
          value={typed[key]}
          onChangeText={(text) => setTyped({ ...typed, [key]: text })}
          error={showErrors ? findError(key) : undefined}
        />
      ))}
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button title={t('Save')} primary disabled={saving} onPress={submit} />
      {id !== undefined && (
        <DeleteButton
          question={t('Delete this food? Your diary keeps what you already added.')}
          disabled={saving}
          onDelete={() => remove(id)}
        />
      )}
    </>
  );
}
