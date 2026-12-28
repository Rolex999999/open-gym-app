import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { LANGUAGES, phoneLanguage, t, type Language } from '@/i18n';
import { HelpText } from '@/components/FieldText';
import { FONT, RADIUS, useColors } from '@/theme/theme';

type Props = { chosen: Language; onChoose: (language: Language) => void };

/** Every language in its own letters, with the phone's language first. */
export function LanguageCards({ chosen, onChoose }: Props) {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const phone = phoneLanguage();
  const languages = [...LANGUAGES].sort(
    (a, b) => Number(b.code === phone) - Number(a.code === phone),
  );
  return (
    <>
      <View accessibilityRole="radiogroup" style={styles.cards}>
        {languages.map(({ code, name, english }) => {
          const checked = code === chosen;
          return (
            <Pressable
              key={code}
              accessibilityRole="radio"
              accessibilityLabel={name === english ? name : `${name}, ${english}`}
              accessibilityState={{ checked }}
              onPress={() => onChoose(code)}
              style={[
                styles.card,
                fontScale > 1.3 && styles.wide,
                {
                  backgroundColor: checked ? colors.coralSoft : colors.card,
                  borderColor: checked ? colors.coral : colors.hairline,
                },
              ]}>
              <Text style={[styles.name, { color: checked ? colors.onCoralSoft : colors.ink }]}>
                {name}
              </Text>
              {name !== english && (
                <Text style={[styles.english, { color: checked ? colors.onCoralSoft : colors.inkMuted }]}>
                  {english}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
      <HelpText>
        {t('The translations were made by an AI, and native speakers have not checked them yet.')}
      </HelpText>
    </>
  );
}

const styles = StyleSheet.create({
  cards: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 68,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderWidth: 2,
    borderRadius: RADIUS.lg,
  },
  wide: { flexBasis: '100%' },
  // The phone's own bold font has the letters of every language.
  name: { fontSize: 18, fontWeight: 'bold' },
  english: { fontFamily: FONT.body, fontSize: 13 },
});
