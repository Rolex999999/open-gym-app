import { act } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

const listeners = new Set<(state: AppStateStatus) => void>();

/** Lets a test leave and reopen the app. Call before rendering. */
export function followAppState() {
  listeners.clear();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    const add = listener as (state: AppStateStatus) => void;
    listeners.add(add);
    return { remove: () => listeners.delete(add) } as never;
  });
}

export const comeBack = () => act(async () => [...listeners].forEach((tell) => tell('active')));
