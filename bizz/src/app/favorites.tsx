import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FollowedShops } from '@/features/social/FollowedShops';
import { SavedGrid } from '@/features/social/SavedGrid';
import { fr } from '@/i18n/fr';
import { spacing } from '@/theme/theme';
import { Chip, Screen, ScreenHeader } from '@/ui';

type Section = 'articles' | 'shops';
const sections: Section[] = ['articles', 'shops'];

/** Favoris, opened from the searcher profile: the articles I saved and the shops I follow. */
export default function FavoritesScreen() {
  const [section, setSection] = useState<Section>('articles');
  return (
    <Screen>
      <ScreenHeader title={fr.nav.favorites} />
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
  sections: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
});
