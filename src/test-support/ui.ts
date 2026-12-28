import { fireEvent, userEvent } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

export const press = async (name: string | RegExp, role: 'button' | 'radio' | 'tab' = 'button') =>
  userEvent.press(await screen.findByRole(role, { name }));

export const type = async (label: string, text: string) =>
  fireEvent.changeText(await screen.findByLabelText(label), text);
