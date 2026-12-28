import { formatNumber } from '@/i18n';

export type Units = 'metric' | 'imperial';

export const isUnits = (value: unknown): value is Units =>
  value === 'metric' || value === 'imperial';

export const KG_PER_LB = 0.45359237;
const CM_PER_INCH = 2.54;

export const oneDecimal = (n: number) => Math.round(n * 10) / 10;

/** The zeros of other scripts. Their nine other digits follow. */
const ZEROS = [
  0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xff10,
];

/** Turns digits such as ٧ and ७ into 7, since keyboards in many languages type them. */
export const latinDigits = (text: string): string =>
  text
    .replace(/\p{Nd}/gu, (digit) => {
      const code = digit.charCodeAt(0);
      const zero = ZEROS.find((first) => code >= first && code < first + 10);
      return zero === undefined ? digit : String(code - zero);
    })
    .replaceAll('٫', '.')
    .replaceAll('٬', ',');

/** Reads a typed number. A single comma counts as the decimal point, as many countries write it. */
export function parseNumber(text: string): number | null {
  const match = /^(\d+)(?:[.,](\d*))?$/.exec(latinDigits(text).trim());
  return match ? Number(`${match[1]}.${match[2] || 0}`) : null;
}

/** Like parseNumber, but reads 1,200 as twelve hundred, the way the app writes it. */
export function parseAmount(text: string): number | null {
  const trimmed = latinDigits(text).trim();
  // Where 1.200 means twelve hundred, as in German.
  if (formatNumber(12000) === '12.000' && /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(trimmed)) {
    return Number(trimmed.replaceAll('.', '').replace(',', '.'));
  }
  return /^[1-9]\d{0,2}(?:[,\s]\d{3})+(?:\.\d+)?$/.test(trimmed)
    ? Number(trimmed.replace(/[,\s]/g, ''))
    : parseNumber(trimmed);
}

/** Reads a whole number, also when typed with thousands separators, such as 2,000 or 2.000. */
export function parseWholeNumber(text: string): number | null {
  const trimmed = latinDigits(text).trim();
  const isGrouped = /^\d{1,3}(?:[.,\s]\d{3})+$/.test(trimmed);
  const typed = isGrouped ? Number(trimmed.replace(/\D/g, '')) : parseNumber(trimmed);
  return typed === null ? null : Math.round(typed);
}

export const lbToKg = (lb: number) => oneDecimal(lb * KG_PER_LB);

export const kgToLb = (kg: number) => Math.round(kg / KG_PER_LB);

export const WEIGHT_ERROR: Record<Units, string> = {
  metric: 'Enter a weight from 30 to 300 kg.',
  imperial: 'Enter a weight from 67 to 661 lb.',
};

/** Reads a typed weight as kg. */
export function readWeight(text: string, units: Units): number | null {
  const typed = parseNumber(text);
  if (typed === null) return null;
  return units === 'imperial' ? lbToKg(typed) : oneDecimal(typed);
}

export const showWeight = (kg: number, units: Units) =>
  String(units === 'imperial' ? kgToLb(kg) : oneDecimal(kg));

export const feetInchesToCm = (feet: number, inches: number) =>
  oneDecimal((feet * 12 + inches) * CM_PER_INCH);

export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const total = Math.round(cm / CM_PER_INCH);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}
