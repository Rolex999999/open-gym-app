export const PROVIDER_IDS = ['openai', 'claude', 'gemini', 'openrouter'] as const;
export type ProviderId = (typeof PROVIDER_IDS)[number];

export type AiCompany = {
  name: string;
  /** Who receives the photo. */
  sentTo: string;
  keyUrl: string;
  priceUrl: string;
  /** The first one is chosen until the person picks another. */
  models: { id: string; label: string; /** A text to translate. */ note?: string }[];
};

export const PROVIDERS: Record<ProviderId, AiCompany> = {
  openai: {
    name: 'OpenAI',
    sentTo: 'OpenAI',
    keyUrl: 'https://platform.openai.com/api-keys',
    priceUrl: 'https://developers.openai.com/api/docs/pricing',
    models: [
      { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
      { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', note: 'costs less' },
      { id: 'gpt-6-luna', label: 'GPT-6 Luna', note: 'costs least' },
    ],
  },
  claude: {
    name: 'Claude',
    sentTo: 'Claude (Anthropic)',
    keyUrl: 'https://platform.claude.com/keys/api-keys',
    priceUrl: 'https://platform.claude.com/docs/en/about-claude/pricing',
    models: [
      { id: 'claude-opus-5-6', label: 'Opus 5.6' },
      { id: 'claude-sonnet-5-6', label: 'Sonnet 5.6', note: 'costs less' },
      { id: 'claude-haiku-5-5', label: 'Haiku 5.5', note: 'costs least' },
    ],
  },
  gemini: {
    name: 'Gemini',
    sentTo: 'Gemini (Google)',
    keyUrl: 'https://aistudio.google.com/apikey',
    priceUrl: 'https://aistudio.google.com/docs/pricing',
    models: [
      { id: 'gemini-helium', label: 'Helium' },
      { id: 'gemini-4-carbon', label: '4 Carbon', note: 'costs more' },
      { id: 'gemini-3.5-flash-lite', label: '3.5 Flash-Lite', note: 'costs least' },
    ],
  },
  openrouter: {
    name: 'OpenRouter',
    sentTo: 'OpenRouter, which passes them to the company that runs the model',
    keyUrl: 'https://openrouter.ai/keys',
    priceUrl: 'https://openrouter.ai/models',
    models: [
      { id: 'google/gemini-helium', label: 'Gemini Helium' },
      { id: 'anthropic/claude-opus-5.6', label: 'Claude Opus 5.6', note: 'costs more' },
      { id: 'openai/gpt-6.2-sol', label: 'GPT-6.2 Sol' },
      { id: 'openai/gpt-6-luna', label: 'GPT-6 Luna', note: 'costs least' },
    ],
  },
};

export const isProviderId = (value: unknown): value is ProviderId =>
  (PROVIDER_IDS as readonly unknown[]).includes(value);

/** Model names are typed by people, but never contain spaces or odd characters. */
export const isModelName = (value: unknown): value is string =>
  typeof value === 'string' && /^[\x21-\x7e]{1,100}$/.test(value);

export const isProviderOrNull = (value: unknown): value is ProviderId | null =>
  value === null || isProviderId(value);

/** The model chosen for each company, where it is not the first one. */
export type Models = Partial<Record<ProviderId, string>>;

export const isModels = (value: unknown): value is Models =>
  typeof value === 'object' &&
  value !== null &&
  Object.entries(value).every(([id, name]) => isProviderId(id) && isModelName(name));
