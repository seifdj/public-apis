import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { CutShape, PressableScale, Text } from '@/ui';
import { Compass, type Icon, Store } from '@/ui/icons';

export type PublishMode = 'feed' | 'showcase';

const options: { mode: PublishMode; title: string; hint: string; icon: Icon }[] = [
  { mode: 'feed', title: fr.showcase.modeFeed, hint: fr.showcase.modeFeedHint, icon: Compass },
  { mode: 'showcase', title: fr.showcase.modeShowcase, hint: fr.showcase.modeShowcaseHint, icon: Store },
];

/** Where the new article goes: a publication in the feed, or straight into the shop showcase. */
export function PublishModeSwitch({ mode, onChange }: { mode: PublishMode; onChange: (mode: PublishMode) => void }) {
  return (
    <View style={styles.root} accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = o.mode === mode;
        const fg = selected ? colors.textOnPrimary : colors.text;
        return (
          <PressableScale
            key={o.mode}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${o.title}. ${o.hint}`}
            onPress={() => onChange(o.mode)}
            style={styles.option}
            testID={`publish-mode-${o.mode}`}
          >
            <CutShape color={selected ? colors.primary : colors.surface} cut="md" />
            <View style={styles.head}>
              <o.icon color={selected ? colors.accent : colors.text} size={18} strokeWidth={2.2} />
              <Text variant="button" style={{ color: fg }}>
                {o.title}
              </Text>
            </View>
            <Text variant="caption" style={{ color: selected ? 'rgba(255, 255, 255, 0.72)' : colors.textSecondary }}>
              {o.hint}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  option: { flex: 1, paddingVertical: spacing.md, paddingLeft: spacing.md, paddingRight: spacing.lg, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
