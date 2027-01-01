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
import { colors, fonts, fontScale, radius, spacing } from '@/theme/theme';
import { IconButton, Text } from '@/ui';
import { Bell, Compass, MapPin } from '@/ui/icons';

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
  // a publication is shown once, even if its rank moved between two pages
  const items = useMemo(() => {
    const seen = new Set<string>();
    return (feed.data?.pages.flatMap((p) => p.items) ?? []).filter((item) => (seen.has(item.id) ? false : (seen.add(item.id), true)));
  }, [feed.data]);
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
  // a publication fills the screen: the top line is written in white on it; over a white screen, in ink
  // (the id of the last publication seen can outlive its list: it counts only while that publication is in the list shown)
  const onPhoto = activeId !== null && items.some((i) => i.id === activeId);
  const ink = onPhoto ? colors.textOnPrimary : colors.text;
  const inkQuiet = onPhoto ? colors.onInkSecondary : colors.textSecondary;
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
      {focused ? <StatusBar style={onPhoto ? 'light' : 'dark'} /> : null}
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

      {/* over the reel, on one line: the two lists, the zone, the notifications. Words and icons laid on the photo, without a tile
          behind them, so nothing covers the publication; in ink over a white screen */}
      <View pointerEvents="box-none" style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <View style={styles.bar} pointerEvents="box-none">
          <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel={fr.feed.tabsLabel}>
            {TABS.map((t) => (
              <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} aria-selected={tab === t} onPress={() => setTab(t)} hitSlop={6} style={styles.tab} testID={`feed-tab-${t}`}>
                <Text style={[styles.tabText, { color: tab === t ? ink : inkQuiet }, tab === t && styles.tabTextOn]}>{fr.feed.tabs[t]}</Text>
                <View style={[styles.tabMark, tab === t && { backgroundColor: ink }]} />
              </Pressable>
            ))}
          </View>
          {/* where I look, beside the two lists and a little smaller; a long city gives way, the radius stays */}
          {tab === 'for_you' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={fr.feed.reel.zone(zoneLabel)}
              onPress={() => setZoneOpen(true)}
              hitSlop={6}
              style={[styles.zone, { backgroundColor: onPhoto ? colors.onInkFill : colors.soft }]}
              testID="reel-zone"
            >
              <View style={styles.zonePin}>
                <MapPin color={onPhoto ? ink : colors.accentText} size={12} />
              </View>
              <Text numberOfLines={1} style={[styles.zoneText, styles.zoneCity, { color: ink }]}>
                {everywhere ? fr.feed.reel.everywhere : placeLabel}
              </Text>
              {everywhere ? null : (
                <Text numberOfLines={1} style={[styles.zoneText, styles.zoneRadius, { color: inkQuiet }]}>
                  {fr.place.km(radiusKm)}
                </Text>
              )}
            </Pressable>
          ) : null}
          <View style={styles.actions}>
            <IconButton size={36} variant="plain" label={fr.feed.notifications(unread)} icon={<Bell color={ink} size={22} />} onPress={() => router.push('/notifications')} testID="home-notifications" />
            {unread > 0 ? <View pointerEvents="none" style={styles.unread} /> : null}
          </View>
        </View>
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
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // the two lists as words; the open one is bolder and underlined
  tabs: { flexDirection: 'row', gap: 10 },
  tab: { height: 40, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontFamily: fonts.bodySemibold, ...fontScale.s15 },
  tabTextOn: { fontFamily: fonts.bodyBold },
  tabMark: { width: 18, height: 2, borderRadius: 1, marginTop: 3 },
  // pushed to the right edge, whatever stands before it
  // (the bell has no tile: its drawing, not its box, lines up with the margin)
  actions: { marginLeft: 'auto', marginRight: -6 },
  unread: { position: 'absolute', top: 5, right: 6, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent },
  // where I look: a thin glass on the photo, the way into the zone sheet
  zone: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, height: 32, paddingHorizontal: spacing.sm, borderRadius: radius.pill },
  zonePin: { flexShrink: 0 },
  zoneText: { fontFamily: fonts.bodyBold, ...fontScale.s12 },
  // a long city is cut; the radius beside it never is
  zoneCity: { flexShrink: 1 },
  zoneRadius: { flexShrink: 0, fontFamily: fonts.bodySemibold },
  announcement: { marginTop: spacing.md },
});
