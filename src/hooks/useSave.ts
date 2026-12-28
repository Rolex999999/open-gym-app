import { useRef, useState } from 'react';

export const SAVE_FAILED =
  'This could not be saved. Check that your phone has free space, then try again.';

/**
 * Runs one save at a time, so a double tap saves once.
 * On success the screen goes away, so only a failure allows another try.
 */
export function useSave() {
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setFailed(false);
    try {
      await work();
    } catch {
      busy.current = false;
      setFailed(true);
      setSaving(false);
    }
  };

  return { save, saving, failed };
}
