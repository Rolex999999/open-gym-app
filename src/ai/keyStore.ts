import * as SecureStore from 'expo-secure-store';

import { PROVIDER_IDS, type ProviderId } from './providers';

/** Only this file touches the saved key. Never log a key or put it in an error. */
const nameOf = (id: ProviderId) => `aiKey.${id}`;

/**
 * Null when this cannot be a key. Android's network code repeats a header it cannot send in its
 * error, so anything but plain visible characters must never get that far.
 */
export function cleanKey(typed: string): string | null {
  const key = typed.trim();
  return /^[\x21-\x7e]{1,500}$/.test(key) ? key : null;
}

/** Rejects when Android can no longer decrypt the entry. */
export const readKey = (id: ProviderId): Promise<string | null> =>
  SecureStore.getItemAsync(nameOf(id));

export const saveKey = (id: ProviderId, key: string): Promise<void> =>
  SecureStore.setItemAsync(nameOf(id), key);

export const deleteKey = (id: ProviderId): Promise<void> => SecureStore.deleteItemAsync(nameOf(id));

/** Also deletes entries that Android can no longer decrypt. */
export async function deleteAllKeys(): Promise<void> {
  await Promise.all(PROVIDER_IDS.map(deleteKey));
}
