import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { I18nManager } from 'react-native';

import type { Db } from '@/storage/db';
import { useRestart } from '@/storage/RestartProvider';
import { getSetting, setSetting, setSettings } from '@/storage/settings';

import {
  getLanguage,
  isLanguage,
  isRightToLeft,
  phoneLanguage,
  setCurrentLanguage,
  type Language,
} from '.';
import { reloadAppAsync } from './reload';

const LANGUAGE = 'language';
/** The language the app last restarted for, so it can never restart again and again. */
const TURNED_FOR = 'turnedFor';

type State = {
  language: Language;
  /** False while the app only follows the phone. */
  chosen: boolean;
  /** Rejects, and changes nothing, when the phone cannot save. */
  choose(language: Language): Promise<void>;
};

const LanguageContext = createContext<State | null>(null);
const isLanguageOrNull = (value: unknown): value is Language | null =>
  value === null || isLanguage(value);

/** Android only turns the pages around when the app starts. */
const runsWrongWay = (language: Language) =>
  I18nManager.getConstants().isRTL !== isRightToLeft(language);

/** Such as after choosing Urdu, restoring a backup or changing the language of the phone. */
async function turnAround(db: Db, language: Language): Promise<void> {
  const turnedFor = await getSetting<Language | null>(db, TURNED_FOR, isLanguageOrNull, null);
  if (!runsWrongWay(language)) {
    if (turnedFor !== null) await setSetting(db, TURNED_FOR, null);
    return;
  }
  const rightToLeft = isRightToLeft(language);
  I18nManager.allowRTL(rightToLeft);
  I18nManager.forceRTL(rightToLeft);
  if (turnedFor === language) return;
  await setSetting(db, TURNED_FOR, language);
  await reloadAppAsync();
}

async function load(db: Db): Promise<Language | null> {
  const saved = await getSetting<Language | null>(db, LANGUAGE, isLanguageOrNull, null);
  await turnAround(db, saved ?? phoneLanguage());
  return saved;
}

/** Everything inside is shown in the chosen language. */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const restart = useRestart();
  const [state, setState] = useState<Omit<State, 'choose'> | null>(null);

  useEffect(() => {
    let current = true;
    const start = (saved: Language | null) => {
      if (!current) return;
      const language = saved ?? phoneLanguage();
      setCurrentLanguage(language);
      setState({ language, chosen: saved !== null });
    };
    load(db).then(start, () => start(null));
    return () => {
      current = false;
    };
  }, [db]);

  if (!state) return null;

  const choose = async (language: Language) => {
    await setSettings(db, { [LANGUAGE]: language, [TURNED_FOR]: null });
    if (runsWrongWay(language)) return turnAround(db, language);
    // Pages remember their texts, so they start again.
    if (language !== getLanguage() || !state.chosen) restart();
  };
  return (
    <LanguageContext.Provider value={{ ...state, choose }}>{children}</LanguageContext.Provider>
  );
}

export function useLanguage(): State {
  const state = useContext(LanguageContext);
  if (!state) throw new Error('useLanguage must be used within a <LanguageProvider>');
  return state;
}
