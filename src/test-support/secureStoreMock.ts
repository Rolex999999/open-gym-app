const saved = new Map<string, string>();

/** Stands in for Android's encrypted storage. */
export const testKeys = {
  saved,
  /** Makes reading fail, as when Android can no longer decrypt an entry. */
  broken: false,
  /** Makes saving and deleting fail. */
  full: false,
  reset() {
    saved.clear();
    testKeys.broken = false;
    testKeys.full = false;
  },
};

export async function getItemAsync(name: string) {
  if (testKeys.broken) throw new Error('could not decrypt');
  return saved.get(name) ?? null;
}

export async function setItemAsync(name: string, value: string) {
  if (testKeys.full) throw new Error('could not save');
  saved.set(name, value);
}

export async function deleteItemAsync(name: string) {
  if (testKeys.full) throw new Error('could not delete');
  saved.delete(name);
}
