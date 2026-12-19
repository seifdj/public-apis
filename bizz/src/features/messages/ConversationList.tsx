import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { useMyShop } from '@/features/account/hooks';

import { useUserId } from '@/features/auth/AuthProvider';
import type { Conversation, Side } from '@/features/messages/api';
import { useConversations } from '@/features/messages/hooks';
import { fr } from '@/i18n/fr';
import { replySpeed } from '@/lib/replyTime';
import { colors, fonts, radius, spacing } from '@/theme/theme';
import { Avatar, Chip, CutShape, EmptyState, GlassCard, PressableScale, Screen, Text } from '@/ui';
import { Clock, MessageCircle } from '@/ui/icons';

const timeFormat = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

/** "14:32" for today, "Hier", else "12 nov." */
export function shortWhen(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (date.getTime() >= startOfToday) return timeFormat.format(date);
  if (date.getTime() >= startOfToday - 86_400_000) return fr.messages.yesterday;
  return dayFormat.format(date);
}

function preview(c: Conversation, mine: boolean): string {
  const text = c.last_message_preview ?? (c.last_message_kind === 'image' ? fr.messages.photo : '');
  return mine ? `${fr.messages.you}${text}` : text;
}

/** Seller side: the client wrote last (or asked if it is available) and I have not answered yet. */
export function needsReply(c: Pick<Conversation, 'is_request_pending' | 'last_sender_id' | 'client_id' | 'unread'>): boolean {
  return c.is_request_pending || c.unread > 0 || (!!c.last_sender_id && c.last_sender_id === c.client_id);
}

type SellerFilter = 'all' | 'toReply' | 'replied';
const SELLER_FILTERS: SellerFilter[] = ['all', 'toReply', 'replied'];

function Row({ conversation: c, side, first, onPress }: { conversation: Conversation; side: Side; first: boolean; onPress: () => void }) {
  const userId = useUserId();
  const name = side === 'client' ? (c.shop_name ?? fr.messages.shopGone) : (c.client_name ?? (c.client_username ? `@${c.client_username}` : fr.messages.clientGone));
  const avatar = side === 'client' ? c.shop_avatar_url : c.client_avatar_url;
  const unread = c.unread > 0;
  const toReply = side === 'seller' && needsReply(c);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${name}${unread ? `, ${c.unread}` : ''}`}
      onPress={onPress}
      haptic="none"
      pressedScale={0.98}
      style={[styles.row, !first && styles.divider]}
      testID="conversation-row"
    >
      <Avatar name={name} uri={avatar} size={48} />
      <View style={styles.flex}>
        <View style={styles.line}>
          <Text variant="title" numberOfLines={1} style={styles.name}>
            {name}
          </Text>
          {c.last_message_at ? (
            <Text variant="caption" tone={unread ? 'default' : 'secondary'}>
              {shortWhen(c.last_message_at)}
            </Text>
          ) : null}
        </View>
        <View style={styles.line}>
          <Text variant={unread ? 'bodyStrong' : 'body'} tone={unread ? 'default' : 'secondary'} numberOfLines={1} style={styles.flex}>
            {preview(c, c.last_sender_id === userId)}
          </Text>
          {toReply ? (
            <View style={styles.tag} testID="conversation-to-reply">
              <CutShape color={colors.accent} cut="xs" radius={2} />
              <Text variant="label" style={styles.count}>
                {fr.messages.toReply}
              </Text>
            </View>
          ) : unread ? (
            <View style={styles.tag} testID="conversation-unread">
              <CutShape color={colors.accent} cut="xs" radius={2} />
              <Text variant="label" style={styles.count}>
                {c.unread > 99 ? '99+' : c.unread}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

/** Messages tab, on the client side (my questions to shops) or the seller side (requests from clients). */
export function ConversationList({ side }: { side: Side }) {
  const router = useRouter();
  const query = useConversations(side);
  const all = query.data ?? [];
  const [filter, setFilter] = useState<SellerFilter>('all');
  const waiting = side === 'seller' ? all.filter(needsReply) : [];
  const list = side === 'client' || filter === 'all' ? all : filter === 'toReply' ? waiting : all.filter((c) => !needsReply(c));
  const empty = side === 'client' ? fr.messages.emptyClient : fr.messages.emptySeller;
  // how fast I answer, as my clients see it on the shop page
  const shop = useMyShop().data;
  const speed = side === 'seller' ? replySpeed(shop?.reply_minutes) : null;
  return (
    <Screen withTabBar>
      <Text variant="h1" style={styles.heading}>
        {fr.messages.title}
      </Text>
      {side === 'seller' && all.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} style={styles.filterBar}>
          {SELLER_FILTERS.map((f) => (
            <Chip key={f} label={f === 'toReply' ? fr.messages.filters.toReply(waiting.length) : fr.messages.filters[f]} selected={filter === f} onPress={() => setFilter(f)} testID={`messages-filter-${f}`} />
          ))}
        </ScrollView>
      ) : null}
      {speed && all.length > 0 ? (
        <View style={styles.speed} testID="my-reply-speed">
          <Clock color={colors.text} size={16} />
          <Text variant="caption" style={styles.flex}>
            <Text variant="caption" style={styles.strong}>
              {fr.messages.yourSpeed[speed]}
            </Text>{' '}
            {fr.messages.speedShown}
          </Text>
        </View>
      ) : null}
      {query.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : all.length > 0 && list.length === 0 ? (
        <EmptyState icon={<MessageCircle color={colors.primary} size={28} />} title={filter === 'toReply' ? fr.messages.emptyToReply : fr.messages.emptyReplied} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<MessageCircle color={colors.primary} size={28} />}
          title={query.isError ? fr.errors.network : empty.title}
          description={query.isError ? undefined : empty.body}
          // a client with no message yet: one tap back to the publications
          actionLabel={side === 'client' && !query.isError ? fr.library.explore : undefined}
          onAction={() => router.push('/feed')}
        />
      ) : (
        <GlassCard padding={spacing.md} testID="conversation-list">
          {list.map((c, i) => (
            <Row key={c.id} conversation={c} side={side} first={i === 0} onPress={() => router.push({ pathname: '/conversation/[id]', params: { id: c.id, as: side } })} />
          ))}
        </GlassCard>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { marginBottom: spacing.lg },
  loader: { marginTop: spacing.xxxl },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1 },
  tag: { paddingLeft: 7, paddingRight: 11, paddingVertical: 2, minWidth: 24, alignItems: 'center' },
  count: { color: colors.textOnAccent },
  filterBar: { flexGrow: 0, marginBottom: spacing.md },
  filters: { gap: spacing.sm },
  speed: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, marginBottom: spacing.md, borderRadius: radius.md, backgroundColor: colors.soft },
  strong: { fontFamily: fonts.bodyBold, color: colors.text },
});
