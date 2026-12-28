import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';

import { useCountUp } from '../useCountUp';

function Counter({ value }: { value: number }) {
  return <Text testID="n">{useCountUp(value)}</Text>;
}
const shown = () => Number(screen.getByTestId('n').props.children);
const wait = (ms: number) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('counts up to the value, and on from there', async () => {
  await render(<Counter value={5000} />);
  await wait(200);
  expect(shown()).toBeGreaterThan(0);
  expect(shown()).toBeLessThan(5000);
  await wait(2000);
  expect(shown()).toBe(5000);
  await screen.rerender(<Counter value={5100} />);
  await wait(100);
  expect(shown()).toBeGreaterThanOrEqual(5000);
  await wait(2000);
  expect(shown()).toBe(5100);
});

test('people who turned animations off see the value at once', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  await render(<Counter value={5000} />);
  await wait(20);
  expect(shown()).toBe(5000);
});
