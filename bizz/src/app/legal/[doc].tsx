import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { APP_NAME, APP_NAME_PLUS } from '@/config/brand';
import { LEGAL, LEGAL_IS_DRAFT } from '@/config/legal';
import { buildPrivacy, buildTerms, type LegalFacts } from '@/features/legal/content';
import { fr } from '@/i18n/fr';
import { spacing } from '@/theme/theme';
import { GlassCard, Screen, ScreenHeader, Text } from '@/ui';

const facts: LegalFacts = { appName: APP_NAME, plusName: APP_NAME_PLUS, ...LEGAL };

/** CGU and privacy policy (same text as the public web pages, see `features/legal/content.ts`). */
export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const legal = doc === 'privacy' ? buildPrivacy(facts) : buildTerms(facts);
  return (
    <Screen>
      <ScreenHeader />
      <Text variant="h1">{legal.title}</Text>
      <Text variant="caption" tone="secondary" style={styles.updated}>
        {fr.legal.updatedOn(legal.updatedOn)}
      </Text>
      {LEGAL_IS_DRAFT ? (
        <GlassCard style={styles.note} padding={spacing.md}>
          <Text variant="caption" tone="secondary">
            {fr.legal.draft}
          </Text>
        </GlassCard>
      ) : null}
      {legal.sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text variant="h2">{section.title}</Text>
          {section.paragraphs.map((p) => (
            <Text key={p}>{p}</Text>
          ))}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  updated: { marginTop: spacing.xs },
  note: { marginTop: spacing.lg },
  section: { gap: spacing.sm, marginTop: spacing.xl },
});
