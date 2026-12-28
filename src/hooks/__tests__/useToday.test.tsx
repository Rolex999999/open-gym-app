import { act, render, screen } from '@testing-library/react-native';
import { AppState, Text } from 'react-native';

import { useToday } from '@/hooks/useToday';

const Probe = () => <Text>{useToday()}</Text>;

beforeEach(() => jest.useFakeTimers({ now: new Date(2026, 11, 26, 23, 59, 30) }));
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('today changes at midnight while open, every night', async () => {
  await render(<Probe />);
  expect(screen.getByText('2026-12-26')).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTime(31_000));
  expect(screen.getByText('2026-12-27')).toBeOnTheScreen();
  await act(async () => jest.advanceTimersByTime(24 * 3600_000));
  expect(screen.getByText('2026-12-28')).toBeOnTheScreen();
});

test('today is checked when the app comes back', async () => {
  const listen = jest.spyOn(AppState, 'addEventListener');
  await render(<Probe />);
  jest.setSystemTime(new Date(2026, 11, 29, 8));
  await act(async () => listen.mock.calls.forEach(([, f]) => f('active')));
  expect(screen.getByText('2026-12-29')).toBeOnTheScreen();
});
