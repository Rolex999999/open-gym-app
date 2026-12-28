import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useRef, useState } from 'react';

import type { Food } from '@/foods/food';
import { describeFoodError, INCOMPLETE } from '@/foods/messages';
import { findPackagedFood } from '@/foods/openFoodFacts';
import { t } from '@/i18n';

/** `typeIn` is set when the person can add the product from its label instead. */
export type Problem = { message: string; typeIn?: { barcode: string; name?: string } };

/** Finds a product by barcode. Only the last request counts, and only while its page is open. */
export function usePackagedFood(onFound: (food: Food) => void) {
  const db = useSQLiteContext();
  /** The request whose answer counts. */
  const latest = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const stop = () => {
    latest.current?.abort();
    latest.current = null;
    setLoading(false);
  };

  // Leaving the page stops the request.
  useFocusEffect(useCallback(() => stop, []));

  const clear = () => {
    stop();
    setProblem(null);
  };

  const find = async (barcode: string) => {
    latest.current?.abort();
    const request = new AbortController();
    latest.current = request;
    setLoading(true);
    setProblem(null);

    let food: Food | null = null;
    let next: Problem | null = null;
    try {
      const result = await findPackagedFood(db, barcode, new Date(), request.signal);
      if (result.kind === 'found') food = result.food;
      else if (result.kind === 'incomplete') {
        next = { message: t(INCOMPLETE), typeIn: { barcode, name: result.name ?? undefined } };
      } else {
        next = { message: t('This product was not found. You can type it in.'), typeIn: { barcode } };
      }
    } catch (error) {
      next = { message: describeFoodError(error), typeIn: { barcode } };
    }

    if (request !== latest.current) return;
    setLoading(false);
    setProblem(next);
    if (food) onFound(food);
  };

  return { find, clear, loading, problem };
}
