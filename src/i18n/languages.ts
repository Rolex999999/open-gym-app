/** `name` is how people who speak it write it. `english` helps everyone else. */
export const LANGUAGES = [
  { code: 'en', name: 'English', english: 'English' },
  { code: 'hi', name: 'हिन्दी', english: 'Hindi' },
  { code: 'hinglish', name: 'Hinglish', english: 'Hindi + English' },
  { code: 'bn', name: 'বাংলা', english: 'Bengali' },
  { code: 'mr', name: 'मराठी', english: 'Marathi' },
  { code: 'te', name: 'తెలుగు', english: 'Telugu' },
  { code: 'ta', name: 'தமிழ்', english: 'Tamil' },
  { code: 'gu', name: 'ગુજરાતી', english: 'Gujarati' },
  { code: 'ur', name: 'اردو', english: 'Urdu' },
  { code: 'kn', name: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'or', name: 'ଓଡ଼ିଆ', english: 'Odia' },
  { code: 'ml', name: 'മലയാളം', english: 'Malayalam' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', english: 'Punjabi' },
  { code: 'as', name: 'অসমীয়া', english: 'Assamese' },
  { code: 'bho', name: 'भोजपुरी', english: 'Bhojpuri' },
  { code: 'es', name: 'Español', english: 'Spanish' },
  { code: 'pt', name: 'Português (Brasil)', english: 'Portuguese' },
  { code: 'fr', name: 'Français', english: 'French' },
  { code: 'de', name: 'Deutsch', english: 'German' },
  { code: 'it', name: 'Italiano', english: 'Italian' },
  { code: 'nl', name: 'Nederlands', english: 'Dutch' },
  { code: 'pl', name: 'Polski', english: 'Polish' },
  { code: 'ru', name: 'Русский', english: 'Russian' },
  { code: 'tr', name: 'Türkçe', english: 'Turkish' },
  { code: 'ar', name: 'العربية', english: 'Arabic' },
  { code: 'id', name: 'Bahasa Indonesia', english: 'Indonesian' },
  { code: 'vi', name: 'Tiếng Việt', english: 'Vietnamese' },
  { code: 'ja', name: '日本語', english: 'Japanese' },
  { code: 'ko', name: '한국어', english: 'Korean' },
  { code: 'zh', name: '简体中文', english: 'Chinese' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

export const isLanguage = (value: unknown): value is Language =>
  LANGUAGES.some(({ code }) => code === value);

export const isRightToLeft = (language: Language) => language === 'ur' || language === 'ar';

type Rule = (n: number) => number;
const oneOrMany: Rule = (n) => (n === 1 ? 0 : 1);
const zeroIsOne: Rule = (n) => (n <= 1 ? 0 : 1);
/** Also 1.5. */
const underTwoIsOne: Rule = (n) => (n < 2 ? 0 : 1);
const same: Rule = () => 0;

/** The order of the forms in a language file. */
const RULES: Partial<Record<Language, Rule>> = {
  hi: zeroIsOne,
  hinglish: zeroIsOne,
  bho: zeroIsOne,
  bn: zeroIsOne,
  as: zeroIsOne,
  gu: zeroIsOne,
  kn: zeroIsOne,
  pa: zeroIsOne,
  fr: underTwoIsOne,
  pt: underTwoIsOne,
  id: same,
  vi: same,
  ja: same,
  ko: same,
  zh: same,
  // 1, 21; 2 to 4, 22, and fractions; the rest.
  ru: (n) => {
    if (!Number.isInteger(n)) return 1;
    if (n % 10 === 1 && n % 100 !== 11) return 0;
    return n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 1 : 2;
  },
  // 1; 2 to 4, 22; the rest, and fractions.
  pl: (n) => {
    if (!Number.isInteger(n)) return 2;
    if (n === 1) return 0;
    return n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 1 : 2;
  },
  // 0; 1; 2; 3 to 10; 11 to 99; the rest, and fractions.
  ar: (n) => {
    if (!Number.isInteger(n)) return 5;
    if (n <= 2) return n;
    const rest = n % 100;
    if (rest >= 3 && rest <= 10) return 3;
    return rest >= 11 ? 4 : 5;
  },
};

/** Which form of a text goes with this number. */
export const pluralIndex = (language: Language, n: number): number =>
  (RULES[language] ?? oneOrMany)(Math.abs(n));

/** How many forms a language needs. */
export const pluralForms = (language: Language): number => {
  const rule = RULES[language] ?? oneOrMany;
  return Math.max(...Array.from({ length: 200 }, (_, n) => rule(n))) + 1;
};
