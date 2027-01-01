import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useSwitchMode } from '@/features/account/hooks';
import { useUnreadCounts } from '@/features/messages/hooks';
import { fr } from '@/i18n/fr';
import { colors, spacing } from '@/theme/theme';
import { CutShape, PillButton, Text } from '@/ui';
import { Search, Store } from '@/ui/icons';

/**
 * The bridge between the two worlds of a seller account. Shown in the seller space (`current="seller"`:
 * go and browse like a searcher) and in the searcher profile of someone who has a shop
 * (`current="client"`: back to the seller space). A searcher without a shop never sees it.
 */
export function ModeSwitchCard({ current }: { current: 'seller' | 'client' }) {
  const router = useRouter();
  const switchMode = useSwitchMode();
  const unread = useUnreadCounts().data;
  const inSeller = current === 'seller';
  // what is waiting on the other side
  const waiting = inSeller ? (unread?.client ?? 0) : (unread?.seller ?? 0);
  const copy = inSeller ? fr.modes.fromSeller : fr.modes.fromClient;

  const onSwitch = () =>
    switchMode.mutate(inSeller ? 'client' : 'seller', {
      onSuccess: () => router.replace(inSeller ? '/(client)/feed' : '/(seller)/dashboard'),
    });

  return (
    <View style={styles.root} testID="mode-card">
      {/* a white block: the ink is kept for the one hero of the screen above it */}
      <CutShape color={colors.surface} cut="lg" />
      <Text variant="label" style={styles.label}>
        {copy.label}
      </Text>
      <Text style={styles.body}>{waiting > 0 ? copy.waiting(waiting) : copy.body}</Text>
      <View style={styles.action}>
        <PillButton
          label={copy.action}
          variant="accent"
          fullWidth
          icon={inSeller ? <Search color={colors.textOnAccent} size={18} strokeWidth={2.6} /> : <Store color={colors.textOnAccent} size={18} strokeWidth={2.4} />}
          loading={switchMode.isPending}
          onPress={onSwitch}
          testID={inSeller ? 'switch-client' : 'switch-seller'}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { padding: spacing.lg },
  label: { color: colors.accentText },
  body: { color: colors.text, marginTop: spacing.xs },
  action: { marginTop: spacing.md },
});
