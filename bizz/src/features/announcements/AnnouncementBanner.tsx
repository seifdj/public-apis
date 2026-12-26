import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useUserId } from '@/features/auth/AuthProvider';
import { openRoute } from '@/features/notifications/api';
import { fr } from '@/i18n/fr';
import { supabase } from '@/lib/supabase';
import { colors, radius, spacing } from '@/theme/theme';
import { IconButton, PillButton, Text } from '@/ui';
import { Megaphone, X } from '@/ui/icons';

export interface AnnouncementView {
  title: string;
  body: string;
  open: string | null;
}

/** The card itself, also used as the preview in the admin composer. */
export function AnnouncementCard({ item, onOpen, onClose, style }: { item: AnnouncementView; onOpen?: () => void; onClose?: () => void; style?: ViewStyle }) {
  const openLabel = item.open && item.open in fr.accounts.opens ? fr.accounts.opens[item.open as keyof typeof fr.accounts.opens] : null;
  return (
    <View style={[styles.card, style]} testID="announcement-banner">
      <View style={styles.head}>
        <View style={styles.icon}>
          <Megaphone color={colors.textOnAccent} size={16} />
        </View>
        <Text variant="label" tone="secondary" style={styles.flex}>
          {fr.announce.fromTeam}
        </Text>
        {onClose ? <IconButton variant="plain" size={34} label={fr.announce.close} icon={<X color={colors.text} size={18} />} onPress={onClose} testID="announcement-close" /> : null}
      </View>
      <Text variant="bodyStrong">{item.title}</Text>
      <Text style={styles.body}>{item.body}</Text>
      {openLabel ? <PillButton label={openLabel} size="sm" variant="secondary" onPress={onOpen} style={styles.button} testID="announcement-open" /> : null}
    </View>
  );
}

/** Banner of the latest announcement for me (feed, seller space). Closing it hides it on every device. */
export function AnnouncementBanner({ style }: { style?: ViewStyle }) {
  const router = useRouter();
  const userId = useUserId();
  const client = useQueryClient();
  const key = ['announcement', userId];
  const query = useQuery({
    queryKey: key,
    enabled: !!userId,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('current_announcement');
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });
  const dismiss = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.rpc('dismiss_announcement', { p_id: id });
      if (error) throw error;
    },
    onMutate: () => client.setQueryData(key, null),
  });
  const item = query.data;
  if (!item) return null;
  const route = openRoute(item.open);
  return <AnnouncementCard item={item} style={style} onClose={() => dismiss.mutate(item.id)} onOpen={route ? () => router.push(route) : undefined} />;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.accent, padding: spacing.md, gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 2 },
  icon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  body: { color: colors.text },
  button: { alignSelf: 'flex-start', marginTop: spacing.sm },
});
