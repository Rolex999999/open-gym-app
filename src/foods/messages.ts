import { t } from '@/i18n';

import { FoodServiceError } from './openFoodFacts';

const MESSAGES: Record<FoodServiceError['reason'], string> = {
  offline: 'No internet connection. Basic foods and your own foods still work.',
  busy: 'The food database is busy. Wait a minute, then try again.',
  failed: 'The food database did not answer properly. Try again later, or type it in.',
};

export const INCOMPLETE =
  'This product has no calorie information yet. You can type it in from the label.';

export const describeFoodError = (error: unknown) =>
  t(MESSAGES[error instanceof FoodServiceError ? error.reason : 'failed']);
