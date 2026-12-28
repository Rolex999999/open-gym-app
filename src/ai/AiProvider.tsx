import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import type { Db } from '@/storage/db';
import { getSetting, setSettings } from '@/storage/settings';

import { cleanKey, deleteKey, readKey, saveKey } from './keyStore';
import {
  isModelName,
  isModels,
  isProviderId,
  isProviderOrNull,
  PROVIDER_IDS,
  PROVIDERS,
  type Models,
  type ProviderId,
} from './providers';

type KeyState = 'none' | 'saved' | 'unreadable';
type Saved = {
  provider: ProviderId | null;
  models: Models;
  agreed: ProviderId[];
  chatAgreed: ProviderId[];
  sharesDetails: ProviderId[];
  keys: Record<ProviderId, KeyState>;
};

/** Never holds the key itself. Whoever sends a request reads it from `keyStore` just before. */
export type AiState = {
  loading: boolean;
  provider: ProviderId | null;
  /** Empty until a company is chosen. */
  model: string;
  hasKey: boolean;
  /** Android cannot decrypt the saved key, so it must be entered again. */
  keyUnreadable: boolean;
  /** The person agreed to send photos to this company. */
  agreed: boolean;
  /** The person agreed to send chat questions to this company. */
  chatAgreed: boolean;
  /** Chat may also send the details that its page shows. */
  sharesDetails: boolean;
  /** These reject, and change nothing, when the phone cannot save. */
  choose(id: ProviderId): Promise<void>;
  setModel(name: string): Promise<void>;
  saveKey(typed: string): Promise<void>;
  removeKey(): Promise<void>;
  agree(): Promise<void>;
  agreeToChat(shareDetails: boolean): Promise<void>;
  setSharesDetails(on: boolean): Promise<void>;
};

const NO_KEYS: Saved['keys'] = { openai: 'none', claude: 'none', gemini: 'none', openrouter: 'none' };
const NOTHING: Saved = {
  provider: null,
  models: {},
  agreed: [],
  chatAgreed: [],
  sharesDetails: [],
  keys: NO_KEYS,
};

const isAgreed = (value: unknown): value is ProviderId[] =>
  Array.isArray(value) && value.every(isProviderId);

const keyState = (id: ProviderId): Promise<KeyState> =>
  readKey(id).then(
    (key) => (key === null ? 'none' : 'saved'),
    () => 'unreadable',
  );

async function load(db: Db): Promise<Saved> {
  const states = await Promise.all(PROVIDER_IDS.map(keyState));
  return {
    provider: await getSetting(db, 'aiProvider', isProviderOrNull, null),
    models: await getSetting<Models>(db, 'aiModels', isModels, {}),
    agreed: await getSetting<ProviderId[]>(db, 'aiAgreed', isAgreed, []),
    chatAgreed: await getSetting<ProviderId[]>(db, 'aiChatAgreed', isAgreed, []),
    sharesDetails: await getSetting<ProviderId[]>(db, 'aiChatDetails', isAgreed, []),
    keys: Object.fromEntries(PROVIDER_IDS.map((id, i) => [id, states[i]])) as Saved['keys'],
  };
}

const AiContext = createContext<AiState | null>(null);

export function AiProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [loaded, setLoaded] = useState<Saved | null>(null);

  useEffect(() => {
    // Without these settings only photo scanning is missing, so the app still opens.
    load(db).then(setLoaded, () => setLoaded(NOTHING));
  }, [db]);

  const saved = loaded ?? NOTHING;
  const { provider } = saved;
  const update = (change: (old: Saved) => Partial<Saved>) =>
    setLoaded((old) => old && { ...old, ...change(old) });
  const setKey = (id: ProviderId, state: KeyState) =>
    update((old) => ({ keys: { ...old.keys, [id]: state } }));
  const chosen = () => {
    if (!provider) throw new Error('No AI company is chosen');
    return provider;
  };

  const sharers = (on: boolean) => {
    const others = saved.sharesDetails.filter((id) => id !== provider);
    return on ? [...others, chosen()] : others;
  };

  const state: AiState = {
    loading: loaded === null,
    provider,
    model: provider ? (saved.models[provider] ?? PROVIDERS[provider].models[0].id) : '',
    hasKey: provider !== null && saved.keys[provider] === 'saved',
    keyUnreadable: provider !== null && saved.keys[provider] === 'unreadable',
    agreed: provider !== null && saved.agreed.includes(provider),
    chatAgreed: provider !== null && saved.chatAgreed.includes(provider),
    sharesDetails: provider !== null && saved.sharesDetails.includes(provider),
    choose: async (id) => {
      await setSettings(db, { aiProvider: id });
      update(() => ({ provider: id }));
    },
    setModel: async (name) => {
      const model = name.trim();
      if (!isModelName(model)) throw new Error('Not a model name');
      const models = { ...saved.models, [chosen()]: model };
      await setSettings(db, { aiModels: models });
      update(() => ({ models }));
    },
    saveKey: async (typed) => {
      const id = chosen();
      const key = cleanKey(typed);
      if (!key) throw new Error('Not a key');
      await saveKey(id, key);
      setKey(id, 'saved');
    },
    removeKey: async () => {
      const id = chosen();
      await deleteKey(id);
      setKey(id, 'none');
    },
    agree: async () => {
      const agreed = [...new Set([...saved.agreed, chosen()])];
      await setSettings(db, { aiAgreed: agreed });
      update(() => ({ agreed }));
    },
    agreeToChat: async (share) => {
      const sharesDetails = sharers(share);
      const chatAgreed = [...new Set([...saved.chatAgreed, chosen()])];
      await setSettings(db, { aiChatAgreed: chatAgreed, aiChatDetails: sharesDetails });
      update(() => ({ chatAgreed, sharesDetails }));
    },
    setSharesDetails: async (on) => {
      const sharesDetails = sharers(on);
      await setSettings(db, { aiChatDetails: sharesDetails });
      update(() => ({ sharesDetails }));
    },
  };

  return <AiContext.Provider value={state}>{children}</AiContext.Provider>;
}

export function useAi(): AiState {
  const state = useContext(AiContext);
  if (!state) throw new Error('useAi must be used within an <AiProvider>');
  return state;
}
