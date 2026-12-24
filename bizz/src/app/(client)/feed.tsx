import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnnouncementBanner } from '@/features/announcements/AnnouncementBanner';
import { useUserId } from '@/features/auth/AuthProvider';
import { DropsRow } from '@/features/feed/DropsRow';
import { PostFeedCard } from '@/features/feed/PostFeedCard';
import { PostGridCard } from '@/features/feed/PostGridCard';
import { ViewSwitch } from '@/features/feed/ViewToggle';
import type { FeaturedShop } from '@/features/home/api';
import { CategoryShortcuts } from '@/features/home/CategoryShortcuts';
import { FeaturedShops } from '@/features/home/FeaturedShops';
import { useHomeFeatured } from '@/features/home/hooks';
import { useContactSeller } from '@/features/messages/useContactSeller';
import { useNotifications } from '@/features/notifications/hooks';
import { useCategories } from '@/features/posts/hooks';
import { useShopRatings } from '@/features/reviews/hooks';
import { useCategoryCounts } from '@/features/search/hooks';
import { PlaceChip } from '@/features/search/PlaceChip';
import { type FeedItem, type FeedTab, recordViews } from '@/features/social/api';
import { ContentMenu } from '@/features/social/ContentMenu';
import { useDrops, useFeed, useSocialActions } from '@/features/social/hooks';
import { fr } from '@/i18n/fr';
import { requestPosition } from '@/lib/geo';
import type { Category } from '@/lib/database.types';
import { usePlaceStore } from '@/store/place';
import { useSearchStore } from '@/store/search';
import { useUiStore } from '@/store/ui';
import { colors, fontScale, spacing } from '@/theme/theme';
import { EmptyState, IconButton, Text, Wordmark } from '@/ui';
import { Bell, Bookmark, Compass } from '@/ui/icons';

const TABS: FeedTab[] = ['for_you', 'following', 'nearby'];
/** How many category shortcuts the home shows before « Tout voir ». */
const SHORTCUTS = 8;
const EMPTY = { for_you: fr.feed.emptyForYou, following: fr.feed.emptyFollowing, nearby: fr.feed.emptyNearby } as const;

/**
 * 4. Accueil en rubriques (maquette I, 2026-12-06) : les drops du jour, les boutiques « À la une »
 * (les plus actives de la semaine autour de moi), les catégories les plus fournies autour de moi,
 * puis trois onglets (Pour toi, Abonnements, Près de moi) et les publications. Deux vues au choix,
 * gardées d'une ouverture à l'autre : une grille à deux colonnes, ou un fil où les publications se
 * suivent, photo en grand et actions dessous.
 */
