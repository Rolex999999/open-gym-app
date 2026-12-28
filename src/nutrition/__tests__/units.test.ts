import { inLanguage } from '@/i18n';
import {
  parseAmount,
  cmToFeetInches,
  feetInchesToCm,
  isUnits,
  kgToLb,
  lbToKg,
  parseNumber,
  parseWholeNumber,
} from '@/nutrition/units';

test.each([
  ['72.5', 72.5],
  ['72,5', 72.5],
  [' 80 ', 80],
  ['72,', 72],
  ['72.', 72],
  [',', null],
  ['', null],
  ['abc', null],
  ['-5', null],
  ['1,234.5', null],
  ['1.2.3', null],
  ['1e3', null],
])('reads %p as %p', (text, expected) => expect(parseNumber(text)).toBe(expected));

test('converts both ways without drifting', () => {
  expect(lbToKg(165)).toBe(74.8);
  expect(kgToLb(74.8)).toBe(165);
  expect(feetInchesToCm(5, 7)).toBe(170.2);
  expect(cmToFeetInches(170.2)).toEqual({ feet: 5, inches: 7 });
});

test('never shows 12 inches', () => {
  expect(cmToFeetInches(182.8)).toEqual({ feet: 6, inches: 0 });
});

test('knows the two unit choices', () => {
  expect(isUnits('metric')).toBe(true);
  expect(isUnits('imperial')).toBe(true);
  expect(isUnits('stone')).toBe(false);
});

test.each([
  ['2000', 2000],
  ['2,000', 2000],
  ['2.000', 2000],
  ['10 000', 10000],
  ['10\u00a0000', 10000],
  ['128,5', 129],
  ['abc', null],
  ['2,00', 2],
])('reads the whole number %p as %p', (text, expected) =>
  expect(parseWholeNumber(text)).toBe(expected),
);

test.each([
  ['1,200', 1200],
  ['1 200', 1200],
  ['10,000', 10000],
  ['1,200.5', 1200.5],
  ['72,5', 72.5],
  ['52,55', 52.55],
  ['0,125', 0.125],
  ['1.125', 1.125],
  ['250', 250],
  ['1,20,0', null],
  ['abc', null],
])('reads the amount "%s" as %s', (text, value) => {
  expect(parseAmount(text)).toBe(value);
});

describe('numbers as people type them in other languages', () => {
  test.each([
    ['de', '1.200', 1200],
    ['de', '1.200,5', 1200.5],
    ['de', '72,5', 72.5],
    // The app fills fields with a point and at most two decimals.
    ['de', '85.05', 85.05],
    ['id', '10.000', 10000],
    ['es', '1.200', 1200],
    ['it', '1.200', 1200],
    ['ar', '٧٠', 70],
    ['hi', '७०.५', 70.5],
    ['ur', '۱٬۲۰۰', 1200],
    ['ru', '1 200', 1200],
    ['hi', '1,200', 1200],
    ['en', '1.200', 1.2],
    ['en', '1,200.5', 1200.5],
  ] as const)('%s: %s is %s', (language, text, value) => {
    expect(inLanguage(language, () => parseAmount(text))).toBe(value);
  });
});
