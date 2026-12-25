import { useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnnouncementBanner } from '@/features/announcements/AnnouncementBanner';
import { useUserId } from '@/features/auth/AuthProvider';
import { ReelCard } from '@/features/feed/ReelCard';
import { ReelNotice, type ReelNoticeAction } from '@/features/feed/ReelNotice';
import { useContactSeller } from '@/features/messages/useContactSeller';
import { useNotifications } from '@/features/notifications/hooks';
import { PlaceSheet } from '@/features/search/PlaceSheet';
import { usePlaceLabel } from '@/features/search/usePlaceLabel';
import { type FeedItem, type FeedTab, recordViews } from '@/features/social/api';
import { ContentMenu } from '@/features/social/ContentMenu';
import { useFeed, useSocialActions } from '@/features/social/hooks';
import { fr } from '@/i18n/fr';
import { placeKey, usePlaceStore } from '@/store/place';
import { useUiStore } from '@/store/ui';
import { colors, fonts, fontScale, radius, shadows, spacing } from '@/theme/theme';
import { IconButton, Text } from '@/ui';
import { Bell, Bookmark, ChevronDown, Compass, MapPin } from '@/ui/icons';

/** The two lists of the home. « Pour toi » is cut to my zone unless I chose everywhere. */
type HomeTab = 'for_you' | 'following';
const TABS: HomeTab[] = ['for_you', 'following'];

