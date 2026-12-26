import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useShopInk } from '@/features/studio/ink';
import { fr } from '@/i18n/fr';
import { radius, sizes, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { ChevronDown } from '@/ui/icons';

/**
 * Shop page: the practical details (reply time, address, hours, delivery, payment) folded behind one line, so the
 * page opens on what the shop sells. The line says what is inside (« Ouvert · Retrait · Livraison ») and a press
 * unfolds it in place.
 */
export function ShopInfoFold({ summary, children }: { summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ink = useShopInk();
  return (
    <View style={styles.root} testID="shop-practical">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        accessibilityLabel={summary ? `${fr.shop.practical.title}, ${summary}` : fr.shop.practical.title}
        onPress={() => setOpen((o) => !o)}
        style={[styles.line, { backgroundColor: ink.panel }]}
        testID="shop-practical-toggle"
      >
        <Text variant="label" style={{ color: ink.text }}>
          {fr.shop.practical.title}
        </Text>
        <Text variant="caption" numberOfLines={1} style={[styles.summary, { color: ink.secondary }]}>
          {summary}
        </Text>
        <View style={open ? styles.flipped : undefined}>
          <ChevronDown color={ink.secondary} size={16} />
        </View>
      </Pressable>
      {open ? (
        <View style={styles.body} testID="shop-practical-body">
          {children}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: spacing.lg },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: sizes.touchMin, paddingHorizontal: spacing.md, borderRadius: radius.lg },
  summary: { flex: 1 },
  flipped: { transform: [{ rotate: '180deg' }] },
  body: { paddingTop: spacing.sm, gap: spacing.xs },
});
