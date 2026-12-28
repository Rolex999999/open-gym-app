import { useColorScheme } from 'react-native';

export type Colors = {
  canvas: string;
  card: string;
  cardTinted: string;
  ink: string;
  inkMuted: string;
  coral: string;
  onCoral: string;
  coralSoft: string;
  onCoralSoft: string;
  hairline: string;
  navBar: string;
  onNavBar: string;
  error: string;
};

export const lightColors: Colors = {
  canvas: '#F7F5F0',
  card: '#FFFFFF',
  cardTinted: '#EFECE4',
  ink: '#161614',
  inkMuted: '#5C5A54',
  coral: '#C4360A',
  onCoral: '#FFFFFF',
  coralSoft: '#FDECE6',
  onCoralSoft: '#8C2708',
  hairline: '#E2DFD7',
  navBar: '#161614',
  onNavBar: '#E2DFD7',
  error: '#B3261E',
};

export const darkColors: Colors = {
  canvas: '#151311',
  card: '#1F1C19',
  cardTinted: '#292521',
  ink: '#F7F4EE',
  inkMuted: '#B5AEA3',
  coral: '#FF7043',
  onCoral: '#151311',
  coralSoft: '#382018',
  onCoralSoft: '#FF9D7D',
  hairline: '#342F2A',
  navBar: '#292521',
  onNavBar: '#B5AEA3',
  error: '#FFB4AB',
};

/** Follows the phone's light or dark setting. */
export const useColors = (): Colors => (useColorScheme() === 'dark' ? darkColors : lightColors);

/**
 * File names of the fonts built into the app (see app.json).
 * Never add `fontWeight` to these: Android would look for another file and use its own font.
 */
export const FONT = {
  title: 'Fraunces_700Bold',
  body: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  mono: 'JetBrainsMono_600SemiBold',
} as const;

export const RADIUS = { sm: 10, md: 16, lg: 22, xl: 28, full: 9999 } as const;