/**
 * 4. Accueil en réels (maquette A, 2026-12-25) : une publication occupe tout l'écran, on passe à la
 * suivante en glissant vers le haut. En haut, sur la photo, des commandes blanches comme partout dans
 * l'app : « Pour toi » et « Abonnements », les favoris et les notifications, puis la zone
 * (« Lyon · 30 km »). On ne voit que les boutiques de cette zone, ou de partout si on le choisit. Au bout de la liste, un écran propose d'élargir la zone plutôt que de laisser
 * un fil vide. Les boutiques du moment sont dans l'onglet Top.
 */
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const userId = useUserId();
  const [tab, setTab] = useState<HomeTab>('for_you');
  const [menu, setMenu] = useState<FeedItem | null>(null);
  const [zoneOpen, setZoneOpen] = useState(false);
  // the publication on screen: its video plays
  const [activeId, setActiveId] = useState<string | null>(null);
  // one reel is as tall as the screen above the tab bar; known once the screen is laid out
  const [height, setHeight] = useState(0);
  const everywhere = useUiStore((s) => s.feedEverywhere);
  const setEverywhere = useUiStore((s) => s.setFeedEverywhere);
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  const { label: placeLabel } = usePlaceLabel();
  const feedTab: FeedTab = tab === 'following' ? 'following' : everywhere ? 'for_you' : 'zone';
  const feed = useFeed(feedTab);
  const items = useMemo(() => feed.data?.pages.flatMap((p) => p.items) ?? [], [feed.data]);
  const unread = (useNotifications().data ?? []).filter((n) => !n.read_at).length;
  const { like, save, follow } = useSocialActions();
  const contact = useContactSeller();
  const listRef = useRef<FlatList<FeedItem>>(null);

  // Views: collected while scrolling, sent in small batches.
  const pending = useRef(new Set<string>());
  const seen = useRef(new Set<string>());
  const flush = useCallback(() => {
    const ids = [...pending.current];
    pending.current.clear();
    if (ids.length > 0) void recordViews(ids);
  }, []);
  useEffect(() => {
    const id = setInterval(() => pending.current.size > 0 && flush(), 4000);
    return () => {
      clearInterval(id);
      flush();
    };
  }, [flush]);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: { isViewable: boolean; item: FeedItem | null }[] }) => {
    setActiveId(viewableItems.find((v) => v.isViewable && v.item)?.item?.id ?? null);
    for (const v of viewableItems) {
      if (v.isViewable && v.item && !seen.current.has(v.item.id)) {
        seen.current.add(v.item.id);
        pending.current.add(v.item.id);
      }
    }
  }, []);

  const openPost = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
  const openShop = (slug: string) => router.push({ pathname: '/shop/[slug]', params: { slug } });
  const ask = (item: FeedItem) => (item.author_id === userId ? openPost(item.id) : void contact.open({ shopId: item.shop_id, postId: item.id, ask: true }));
  const zoneLabel = everywhere ? fr.feed.reel.everywhere : fr.place.chip(placeLabel, radiusKm);
  const widen: ReelNoticeAction = { label: fr.feed.reel.widen, onPress: () => setZoneOpen(true), testID: 'reel-widen' };
  const seeEverywhere: ReelNoticeAction = { label: fr.feed.reel.seeEverywhere, onPress: () => setEverywhere(true), testID: 'reel-everywhere' };
  const seeForYou: ReelNoticeAction = { label: fr.feed.seeForYou, onPress: () => setTab('for_you'), testID: 'reel-see-for-you' };
  const compass = <Compass color={colors.text} size={28} />;

  // nothing to show: why, and what to do about it
  const empty = feed.isPending ? (
    <ReelNotice height={height} loading testID="reel-loading" />
  ) : feed.isError ? (
    <ReelNotice height={height} icon={compass} title={fr.errors.network} actions={[{ label: fr.common.retry, onPress: () => void feed.refetch(), testID: 'reel-retry' }]} testID="reel-empty" />
  ) : tab === 'following' ? (
    <ReelNotice height={height} icon={compass} title={fr.feed.emptyFollowing.title} body={fr.feed.emptyFollowing.body} actions={[seeForYou]} testID="reel-empty" />
  ) : everywhere ? (
    <ReelNotice height={height} icon={compass} title={fr.feed.emptyForYou.title} body={fr.feed.emptyForYou.body} testID="reel-empty" />
  ) : (
    <ReelNotice height={height} icon={compass} title={fr.feed.reel.emptyZoneTitle} body={fr.feed.reel.emptyZoneBody} actions={[widen, seeEverywhere]} testID="reel-empty" />
  );
  // the last screen of a list that has no more: a zone that is too small says so and offers a wider one
  const backToTop: ReelNoticeAction = { label: fr.feed.reel.backToTop, onPress: () => listRef.current?.scrollToOffset({ offset: 0, animated: true }), testID: 'reel-back-to-top' };
  const end =
    items.length === 0 || feed.hasNextPage ? undefined : tab === 'following' ? (
      <ReelNotice height={height} icon={compass} title={fr.feed.reel.endTitle} body={fr.feed.reel.endFollowing} actions={[seeForYou, backToTop]} testID="reel-end" />
    ) : everywhere ? (
      <ReelNotice height={height} icon={compass} title={fr.feed.reel.endTitle} body={fr.feed.reel.endEverywhere} actions={[backToTop]} testID="reel-end" />
    ) : (
      <ReelNotice height={height} icon={compass} title={fr.feed.reel.endTitle} body={fr.feed.reel.endZone(zoneLabel)} actions={[widen, seeEverywhere]} testID="reel-end" />
    );

  return (
    <View style={styles.root} onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))}>
      {/* light over a photo, dark over a white screen (nothing to show, or the end of the list) */}
      {focused ? <StatusBar style={activeId ? 'light' : 'dark'} /> : null}
      {height > 0 ? (
        <FlatList
          // another list, another zone: start again from its first publication
          key={`${feedTab}:${placeKey(place)}:${feedTab === 'zone' ? radiusKm : 0}`}
          ref={listRef}
          data={items}
          keyExtractor={(item) => item.id}
          pagingEnabled
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          windowSize={3}
          ListEmptyComponent={empty}
          ListFooterComponent={end}
          onEndReached={() => feed.hasNextPage && !feed.isFetchingNextPage && void feed.fetchNextPage()}
          onEndReachedThreshold={2}
          onRefresh={() => void feed.refetch()}
          refreshing={feed.isRefetching && !feed.isFetchingNextPage}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          renderItem={({ item }) => (
            <ReelCard
              item={item}
              height={height}
              active={focused && activeId === item.id && menu === null && !zoneOpen}
              mine={item.author_id === userId}
              onOpen={() => openPost(item.id)}
              onOpenShop={() => openShop(item.shop_slug)}
              onLike={() => like.mutate({ postId: item.id, liked: !item.liked })}
              onSave={() => save.mutate({ postId: item.id, saved: !item.saved })}
              onFollow={() => follow.mutate({ shopId: item.shop_id, following: !item.following })}
              onMore={() => setMenu(item)}
              onAsk={() => ask(item)}
            />
          )}
          testID="reel-list"
        />
      ) : null}

      {/* over the reel: the two lists, favourites and notifications, then the zone */}
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <View style={styles.bar} pointerEvents="box-none">
          <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel={fr.feed.tabsLabel}>
            {TABS.map((t) => (
              <Pressable
                key={t}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t }}
                aria-selected={tab === t}
                onPress={() => setTab(t)}
                hitSlop={6}
                style={[styles.tab, tab === t && styles.tabOn]}
                testID={`feed-tab-${t}`}
              >
                <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{fr.feed.tabs[t]}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.actions}>
            <IconButton size={40} label={fr.feed.favorites} icon={<Bookmark color={colors.text} size={19} />} onPress={() => router.push('/favorites')} testID="home-favorites" />
            <View>
              <IconButton size={40} label={fr.feed.notifications(unread)} icon={<Bell color={colors.text} size={19} />} onPress={() => router.push('/notifications')} testID="home-notifications" />
              {unread > 0 ? <View pointerEvents="none" style={styles.unread} /> : null}
            </View>
          </View>
        </View>
        {tab === 'for_you' ? (
          <Pressable accessibilityRole="button" accessibilityLabel={fr.feed.reel.zone(zoneLabel)} onPress={() => setZoneOpen(true)} style={styles.zone} testID="reel-zone">
            <MapPin color={colors.accentText} size={16} />
            <Text numberOfLines={1} style={styles.zoneText}>
              {zoneLabel}
            </Text>
            <ChevronDown color={colors.text} size={15} strokeWidth={2.6} />
          </Pressable>
        ) : null}
        <AnnouncementBanner style={styles.announcement} />
      </View>

      <PlaceSheet visible={zoneOpen} onClose={() => setZoneOpen(false)} everywhere={{ value: everywhere, onChange: setEverywhere }} />
      {menu ? <ContentMenu visible onClose={() => setMenu(null)} target={{ type: 'post', id: menu.id }} seller={{ userId: menu.author_id, name: menu.shop_name }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: spacing.screen },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // the two lists in one white pill; the open one in ink, like a main button
  tabs: { flexDirection: 'row', padding: 3, borderRadius: radius.pill, backgroundColor: colors.glassOpaque, ...shadows.button },
  tab: { height: 38, paddingHorizontal: 14, borderRadius: radius.pill, justifyContent: 'center' },
  tabOn: { backgroundColor: colors.primary },
  tabText: { fontFamily: fonts.bodySemibold, ...fontScale.s14, color: colors.text },
  tabTextOn: { fontFamily: fonts.bodyBold, color: colors.textOnPrimary },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  unread: { position: 'absolute', top: 2, right: 2, width: 11, height: 11, borderRadius: 6, backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.glassOpaque },
  // where I look: a white pill on the photo, the way into the zone sheet
  zone: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    maxWidth: '100%',
    marginTop: spacing.sm,
    paddingLeft: 12,
    paddingRight: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.glassOpaque,
    ...shadows.button,
  },
  zoneText: { fontFamily: fonts.bodyBold, ...fontScale.s15, color: colors.text, flexShrink: 1 },
  announcement: { marginTop: spacing.md },
});
