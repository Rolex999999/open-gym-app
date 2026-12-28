import { render, screen } from '@testing-library/react-native';
import { I18nManager } from 'react-native';

import { forDirection } from '@/components/direction';
import { inLanguage } from '@/i18n';
import { describeChange } from '@/weight/weight';

import { LineChart } from '../LineChart';
import { Ring } from '../Ring';
import { WeekChart } from '../WeekChart';

const phone = (isRTL: boolean) =>
  jest
    .spyOn(I18nManager, 'getConstants')
    .mockReturnValue({ isRTL, doLeftAndRightSwapInRTL: true, localeIdentifier: 'ur_PK' });
afterEach(() => jest.restoreAllMocks());

test('arrows point the way the pages run', () => {
  phone(false);
  expect(forDirection('arrow-back')).toBe('arrow-back');
  phone(true);
  expect(forDirection('arrow-back')).toBe('arrow-forward');
  expect(forDirection('chevron-forward')).toBe('chevron-back');
  expect(forDirection('leaf')).toBe('leaf');
});

test('charts of time and rings keep running from left to right', async () => {
  await render(
    <>
      <WeekChart days={[{ date: '2026-12-26', value: 1, ticked: false }]} target={null} />
      <LineChart points={[{ day: 1, kg: 80 }, { day: 2, kg: 79 }]} />
      <Ring share={0.5} size={64} width={7} color="#000000" track="#ffffff" />
    </>,
  );
  for (const id of ['week-chart', 'line-chart', 'bar']) {
    expect(screen.getByTestId(id, { includeHiddenElements: true })).toHaveStyle({ direction: 'ltr' });
  }
});

test('the minus stays in front of the number', () => {
  expect(inLanguage('ur', () => describeChange(-0.5, 'metric'))).toMatch(/\u200e−0\.5/);
  expect(describeChange(-0.5, 'metric')).toBe('−0.5 kg');
});
