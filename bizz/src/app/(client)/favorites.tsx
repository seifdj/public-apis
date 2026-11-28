import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FollowedShops } from '@/features/social/FollowedShops';
import { SavedGrid } from '@/features/social/SavedGrid';
import { fr } from '@/i18n/fr';
import { spacing } from '@/theme/theme';
import { Chip, Screen, Text } from '@/ui';

type Section = 'articles' | 'shops';
const sections: Section[] = ['articles', 'shops'];

/** Searcher "Favoris" tab: the articles I saved and the shops I follow. */
export default function FavoritesScreen() {
  const [section, setSection] = useState<Section>('articles');
  return (
    <Screen withTabBar>
      <Text variant="h1">{fr.nav.favorites}</Text>
      <View style={styles.sections}>
        {sections.map((s) => (
          <Chip key={s} label={fr.library.sections[s]} selected={section === s} onPress={() => setSection(s)} testID={`favorites-${s}`} onBackground />
        ))}
      </View>
      {section === 'articles' ? <SavedGrid /> : <FollowedShops />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  sections: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.lg },
});
