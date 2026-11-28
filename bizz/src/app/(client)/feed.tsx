import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Compass } from '@/ui/icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DropsRow } from '@/features/feed/DropsRow';
import { PlaceChip } from '@/features/search/PlaceChip';
import { useUserId } from '@/features/auth/AuthProvider';
import { FeedCard } from '@/features/feed/FeedCard';
import { useContactSeller } from '@/features/messages/useContactSeller';
import { type FeedItem, type FeedTab, recordViews } from '@/features/social/api';
import { ContentMenu } from '@/features/social/ContentMenu';
import { useDrops, useFeed, useSocialActions } from '@/features/social/hooks';
import { fr } from '@/i18n/fr';
import { requestPosition } from '@/lib/geo';
import { usePlaceStore } from '@/store/place';
import { colors, sizes, spacing } from '@/theme/theme';
import { EmptyState, Text, Wordmark } from '@/ui';

const TABS: FeedTab[] = ['for_you', 'following', 'nearby'];
const EMPTY = { for_you: fr.feed.emptyForYou, following: fr.feed.emptyFollowing, nearby: fr.feed.emptyNearby } as const;

/** 4. Feed : une publication par écran à faire défiler comme des reels, photos en story, onglets et drops posés sur l'image. */
export default function FeedScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<FeedTab>('for_you');
  const [pageHeight, setPageHeight] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [menu, setMenu] = useState<FeedItem | null>(null);
  const feed = useFeed(tab);
  const drops = useDrops().data ?? [];
  const { like, save, follow } = useSocialActions();
  const userId = useUserId();
  const contact = useContactSeller();
  const items = useMemo(() => feed.data?.pages.flatMap((p) => p.items) ?? [], [feed.data]);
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
  // Stories only run while this tab is on screen.
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const onViewable = useCallback(({ viewableItems }: { viewableItems: { isViewable: boolean; item: FeedItem | null }[] }) => {
    const current = viewableItems.find((v) => v.isViewable && v.item);
    if (current?.item) setActiveId(current.item.id);
    for (const v of viewableItems) {
      if (v.isViewable && v.item && !seen.current.has(v.item.id)) {
        seen.current.add(v.item.id);
        pending.current.add(v.item.id);
      }
    }
  }, []);

  const changeTab = (next: FeedTab) => {
    setTab(next);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    // First visit of "Près de moi": ask for the position once. Refused = the profile city is used.
    const { place, gpsAsked, markGpsAsked, setPlace } = usePlaceStore.getState();
    if (next === 'nearby' && place.mode === 'profile' && !gpsAsked) {
      markGpsAsked();
      void requestPosition().then((coords) => coords && setPlace({ mode: 'gps', coords }));
    }
  };

  const tabBarSpace = sizes.tabBarHeight + sizes.tabBarBottomGap + insets.bottom;
  const openPost = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
  const openShop = (slug: string) => router.push({ pathname: '/shop/[slug]', params: { slug } });

  // Immersive (white on photo) as soon as there is something to show; dark on light for loading and empty states.
  const immersive = !feed.isPending && items.length > 0;
  const headerHeight = insets.top + spacing.sm + 40;
  // the place chip and the drops row sit under the tabs: story bars start below them
  const underTabs = tab === 'nearby' ? 62 : tab === 'following' && drops.length > 0 ? 104 : 0;
  const current = activeId && items.some((i) => i.id === activeId) ? activeId : (items[0]?.id ?? null);
  const ink = immersive ? '#FFFFFF' : colors.text;
  const inkSoft = immersive ? 'rgba(255, 255, 255, 0.72)' : colors.textSecondary;

  return (
    <View style={[styles.root, immersive && styles.rootDark]} onLayout={(e: LayoutChangeEvent) => setPageHeight(Math.round(e.nativeEvent.layout.height))}>
      {focused && immersive ? <StatusBar style="light" /> : null}
      {feed.isPending || pageHeight === 0 ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : items.length === 0 ? (
        <View style={{ paddingTop: headerHeight + spacing.xxxl }}>
          <EmptyState
            icon={<Compass color={colors.primary} size={28} />}
            title={feed.isError ? fr.errors.network : EMPTY[tab].title}
            description={feed.isError ? undefined : EMPTY[tab].body}
            actionLabel={feed.isError ? fr.common.retry : tab !== 'for_you' ? fr.feed.seeForYou : undefined}
            onAction={feed.isError ? () => void feed.refetch() : tab !== 'for_you' ? () => changeTab('for_you') : undefined}
          />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={(item) => item.id}
          pagingEnabled
          snapToInterval={pageHeight}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          getItemLayout={(_, index) => ({ length: pageHeight, offset: pageHeight * index, index })}
          onEndReached={() => feed.hasNextPage && !feed.isFetchingNextPage && void feed.fetchNextPage()}
          onEndReachedThreshold={2}
          onRefresh={() => void feed.refetch()}
          refreshing={feed.isRefetching && !feed.isFetchingNextPage}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 70, minimumViewTime: 350 }}
          windowSize={5}
          initialNumToRender={2}
          maxToRenderPerBatch={3}
          renderItem={({ item }) => (
            <FeedCard
              item={item}
              height={pageHeight}
              active={focused && menu === null && item.id === current}
              topInset={headerHeight + spacing.sm + underTabs}
              bottomInset={tabBarSpace}
              onOpen={() => openPost(item.id)}
              onOpenShop={() => openShop(item.shop_slug)}
              onLike={() => like.mutate({ postId: item.id, liked: !item.liked })}
              onSave={() => save.mutate({ postId: item.id, saved: !item.saved })}
              onFollow={() => follow.mutate({ shopId: item.shop_id, following: !item.following })}
              onMore={() => setMenu(item)}
              onAsk={() => (item.author_id === userId ? openPost(item.id) : void contact.open({ shopId: item.shop_id, postId: item.id, ask: true }))}
            />
          )}
        />
      )}

      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]} pointerEvents="box-none">
        <View style={styles.headerRow} pointerEvents="box-none">
          <Wordmark size={22} color={ink} />
          <View style={styles.tabs} accessibilityRole="tablist">
            {TABS.map((t) => (
              <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => changeTab(t)} hitSlop={6} style={styles.tab} testID={`feed-tab-${t}`}>
                <Text variant="button" style={{ color: tab === t ? ink : inkSoft }}>
                  {fr.feed.tabs[t]}
                </Text>
                <View style={[styles.tabMarker, tab === t && styles.tabMarkerOn]} />
              </Pressable>
            ))}
          </View>
        </View>
        {tab === 'nearby' ? (
          <View style={styles.place}>
            <PlaceChip />
          </View>
        ) : null}
        {tab === 'following' ? <DropsRow drops={drops} onPhoto={immersive} onOpen={(drop) => (drop.latest_post_id ? openPost(drop.latest_post_id) : openShop(drop.slug))} /> : null}
      </View>

      {menu ? <ContentMenu visible onClose={() => setMenu(null)} target={{ type: 'post', id: menu.id }} seller={{ userId: menu.author_id, name: menu.shop_name }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  rootDark: { backgroundColor: '#0A0A0A' },
  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.screen, height: 40 },
  tabs: { flexDirection: 'row', gap: spacing.lg },
  tab: { alignItems: 'center', justifyContent: 'center', minHeight: 36 },
  tabMarker: { position: 'absolute', bottom: 2, left: 0, right: 0, height: 3, backgroundColor: 'transparent' },
  tabMarkerOn: { backgroundColor: colors.accent },
  place: { flexDirection: 'row', paddingHorizontal: spacing.screen, marginTop: spacing.lg },
  loader: { marginTop: 160 },
});
