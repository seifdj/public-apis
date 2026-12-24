import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { useMyShop } from '@/features/account/hooks';
import { useUserId } from '@/features/auth/AuthProvider';
import { markConversationRead, sendMessage, type Side, uploadMessagePhoto } from '@/features/messages/api';
import { shortWhen } from '@/features/messages/ConversationList';
import { useConversation, useMessages, useShopReplyMinutes, useSignedPhoto } from '@/features/messages/hooks';
import { ReplySpeedLine } from '@/features/messages/ReplySpeedLine';
import { effectiveStatus } from '@/features/posts/api';
import { postStatusLabel } from '@/features/posts/statusLabel';
import { usePost, useSetAnyPostStatus } from '@/features/posts/hooks';
import { coverUrl } from '@/features/posts/PostTile';
import { ContentMenu } from '@/features/social/ContentMenu';
import { fr } from '@/i18n/fr';
import type { Message } from '@/lib/database.types';
import { cleanPaymentMethods } from '@/lib/delivery';
import { toUserMessage } from '@/lib/errors';
import { queryKeys } from '@/lib/queryClient';
import { RateInConversation } from '@/features/reviews/RateInConversation';
import { colors, fonts, fontScale, media, radius, shadows, spacing } from '@/theme/theme';
import { Avatar, Chip, EmptyState, formatPrice, IconButton, PillButton, PressableScale, Screen, StatusBadge, Text } from '@/ui';
import { ArrowRight, Camera, ChevronLeft, Ellipsis } from '@/ui/icons';

