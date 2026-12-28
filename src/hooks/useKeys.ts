import { useState } from 'react';

type Keys = { list: readonly number[]; next: number };

const fit = ({ list, next }: Keys, length: number): Keys => {
  const more = Math.max(0, length - list.length);
  return {
    list: [...list.slice(0, length), ...Array.from({ length: more }, (_, i) => next + i)],
    next: next + more,
  };
};

/** Keys for a list whose items have no id, so an open menu moves and goes away with its own item. */
export function useKeys(length: number) {
  const [saved, setKeys] = useState<Keys>({ list: [], next: 0 });
  let keys = saved;
  if (keys.list.length !== length) {
    keys = fit(keys, length);
    setKeys(keys);
  }
  return {
    keys: keys.list,
    /** Call these together with the same change to the list itself. */
    changeKeys: (change: (old: readonly number[]) => readonly number[]) =>
      setKeys((old) => ({ ...old, list: change(old.list) })),
  };
}
