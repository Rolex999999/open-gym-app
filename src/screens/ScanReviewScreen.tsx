import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, BackHandler, Image, StyleSheet } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ChoiceGroup } from '@/components/ChoiceGroup';
import { ErrorText, HelpText } from '@/components/FieldText';
import { Row } from '@/components/Row';
import { NumberField } from '@/components/TextField';
import { useDiary } from '@/diary/DiaryProvider';
import { mealFor, type Meal } from '@/diary/diaryStore';
import { MEAL_OPTIONS } from '@/diary/labels';
import {
  addUp,
  MAX_AMOUNT,
  NUTRIENTS,
  nutrientsFor,
  type Food,
  type Nutrient,
  type Nutrients,
} from '@/foods/food';
import { formatNutrient, NUTRIENT_LABELS, UNIT_LABELS } from '@/foods/format';
import { useGoBack } from '@/hooks/useGoBack';
import { SAVE_FAILED, useSave } from '@/hooks/useSave';
import { t } from '@/i18n';
import { toDateString } from '@/nutrition/profile';
import { parseAmount } from '@/nutrition/units';
import { useScan, type ScanItem } from '@/scan/ScanProvider';
import { RADIUS } from '@/theme/theme';

import { BodyText, Heading, Screen } from './Screen';

/** Null when the typed text is not a usable amount. */
function readAmount(text: string): number | null {
  const amount = parseAmount(text);
  return amount !== null && amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}

/** Lets the person correct what the AI found. Only Save puts it in the diary. */
export function ScanReviewScreen() {
  const router = useRouter();
  const goBack = useGoBack();
  const { items } = useScan();
  const [saving, setSaving] = useState(false);
  const hasItems = items !== null && items.length > 0;

  const leave = useCallback(() => {
    if (saving) return;
    if (!hasItems) return goBack();
    Alert.alert(t('Leave without saving this meal?'), undefined, [
      { text: t('Stay'), style: 'cancel' },
      // Also closes the photo page below, which deletes the photo.
      { text: t('Leave'), onPress: () => router.dismiss(2) },
    ]);
  }, [saving, hasItems, goBack, router]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        leave();
        return true;
      });
      return () => subscription.remove();
    }, [leave]),
  );

  return (
    <Screen title={t('Check your scan')} onBack={leave}>
      {items && <Review items={items} onSaving={setSaving} />}
    </Screen>
  );
}

function Review({ items, onSaving }: { items: ScanItem[]; onSaving: (saving: boolean) => void }) {
  const router = useRouter();
  const navigation = useNavigation();
  const { add, openDay } = useDiary();
  const { photo, leftOut, date, meal: startMeal, setPhoto, setAmount, remove } = useScan();
  const { save, saving, failed } = useSave();
  const [meal, setMeal] = useState<Meal>(() => startMeal ?? mealFor(new Date()));
  const [showErrors, setShowErrors] = useState(false);

  const amounts = items.map((item) => readAmount(item.amount));
  const eaten = items.flatMap(({ food }, i) => {
    const amount = amounts[i];
    return amount === null ? [] : [{ food, amount }];
  });
  const complete = eaten.length === items.length;

  const submit = () => {
    setShowErrors(true);
    if (!complete) return;
    void save(async () => {
      onSaving(true);
      try {
        const day = date ?? toDateString(new Date());
        await add(eaten.map((entry) => ({ ...entry, date: day, meal })));
        if (!navigation.isFocused()) return;
        openDay(day);
        router.dismissTo('/diary');
      } finally {
        onSaving(false);
      }
    });
  };

  return (
    <>
      {photo && (
        <Image
          accessibilityLabel={t('Your food photo')}
          source={{ uri: photo.uri }}
          resizeMode="cover"
          style={styles.photo}
        />
      )}
      <BodyText>
        {t('These are estimates from a photo. Check the amounts before saving. Do not rely on this for allergies.')}
      </BodyText>
      {leftOut > 0 && (
        <ErrorText>
          {t('{n} foods could not be read. Add them yourself.', { n: leftOut })}
        </ErrorText>
      )}
      {items.map(({ id, food, amount: typed }, i) => (
        <Card key={id}>
          <NumberField
            label={t(`${UNIT_LABELS[food.unit]} of {food}`, { food: food.name })}
            value={typed}
            onChangeText={(text) => setAmount(id, text)}
            error={
              showErrors && amounts[i] === null
                ? t('Enter an amount above 0, up to 10,000.')
                : undefined
            }
          />
          <FoodRows food={food} amount={amounts[i]} />
          <Button
            title={t('Remove')}
            label={t('Remove {food}', { food: food.name })}
            disabled={saving}
            onPress={() => remove(id)}
          />
        </Card>
      ))}
      <Button
        title={t('Add missing food')}
        icon="add"
        disabled={saving}
        onPress={() => router.push({ pathname: '/add-food', params: { to: 'scan' } })}
      />
      {items.length > 0 &&
        (complete ? (
          <Totals foods={eaten.map(({ food, amount }) => nutrientsFor(food, amount))} />
        ) : (
          <HelpText>{t('Enter every amount to see the total.')}</HelpText>
        ))}
      <ChoiceGroup label={t('Meal')} options={MEAL_OPTIONS} selected={[meal]} onPress={setMeal} />
      {failed && <ErrorText>{t(SAVE_FAILED)}</ErrorText>}
      <Button
        title={t('Save meal')}
        primary
        disabled={saving || items.length === 0}
        onPress={submit}
      />
      <Button title={t('Scan again')} disabled={saving} onPress={() => router.back()} />
      <Button
        title={t('New photo')}
        disabled={saving}
        onPress={() => {
          router.back();
          setPhoto(null);
        }}
      />
    </>
  );
}

function FoodRows({ food, amount }: { food: Food; amount: number | null }) {
  if (amount === null) return null;
  const nutrients = nutrientsFor(food, amount);
  return NUTRIENTS.map((key) => (
    <Row key={key} label={t(NUTRIENT_LABELS[key])} value={formatNutrient(key, nutrients[key])} />
  ));
}

function Totals({ foods }: { foods: Nutrients[] }) {
  const totals = addUp(foods);
  const show = (key: Nutrient) => {
    const { value, atLeast } = totals[key];
    return atLeast ? t('at least {x}', { x: formatNutrient(key, value) }) : formatNutrient(key, value);
  };
  return (
    <Card>
      <Heading>{t(totals.calories.atLeast ? 'Total: {x}' : 'Total: about {x}', { x: show('calories') })}</Heading>
      {NUTRIENTS.filter((key) => key !== 'calories').map((key) => (
        <Row
          key={key}
          label={t(NUTRIENT_LABELS[key])}
          value={show(key)}
          spoken={`${t('Total')} ${t(NUTRIENT_LABELS[key])} ${show(key)}`}
        />
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', height: 200, borderRadius: RADIUS.lg },
});
