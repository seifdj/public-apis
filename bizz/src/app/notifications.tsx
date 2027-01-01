import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { createElement } from 'react';
import { StyleSheet, View } from 'react-native';

import { shortWhen } from '@/features/messages/ConversationList';
import { markAllNotificationsRead, markNotificationRead, notificationTarget } from '@/features/notifications/api';
import { useNotifications } from '@/features/notifications/hooks';
import { pushSupported } from '@/features/notifications/usePushNotifications';
import { fr } from '@/i18n/fr';
import type { AppNotification } from '@/lib/database.types';
import { queryKeys } from '@/lib/queryClient';
import { colors, spacing, tints } from '@/theme/theme';
import { CutShape, EmptyState, GlassCard, LoadingShapes, PillButton, PressableScale, Screen, ScreenHeader, Text } from '@/ui';
import { Bell, Flag, Gift, Globe, type Icon, Megaphone, MessageCircle, Search, ShieldCheck, Sparkles, Star, Store, Users } from '@/ui/icons';

/** The icon says what the notification is about, so the list can be scanned without reading every title. */
function iconOf(n: AppNotification): Icon {
  const d = (n.data && typeof n.data === 'object' ? n.data : {}) as Record<string, unknown>;
  if (d.rate === true) return Star; // a reminder to rate a shop
  if (n.kind === 'message' || n.kind === 'availability_request') return MessageCircle;
  if (n.kind === 'search_alert') return Search;
  if (n.kind === 'follow') return Users; // someone follows my shop
  if (d.followed === true) return Store; // a shop I follow has published
  if (d.review === true && typeof d.shop_slug === 'string') return Star; // a new review of my shop
  if (d.referral === true || n.kind === 'referral') return Gift;
  if (d.plus === true || d.sponsored === true) return Sparkles;
  if (typeof d.shop_link === 'string') return Globe; // the website link of my shop
  if (d.admin === true) return Megaphone; // a message from the team
  if (d.review === true || d.report_handled === true) return Flag; // publications to validate, a report handled
  if (n.kind === 'moderation') return ShieldCheck; // a decision about one of my contents
  return Bell;
}

function KindIcon({ notification }: { notification: AppNotification }) {
  return (
    <View style={styles.icon}>
      <CutShape color={tints[0]} cut="sm" />
      {createElement(iconOf(notification), { color: colors.text, size: 20 })}
    </View>
  );
}

/** Notifications : messages reçus et alertes de recherche. Un appui ouvre la conversation ou la publication. */
export default function NotificationsScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const query = useNotifications();
  const list = query.data ?? [];
  const hasUnread = list.some((n) => !n.read_at);
  const refresh = () => void client.invalidateQueries({ queryKey: queryKeys.notifications });

  const open = (n: AppNotification) => {
    if (!n.read_at) void markNotificationRead(n.id).then(refresh);
    const target = notificationTarget(n.data);
    if (target) router.push(target);
  };

  return (
    <Screen>
      <ScreenHeader title={fr.notifications.title} />
      {query.isPending ? (
        <LoadingShapes kind="list" />
      ) : list.length === 0 ? (
        <EmptyState icon={<Bell color={colors.primary} size={28} />} title={query.isError ? fr.errors.network : fr.notifications.empty.title} description={query.isError ? undefined : fr.notifications.empty.body} />
      ) : (
        <>
          {hasUnread ? (
            <PillButton label={fr.notifications.markAll} size="sm" variant="secondary" onPress={() => void markAllNotificationsRead().then(refresh)} style={styles.markAll} testID="notifications-read-all" />
          ) : null}
          <GlassCard padding={spacing.md} testID="notifications-list">
            {list.map((n, i) => (
              <PressableScale
                key={n.id}
                accessibilityRole="button"
                accessibilityLabel={`${n.title}, ${n.body ?? ''}`}
                onPress={() => open(n)}
                haptic="none"
                pressedScale={0.98}
                style={[styles.row, i > 0 && styles.divider]}
                testID="notification-row"
              >
                <KindIcon notification={n} />
                <View style={styles.flex}>
                  <View style={styles.line}>
                    <Text variant={n.read_at ? 'body' : 'bodyStrong'} numberOfLines={1} style={styles.flex}>
                      {n.title}
                    </Text>
                    <Text variant="caption" tone="secondary">
                      {shortWhen(n.created_at)}
                    </Text>
                  </View>
                  {n.body ? (
                    <Text variant="caption" tone="secondary" numberOfLines={2}>
                      {n.body}
                    </Text>
                  ) : null}
                </View>
                {n.read_at ? null : <View style={styles.dot} />}
              </PressableScale>
            ))}
          </GlassCard>
        </>
      )}
      {pushSupported ? null : (
        <Text variant="caption" tone="secondary" align="center" style={styles.note}>
          {fr.notifications.pushOff}
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  markAll: { alignSelf: 'flex-end', marginBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  note: { marginTop: spacing.lg },
});
