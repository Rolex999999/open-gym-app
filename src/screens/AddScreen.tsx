import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Fragment, useCallback, useRef, useState } from 'react';

import { Button } from '@/components/Button';
import { ErrorText, HelpText } from '@/components/FieldText';
import { ListItem } from '@/components/ListItem';
import { TextField } from '@/components/TextField';
import { useDiary } from '@/diary/DiaryProvider';
import { matchesSearch, searchBasicFoods } from '@/foods/basicSearch';
import type { Food } from '@/foods/food';
import { listOwnFoods, listRecentFoods, type SavedFood } from '@/foods/foodStore';
import { describeCalories } from '@/foods/format';
import { describeFoodError } from '@/foods/messages';
import { searchPackagedFoods, type SearchHit } from '@/foods/openFoodFacts';
import { t } from '@/i18n';
import { useScan } from '@/scan/ScanProvider';

import { Heading, Screen } from './Screen';
import { ProductProblem } from './ProductProblem';
import type { AddParams } from './useAddParams';
import { usePackagedFood } from './usePackagedFood';

const RECENT_FOODS = 10;

/** Without a day and meal, foods are added now. */
type Props = AddParams & { onBack?: () => void };

/** Belongs to one search text, so old results never show under new words. */
type Packaged = { query: string; hits: SearchHit[] | null; error: string | null };

export function AddScreen({ date, meal, to, onBack }: Props) {
  const db = useSQLiteContext();
  const router = useRouter();
  const opening = useRef(false);
  const { pick } = useDiary();
  const scan = useScan();
  const [text, setText] = useState('');
  const [own, setOwn] = useState<SavedFood[]>([]);
  const [recent, setRecent] = useState<Food[]>([]);
  const [readFailed, setReadFailed] = useState(false);
  const [packaged, setPackaged] = useState<Packaged | null>(null);
  /** Which result was tapped, so its answer shows right below it. */
  const [tapped, setTapped] = useState<number | null>(null);
  const request = useRef<AbortController | null>(null);

  const open = (food: Food) => {
    if (opening.current) return; // The second half of a double tap.
    opening.current = true;
    pick(food);
    router.push({ pathname: '/food', params: { date, meal, to } });
  };
  const product = usePackagedFood(open);

  useFocusEffect(
    useCallback(() => {
      let current = true;
      opening.current = false;
      Promise.all([listOwnFoods(db), listRecentFoods(db, RECENT_FOODS)]).then(
        ([ownFoods, recentFoods]) => {
          if (!current) return;
          setOwn(ownFoods);
          setRecent(recentFoods);
          setReadFailed(false);
        },
        () => current && setReadFailed(true),
      );
      return () => {
        current = false;
      };
    }, [db]),
  );

  const query = text.trim();
  const basicFoods = searchBasicFoods(query);
  const ownFoods = query ? own.filter(({ food }) => matchesSearch(food.name, query)) : own;
  const online = packaged?.query === query ? packaged : null;
  const nothingFound =
    query !== '' &&
    (online?.hits ? online.hits.length === 0 : basicFoods.length + ownFoods.length === 0 && !online);

  const changeText = (next: string) => {
    setText(next);
    product.clear();
  };

  const searchPackaged = async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    product.clear();
    setPackaged({ query, hits: null, error: null });
    let result: Packaged;
    try {
      const hits = await searchPackagedFoods(query, controller.signal);
      result = { query, hits, error: null };
    } catch (error) {
      result = { query, hits: null, error: describeFoodError(error) };
    }
    if (request.current === controller) setPackaged(result);
  };

  const typeIn = (start: { name?: string; barcode?: string } = {}) =>
    router.push({ pathname: '/own-food', params: { ...start, date, meal, to } });

  return (
    <Screen title={t('Add food')} onBack={onBack}>
      <TextField label={t('Search foods')} value={text} onChangeText={changeText} />
      {!to && (
        <Button
          title={t('Scan food with a photo')}
          icon="camera-outline"
          primary
          onPress={() => {
            scan.start(date, meal);
            router.push('/photo');
          }}
        />
      )}
      <Button
        title={t('Scan barcode')}
        icon="barcode-outline"
        onPress={() => router.push({ pathname: '/scan', params: { date, meal, to } })}
      />
      <Button title={t('Type it in')} icon="create-outline" onPress={() => typeIn()} />
      {readFailed && <ErrorText>{t('Your saved foods could not be read.')}</ErrorText>}

      {!query && recent.length > 0 && (
        <>
          <Heading>{t('Recent foods')}</Heading>
          {recent.map((food, i) => (
            <FoodItem key={i} food={food} onPress={() => open(food)} />
          ))}
        </>
      )}
      {ownFoods.length > 0 && (
        <>
          <Heading>{t('Your foods')}</Heading>
          {ownFoods.map(({ id, food }) => (
            <FoodItem
              key={id}
              food={food}
              onPress={() => open(food)}
              onEdit={() => router.push({ pathname: '/own-food', params: { id } })}
            />
          ))}
        </>
      )}
      {basicFoods.length > 0 && (
        <>
          <Heading>{t('Basic foods')}</Heading>
          {basicFoods.map((food) => (
            <FoodItem key={food.name} food={food} onPress={() => open(food)} />
          ))}
        </>
      )}

      {query !== '' && (
        <>
          <Heading>{t('Packaged foods')}</Heading>
          <Button
            title={t('Search packaged foods')}
            icon="search"
            onPress={() => void searchPackaged()}
          />
          <HelpText>{t('Your search words go to Open Food Facts.')}</HelpText>
        </>
      )}
      {online && !online.hits && !online.error && <HelpText live>{t('Looking…')}</HelpText>}
      {online?.error && <ErrorText>{online.error}</ErrorText>}
      {online?.hits?.map(({ barcode, name, brand }, i) => (
        <Fragment key={`${barcode} ${i}`}>
          <ListItem
            title={name}
            details={[brand]}
            onPress={() => {
              setTapped(i);
              void product.find(barcode);
            }}
          />
          {tapped === i && product.loading && <HelpText live>{t('Looking…')}</HelpText>}
          {tapped === i && product.problem && (
            <ProductProblem problem={product.problem} onTypeIn={typeIn} />
          )}
        </Fragment>
      ))}
      {nothingFound && <HelpText live>{t('Nothing found. Try fewer words, or type it in.')}</HelpText>}
    </Screen>
  );
}

type FoodItemProps = { food: Food; onPress: () => void; onEdit?: () => void };

function FoodItem({ food, onPress, onEdit }: FoodItemProps) {
  return (
    <ListItem
      title={food.name}
      details={[food.brand, describeCalories(food)]}
      onPress={onPress}
      end={onEdit && <Button title={t('Edit')} label={t('Edit {food}', { food: food.name })} onPress={onEdit} />}
    />
  );
}
