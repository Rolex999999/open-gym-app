import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { ChoiceCard } from '../ChoiceCard';
import { Ruler, TICK } from '../Ruler';
import { ITEM, Wheel } from '../Wheel';

const seen = jest.fn();
beforeEach(() => seen.mockClear());

function Feet() {
  const [value, setValue] = useState(5);
  return (
    <Wheel
      label="Feet"
      options={[3, 4, 5, 6, 7].map((n) => ({ value: n, label: `${n} ft` }))}
      value={value}
      onChange={(next) => {
        seen(next);
        setValue(next);
      }}
    />
  );
}
const scrollTo = (id: string, at: { x?: number; y?: number }, event = 'momentumScrollEnd') =>
  fireEvent(screen.getByTestId(id), event, {
    nativeEvent: {
      contentOffset: { x: 0, y: 0, ...at },
      contentSize: { width: 30_000, height: 500 },
      layoutMeasurement: { width: 300, height: 96 },
    },
  });
const act = (name: string, on: ReturnType<typeof screen.getByLabelText>) =>
  fireEvent(on, 'accessibilityAction', { nativeEvent: { actionName: name } });

test('a wheel gives the value it stops at, once, and never outside its options', async () => {
  await render(<Feet />);
  await scrollTo('wheel', { y: ITEM * 3 + 5 });
  expect(seen.mock.calls).toEqual([[6]]);
  await scrollTo('wheel', { y: ITEM * 3 });
  expect(seen).toHaveBeenCalledTimes(1);
  await scrollTo('wheel', { y: ITEM * 99 });
  expect(seen).toHaveBeenLastCalledWith(7);
  await scrollTo('wheel', { y: -50 });
  expect(seen).toHaveBeenLastCalledWith(3);
});

test('a value on the wheel can be tapped', async () => {
  await render(<Feet />);
  await fireEvent.press(screen.getByText('4 ft', { includeHiddenElements: true }));
  expect(seen.mock.calls).toEqual([[4]]);
});

test('screen readers can hear and change a wheel', async () => {
  await render(<Feet />);
  const wheel = screen.getByLabelText('Feet');
  expect(wheel).toHaveAccessibilityValue({ text: '5 ft' });
  await act('increment', wheel);
  expect(seen).toHaveBeenLastCalledWith(6);
  await act('increment', wheel);
  await act('increment', wheel);
  expect(seen).toHaveBeenLastCalledWith(7);
  expect(screen.getByLabelText('Feet')).toHaveAccessibilityValue({ text: '7 ft' });
});

function Kilos() {
  const [value, setValue] = useState(700);
  return (
    <Ruler
      label="Weight"
      min={300}
      max={3000}
      value={value}
      describe={(ticks) => `${ticks / 10} kg`}
      onChange={(next) => {
        seen(next);
        setValue(next);
      }}
    />
  );
}

test('a ruler follows the finger and stays inside its limits', async () => {
  await render(<Kilos />);
  // Android may move the ruler by itself while it is laid out.
  await scrollTo('ruler', { x: 0 }, 'scroll');
  expect(seen).not.toHaveBeenCalled();
  await fireEvent(screen.getByTestId('ruler'), 'scrollBeginDrag');
  await scrollTo('ruler', { x: (545 - 300) * TICK }, 'scroll');
  expect(seen).toHaveBeenLastCalledWith(545);
  await scrollTo('ruler', { x: 1e9 }, 'scroll');
  expect(seen).toHaveBeenLastCalledWith(3000);
  await scrollTo('ruler', { x: -20 }, 'scroll');
  expect(seen).toHaveBeenLastCalledWith(300);
});

test('screen readers can hear and change a ruler', async () => {
  await render(<Kilos />);
  const ruler = screen.getByLabelText('Weight');
  expect(ruler).toHaveAccessibilityValue({ text: '70 kg' });
  await act('decrement', ruler);
  expect(seen).toHaveBeenLastCalledWith(695);
});

test('a card says what it is and whether it is chosen', async () => {
  await render(
    <ChoiceCard title="Vegan" note="Only plants" icon="leaf" chosen onPress={seen} />,
  );
  const card = screen.getByRole('radio', { name: 'Vegan, Only plants' });
  expect(card).toBeChecked();
  await fireEvent.press(card);
  expect(seen).toHaveBeenCalledTimes(1);
});

test('the ruler draws the ticks around its value, and never moves itself under a finger', async () => {
  await render(<Kilos />);
  const start = screen.getByTestId('ruler').props.contentOffset;
  await fireEvent(screen.getByTestId('ruler'), 'scrollBeginDrag');
  await scrollTo('ruler', { x: (1500 - 300) * TICK }, 'scroll');
  expect(screen.getByTestId('ruler').props.contentOffset).toEqual(start);
  const drawn = screen.getAllByTestId('part').map((part) => StyleSheet.flatten(part.props.style).left as number);
  expect(Math.min(...drawn)).toBeLessThan((1500 - 300 - 20) * TICK);
  expect(Math.max(...drawn)).toBeGreaterThan((1500 - 300 + 10) * TICK);
  expect(drawn.length).toBeLessThan(30);
});