/** The post a message is about: small card, tap to open it. */
function PostCard({ postId, mine, request }: { postId: string; mine: boolean; request: boolean }) {
  const router = useRouter();
  const post = usePost(postId).data;
  if (!post) return null;
  const uri = coverUrl(post);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${fr.messages.seePost} ${post.title}`}
      onPress={() => router.push({ pathname: '/post/[id]', params: { id: post.id } })}
      style={[styles.post, mine ? styles.postMine : styles.postTheirs]}
    >
      {uri ? <Image source={{ uri }} style={styles.postImage} contentFit="cover" /> : <View style={styles.postImage} />}
      <View style={styles.flex}>
        <Text variant="label" style={{ color: mine ? colors.accent : colors.textSecondary }}>
          {request ? fr.messages.request : fr.messages.about}
        </Text>
        <Text variant="bodyStrong" numberOfLines={1} style={mine ? styles.onInk : null}>
          {post.title}
        </Text>
        <Text variant="caption" style={{ color: mine ? colors.onInkStrong : colors.textSecondary }}>
          {formatPrice(post.price_cents, post.price_mode)}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * Seller side, under the header: the publication the client is writing about, with « Réserver » so the
 * seller holds it for this client without leaving the conversation (and « Remettre dispo » to undo).
 */
function AboutPost({ postId, onError }: { postId: string; onError: (message: string | null) => void }) {
  const router = useRouter();
  const userId = useUserId();
  const post = usePost(postId).data;
  const setStatus = useSetAnyPostStatus();
  if (!post || post.author_id !== userId) return null;
  const status = effectiveStatus(post);
  const uri = coverUrl(post);
  const toggle = () => {
    onError(null);
    setStatus.mutate({ postId: post.id, status: status === 'available' ? 'reserved' : 'available' }, { onError: (e) => onError(toUserMessage(e)) });
  };
  return (
    <View style={styles.about} testID="conversation-post">
      <Pressable accessibilityRole="button" accessibilityLabel={`${fr.messages.seePost} ${post.title}`} onPress={() => router.push({ pathname: '/post/[id]', params: { id: post.id } })} style={styles.aboutMain}>
        {uri ? <Image source={{ uri }} style={styles.aboutImage} contentFit="cover" /> : <View style={styles.aboutImage} />}
        <View style={styles.flex}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {post.title}
          </Text>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {formatPrice(post.price_cents, post.price_mode)} · {postStatusLabel(status, post.type) ?? fr.status[status]}
          </Text>
        </View>
      </Pressable>
      {status === 'available' || status === 'reserved' ? (
        <PillButton
          label={status === 'available' ? fr.messages.reserve : fr.messages.unreserve}
          variant={status === 'available' ? 'primary' : 'secondary'}
          size="sm"
          loading={setStatus.isPending}
          onPress={toggle}
          testID="conversation-reserve"
        />
      ) : (
        <StatusBadge kind={status} label={postStatusLabel(status, post.type)} />
      )}
    </View>
  );
}

function Photo({ path }: { path: string }) {
  const url = useSignedPhoto(path).data;
  return url ? <Image source={{ uri: url }} style={styles.photo} contentFit="cover" transition={150} accessibilityLabel={fr.messages.photo} /> : <View style={[styles.photo, styles.photoLoading]} />;
}

function Bubble({ message, mine, showMeta, onLongPress }: { message: Message; mine: boolean; showMeta: boolean; onLongPress?: () => void }) {
  // only its sender still receives a message hidden by moderation
  if (message.visibility !== 'visible') {
    return (
      <View style={[styles.bubbleRow, mine ? styles.right : styles.left]} testID="message-hidden">
        <Text variant="caption" tone="secondary" style={styles.hidden}>
          {fr.decisions.hiddenMessage}
        </Text>
      </View>
    );
  }
  return (
    <View style={[styles.bubbleRow, mine ? styles.right : styles.left]} testID={mine ? 'message-mine' : 'message-theirs'}>
      <Pressable onLongPress={onLongPress} delayLongPress={350} accessibilityHint={onLongPress ? fr.messages.reportMessage : undefined} style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
        {message.post_id ? <PostCard postId={message.post_id} mine={mine} request={message.kind === 'availability_request'} /> : null}
        {message.media_path ? <Photo path={message.media_path} /> : null}
        {message.body ? (
          <Text style={[styles.body, mine && styles.onInk]} selectable>
            {message.body}
          </Text>
        ) : null}
      </Pressable>
      {showMeta ? (
        <Text variant="caption" tone="secondary" style={styles.meta}>
          {shortWhen(message.created_at)}
          {mine ? ` · ${message.read_at ? fr.messages.seen : fr.messages.sent}` : ''}
        </Text>
      ) : null}
    </View>
  );
}

/** 8. Conversation : fil de messages en temps réel, demande de dispo avec la publication, photos, signalement et blocage. */
export default function ConversationScreen() {
  const params = useLocalSearchParams<{ id: string; as?: string; rate?: string }>();
  const side: Side = params.as === 'seller' ? 'seller' : 'client';
  const router = useRouter();
  const userId = useUserId();
  const client = useQueryClient();
  const conversation = useConversation(side, params.id);
  const messages = useMessages(params.id);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);

  const c = conversation.data;
  const myShop = useMyShop().data;
  const replyMinutes = useShopReplyMinutes(side === 'client' ? c?.shop_id : null).data;
  const list = messages.data ?? [];
  const newestId = list[0]?.id;
  const newestIsTheirs = !!list[0] && list[0].sender_id !== userId;

  // Opening the conversation, or receiving a message while it is open, marks everything as read.
  useEffect(() => {
    if (!params.id || !newestId || !newestIsTheirs) return;
    void markConversationRead(params.id).then(() => {
      void client.invalidateQueries({ queryKey: queryKeys.unread });
      void client.invalidateQueries({ queryKey: ['conversations'] });
      void client.invalidateQueries({ queryKey: queryKeys.notifications });
    });
  }, [params.id, newestId, newestIsTheirs, client]);

  if (conversation.isPending) {
    return (
      <Screen scroll={false}>
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      </Screen>
    );
  }
  if (!c || !userId) {
    return (
      <Screen>
        <IconButton label={fr.common.back} icon={<ChevronLeft color={colors.text} size={22} strokeWidth={2.4} />} onPress={() => router.back()} />
        <EmptyState title={fr.messages.notFound} />
      </Screen>
    );
  }

  const otherId = side === 'client' ? c.shop_owner_id : c.client_id;
  const otherName = side === 'client' ? (c.shop_name ?? fr.messages.shopGone) : (c.client_name ?? (c.client_username ? `@${c.client_username}` : fr.messages.clientGone));
  const otherAvatar = side === 'client' ? c.shop_avatar_url : c.client_avatar_url;
  const lastTheirs = list.find((m) => m.sender_id !== userId);
  const openShop = side === 'client' && c.shop_slug ? () => router.push({ pathname: '/shop/[slug]', params: { slug: c.shop_slug! } }) : undefined;
  // the second message of the exchange: I wrote and the shop answered (the rule the server checks to accept a review)
  const exchanged = side === 'client' && list.some((m) => m.kind !== 'system' && m.sender_id === userId) && list.some((m) => m.kind !== 'system' && m.sender_id === c.shop_owner_id);

  const push = (message: Message) => {
    client.setQueryData<Message[]>(queryKeys.messages(c.id), (old) => (old?.some((m) => m.id === message.id) ? old : [message, ...(old ?? [])]));
    void client.invalidateQueries({ queryKey: ['conversations'] });
  };
  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      push(await sendMessage(c.id, body));
      setDraft('');
    } catch (e) {
      setError(toUserMessage(e));
    } finally {
      setSending(false);
    }
  };
  const sendPhoto = async () => {
    if (sending) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
    const asset = result.canceled ? null : result.assets[0];
    if (!asset) return;
    setSending(true);
    setError(null);
    try {
      push(await sendMessage(c.id, null, await uploadMessagePhoto(c.id, userId, asset.uri)));
    } catch (e) {
      setError(toUserMessage(e));
    } finally {
      setSending(false);
    }
  };

  // seller side: ready-made answers. A tap fills the field; the seller can still change it before sending.
  const payments = cleanPaymentMethods(myShop?.payment_methods).map((m) => fr.payment.methods[m]);
  const quickReplies =
    side === 'seller'
      ? [
          fr.messages.quick.available,
          fr.messages.quick.reserve,
          ...(payments.length > 0 ? [{ label: fr.messages.quick.payment.label, text: fr.messages.quick.payment.text(payments.join(', ')) }] : []),
          fr.messages.quick.gone,
        ]
      : [];

  const composer = (
    <View>
      {quickReplies.length > 0 ? (
        <View style={styles.quick} testID="quick-replies">
          <Text variant="label" tone="secondary">
            {fr.messages.quickTitle}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.quickChips}>
            {quickReplies.map((q) => (
              <Chip key={q.label} label={q.label} onPress={() => setDraft((d) => (d.trim() ? `${d.trimEnd()} ${q.text}` : q.text))} testID="quick-reply" />
            ))}
          </ScrollView>
        </View>
      ) : null}
      {error ? (
        <Text variant="caption" tone="danger" style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <View style={styles.composer}>
        <IconButton label={fr.messages.addPhoto} icon={<Camera color={colors.text} size={20} />} onPress={sendPhoto} disabled={sending} testID="message-photo" />
        <View style={styles.inputBox}>
          <TextInput
            accessibilityLabel={fr.messages.placeholder}
            value={draft}
            onChangeText={setDraft}
            placeholder={fr.messages.placeholder}
            placeholderTextColor={colors.muted}
            selectionColor={colors.primary}
            multiline
            maxLength={2000}
            style={styles.input}
            testID="message-input"
          />
        </View>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={fr.messages.send}
          accessibilityState={{ disabled: !draft.trim() || sending }}
          disabled={!draft.trim() || sending}
          haptic="light"
          pressedScale={0.9}
          onPress={send}
          style={[styles.send, !(!draft.trim() || sending) && shadows.glow, (!draft.trim() || sending) && styles.sendOff]}
          testID="message-send"
        >
          {sending ? <ActivityIndicator color={colors.textOnAccent} /> : <ArrowRight color={colors.textOnAccent} size={20} strokeWidth={2.6} />}
        </PressableScale>
      </View>
    </View>
  );

  return (
    <Screen scroll={false} padded={false} footer={<View style={styles.footer}>{composer}</View>}>
      <View style={styles.header}>
        <IconButton label={fr.common.back} icon={<ChevronLeft color={colors.text} size={22} strokeWidth={2.4} />} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Pressable accessibilityRole={openShop ? 'button' : 'header'} accessibilityLabel={openShop ? `${fr.messages.seeShop} ${otherName}` : otherName} onPress={openShop} disabled={!openShop} style={styles.who}>
          <Avatar name={otherName} uri={otherAvatar} size={40} />
          <View style={styles.flex}>
            <Text variant="title" numberOfLines={1}>
              {otherName}
            </Text>
            {side === 'client' ? <ReplySpeedLine minutes={replyMinutes} testID="conversation-reply" /> : null}
            {side === 'client' && c.last_post_title ? (
              <Text variant="caption" tone="secondary" numberOfLines={1}>
                {fr.messages.aboutPost} {c.last_post_title}
              </Text>
            ) : null}
          </View>
        </Pressable>
        {lastTheirs ? <IconButton label={fr.feed.more} icon={<Ellipsis color={colors.text} size={20} />} onPress={() => setMenu(lastTheirs.id)} testID="conversation-more" /> : null}
      </View>

      {side === 'seller' && c.last_post_id ? <AboutPost postId={c.last_post_id} onError={setError} /> : null}

      <FlatList
        data={list}
        inverted
        keyExtractor={(m) => m.id}
        style={styles.flex}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={messages.isPending ? <ActivityIndicator color={colors.primary} /> : undefined}
        // inverted list: the header sits at the bottom, under the newest message
        ListHeaderComponent={side === 'client' && c.shop_name ? <RateInConversation shopId={c.shop_id} shopName={c.shop_name} exchanged={exchanged} fromReminder={params.rate === '1'} /> : undefined}
        renderItem={({ item, index }) => {
          const mine = item.sender_id === userId;
          const newer = list[index - 1];
          return <Bubble message={item} mine={mine} showMeta={!newer || newer.sender_id !== item.sender_id} onLongPress={mine ? undefined : () => setMenu(item.id)} />;
        }}
      />

      {menu ? <ContentMenu visible onClose={() => setMenu(null)} target={{ type: 'message', id: menu }} seller={{ userId: otherId, name: otherName }} onBlocked={() => router.back()} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.screen, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  who: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  list: { paddingHorizontal: spacing.screen, paddingVertical: spacing.md, gap: spacing.sm },
  bubbleRow: { maxWidth: '82%' },
  left: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  right: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  // round bubbles; the corner next to the sender stays tight, like a tail
  bubble: { paddingHorizontal: 14, paddingVertical: 10, gap: spacing.sm, borderRadius: 20 },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 6 },
  bubbleTheirs: { backgroundColor: colors.soft, borderBottomLeftRadius: 6 },
  body: { paddingRight: 4 },
  onInk: { color: colors.textOnPrimary },
  meta: { marginTop: 3, ...fontScale.s11 },
  hidden: { paddingVertical: spacing.xs },
  post: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: 6, paddingRight: spacing.md, borderRadius: radius.md, minWidth: 210 },
  postMine: { backgroundColor: colors.onInkFill },
  postTheirs: { backgroundColor: colors.background },
  postImage: { width: 36, height: 36 / media.aspect, borderRadius: radius.sm, backgroundColor: colors.tile },
  photo: { width: 210, height: 210, borderRadius: radius.md },
  photoLoading: { backgroundColor: colors.tile },
  footer: { paddingHorizontal: spacing.screen },
  about: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.screen,
    marginTop: spacing.md,
    padding: spacing.sm,
    paddingRight: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.soft,
  },
  aboutMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  aboutImage: { width: 40, height: 50, borderRadius: radius.sm, backgroundColor: colors.tile },
  quick: { gap: spacing.xs, marginBottom: spacing.sm },
  quickChips: { gap: spacing.sm },
  error: { marginBottom: spacing.sm },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  // a soft pill, the send button a round orange disc beside it
  inputBox: { flex: 1, minHeight: 44, maxHeight: 120, justifyContent: 'center', paddingHorizontal: spacing.lg, borderRadius: 22, backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.border },
  input: { fontFamily: fonts.bodyMedium, ...fontScale.s15, color: colors.text, paddingVertical: 10, outlineWidth: 0, outlineColor: 'transparent' },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.4 },
});
