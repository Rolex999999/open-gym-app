import { I18nManager } from 'react-native';

const OPPOSITE: Record<string, string> = {
  'arrow-back': 'arrow-forward',
  'arrow-forward': 'arrow-back',
  'chevron-back': 'chevron-forward',
  'chevron-forward': 'chevron-back',
};

/** "Back" points to the right where people read from right to left. */
export const forDirection = <T extends string>(icon: T): T =>
  I18nManager.getConstants().isRTL ? ((OPPOSITE[icon] as T | undefined) ?? icon) : icon;