export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<FeedTab>('for_you');
  const [menu, setMenu] = useState<FeedItem | null>(null);
  // the publication on screen in the feed view: its video plays
  const [activeId, setActiveId] = useState<string | null>(null);
  const view = useUiStore((s) => s.homeView);
  const setView = useUiStore((s) => s.setHomeView);
  const feed = useFeed(tab);
  const drops = useDrops().data ?? [];
  const featured = useHomeFeatured();
  // what I just tapped on a featured card, shown at once without reading the list again
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const categories = useCategories().data;
  const counts = useCategoryCounts(null).data;
  // the categories with the most posts around the place, the fullest first
  const shortcuts = useMemo(() => {
    if (!categories || !counts) return [];
    return categories
      .filter((c) => (counts.get(c.id) ?? 0) > 0)
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0) || a.sort_order - b.sort_order)
      .slice(0, SHORTCUTS);
  }, [categories, counts]);
  const unread = (useNotifications().data ?? []).filter((n) => !n.read_at).length;
  const { like, save, follow } = useSocialActions();
  const userId = useUserId();
  const contact = useContactSeller();
  const items = useMemo(() => feed.data?.pages.flatMap((p) => p.items) ?? [], [feed.data]);
  const ratings = useShopRatings(items.map((i) => i.shop_id)).data ?? {};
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

  const openPost = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
  const openShop = (slug: string) => router.push({ pathname: '/shop/[slug]', params: { slug } });
  const followShop = (shop: FeaturedShop, following: boolean) => {
    setFollowed((f) => ({ ...f, [shop.id]: following }));
    follow.mutate({ shopId: shop.id, following });
  };
  const openCategory = (category: Category) => {
    useSearchStore.getState().start({ categoryId: category.id, nearbyOnly: true });
    router.push('/search-results');
  };
  const ask = (item: FeedItem) => (item.author_id === userId ? openPost(item.id) : void contact.open({ shopId: item.shop_id, postId: item.id, ask: true }));

  const header = (
    <View>
      <View style={styles.top}>
        <Wordmark size={26} />
        {/* where I am looking sits with the logo: it sets everything below, the shops, the categories and the feed */}
        <View style={styles.place}>
          <PlaceChip />
        </View>
        <View style={styles.topActions}>
          <IconButton variant="plain" size={44} label={fr.feed.favorites} icon={<Bookmark color={colors.text} size={24} />} onPress={() => router.push('/favorites')} testID="home-favorites" />
          <View>
            <IconButton variant="plain" size={44} label={fr.feed.notifications(unread)} icon={<Bell color={colors.text} size={24} />} onPress={() => router.push('/notifications')} testID="home-notifications" />
            {unread > 0 ? <View pointerEvents="none" style={styles.unread} /> : null}
          </View>
        </View>
      </View>

      <AnnouncementBanner style={styles.announcement} />

      <DropsRow drops={drops} onOpen={(drop) => (drop.latest_post_id ? openPost(drop.latest_post_id) : openShop(drop.slug))} />

      <FeaturedShops shops={featured.data ?? []} loading={featured.isPending} followed={followed} onOpen={(shop) => openShop(shop.slug)} onFollow={followShop} onSeeTop={() => router.push('/(client)/top')} />

      <CategoryShortcuts categories={shortcuts} onPick={openCategory} onSeeAll={() => router.push('/(client)/search')} />

      <View style={styles.tabsRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} style={styles.tabsScroll} accessibilityRole="tablist">
          {TABS.map((t) => (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t }}
              aria-selected={tab === t}
              onPress={() => changeTab(t)}
              hitSlop={4}
              style={[styles.tab, tab === t && styles.tabOn]}
              testID={`feed-tab-${t}`}
            >
              <Text variant={tab === t ? 'h3' : 'title'} tone={tab === t ? 'default' : 'muted'} style={styles.tabText}>
                {fr.feed.tabs[t]}
              </Text>
              <View style={[styles.tabBar, tab === t && styles.tabBarOn]} />
            </Pressable>
          ))}
        </ScrollView>
        <ViewSwitch view={view} onChange={setView} />
      </View>
    </View>
  );

  const empty = feed.isPending ? (
    <ActivityIndicator color={colors.primary} style={styles.loader} />
  ) : (
    <View style={styles.empty}>
      <EmptyState
        icon={<Compass color={colors.primary} size={28} />}
        title={feed.isError ? fr.errors.network : EMPTY[tab].title}
        description={feed.isError ? undefined : EMPTY[tab].body}
        actionLabel={feed.isError ? fr.common.retry : tab !== 'for_you' ? fr.feed.seeForYou : undefined}
        onAction={feed.isError ? () => void feed.refetch() : tab !== 'for_you' ? () => changeTab('for_you') : undefined}
      />
    </View>
  );

  const grid = view === 'grid';
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <FlatList
        // a list cannot change its number of columns once mounted: one list per view
        key={view}
        ref={listRef}
        data={items}
        keyExtractor={(item) => item.id}
        numColumns={grid ? 2 : 1}
        columnWrapperStyle={grid ? styles.row : undefined}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={feed.isFetchingNextPage ? <ActivityIndicator color={colors.primary} style={styles.more} /> : undefined}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onEndReached={() => feed.hasNextPage && !feed.isFetchingNextPage && void feed.fetchNextPage()}
        onEndReachedThreshold={1.5}
        onRefresh={() => {
          void feed.refetch();
          void featured.refetch();
        }}
        refreshing={feed.isRefetching && !feed.isFetchingNextPage}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ itemVisiblePercentThreshold: 60, minimumViewTime: 500 }}
        renderItem={({ item }) =>
          grid ? (
            <PostGridCard item={item} rating={ratings[item.shop_id]} onOpen={() => openPost(item.id)} />
          ) : (
            <PostFeedCard
              item={item}
              rating={ratings[item.shop_id]}
              active={activeId === item.id && menu === null}
              mine={item.author_id === userId}
              onOpen={() => openPost(item.id)}
              onOpenShop={() => openShop(item.shop_slug)}
              onLike={() => like.mutate({ postId: item.id, liked: !item.liked })}
              onSave={() => save.mutate({ postId: item.id, saved: !item.saved })}
              onFollow={() => follow.mutate({ shopId: item.shop_id, following: !item.following })}
              onMore={() => setMenu(item)}
              onAsk={() => ask(item)}
            />
          )
        }
      />
      {menu ? <ContentMenu visible onClose={() => setMenu(null)} target={{ type: 'post', id: menu.id }} seller={{ userId: menu.author_id, name: menu.shop_name }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingBottom: spacing.xxl },
  announcement: { marginHorizontal: spacing.screen, marginBottom: spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: spacing.screen, paddingRight: 6, height: 52 },
  topActions: { flexDirection: 'row', alignItems: 'center' },
  place: { flex: 1, flexDirection: 'row', paddingLeft: spacing.md },
  unread: { position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.background },
  // big words, the open one in bold ink over a short orange bar
  tabsRow: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.screen, marginBottom: spacing.sm },
  tabsScroll: { flex: 1 },
  tabs: { flexDirection: 'row', gap: 18, paddingLeft: spacing.screen, paddingRight: spacing.md },
  tab: { height: 46, justifyContent: 'center', alignItems: 'center' },
  tabOn: {},
  tabText: { ...fontScale.s17 },
  tabBar: { position: 'absolute', bottom: 4, width: 18, height: 4, borderRadius: 2, backgroundColor: 'transparent' },
  tabBarOn: { backgroundColor: colors.accent },
  // grid view: two tiles per row, the same gutter as the page
  row: { gap: 12, paddingHorizontal: spacing.screen, marginBottom: spacing.xl },
  loader: { marginTop: 80 },
  more: { marginVertical: spacing.lg },
  empty: { paddingTop: spacing.xxxl, paddingHorizontal: spacing.screen },
});
