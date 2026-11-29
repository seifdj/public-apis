import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCity } from '@/features/account/CityPicker';
import { useCity } from '@/features/account/hooks';
import { useUserId } from '@/features/auth/AuthProvider';
import { useShopBySlug, useShopPosts } from '@/features/posts/hooks';
import { PostTile } from '@/features/posts/PostTile';
import { ReviewsTab } from '@/features/reviews/ReviewsTab';
import { useContactSeller } from '@/features/messages/useContactSeller';
import { ContentMenu } from '@/features/social/ContentMenu';
import { useIsFollowing, useSocialActions } from '@/features/social/hooks';
import { fr } from '@/i18n/fr';
import { colors, radius, shopThemeColor, spacing } from '@/theme/theme';
import { Avatar, Chip, CutShape, EmptyState, IconButton, PillButton, PressableScale, Screen, ScreenHeader, StatusBadge, Text } from '@/ui';
import { ArrowRight, BizzMark, ChevronLeft, Ellipsis, MapPin, Pencil, Plus } from '@/ui/icons';

type Tab = 'showcase' | 'posts' | 'reviews';
const tabLabels: Record<Tab, string> = { showcase: fr.shop.tabShowcase, posts: fr.shop.tabPosts, reviews: fr.shop.tabReviews };

function Counter({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.counter}>
      <CutShape color={colors.surface} cut="sm" />
      <Text variant="price">{value}</Text>
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
    </View>
  );
}

/** Owner-only first tile of the showcase grid: adds an article without publishing it in the feed. */
function AddTile({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={fr.showcase.addShort} onPress={onPress} style={styles.addTile} testID="showcase-add">
      <CutShape color={colors.surface} cut="lg" />
      <View style={styles.addIcon}>
        <CutShape color={colors.accent} cut="sm" />
        <Plus color={colors.textOnAccent} size={22} strokeWidth={2.8} />
      </View>
      <Text variant="label" align="center">
        {fr.showcase.addShort}
      </Text>
    </PressableScale>
  );
}

/**
 * 6. Profil boutique : couverture et couleur choisies par le vendeur, accroche, identité, compteurs, liens,
 * puis trois onglets : Vitrine (articles ajoutés directement à la boutique), Publications (passées par le fil), Avis.
 */
export default function ShopScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const userId = useUserId();
  const shopQuery = useShopBySlug(slug);
  const shop = shopQuery.data;
  const city = useCity(shop?.city_id).data;
  const posts = useShopPosts(shop?.id);
  const [chosenTab, setChosenTab] = useState<Tab | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const following = useIsFollowing(shop?.id).data ?? false;
  const { follow } = useSocialActions();
  const contact = useContactSeller();
  const insets = useSafeAreaInsets();

  if (shopQuery.isPending) {
    return (
      <Screen>
        <ScreenHeader />
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      </Screen>
    );
  }
  if (!shop) {
    return (
      <Screen>
        <ScreenHeader />
        <EmptyState title={fr.shop.notFound} />
      </Screen>
    );
  }

  const isOwner = shop.owner_id === userId;
  const whatsappDigits = (shop.whatsapp ?? '').replace(/\D/g, '').replace(/^0/, '33');
  const links: { label: string; url: string }[] = [];
  if (shop.instagram) links.push({ label: fr.openShop.instagram, url: `https://instagram.com/${shop.instagram}` });
  if (shop.snapchat) links.push({ label: fr.openShop.snapchat, url: `https://www.snapchat.com/add/${shop.snapchat}` });
  if (shop.tiktok) links.push({ label: fr.openShop.tiktok, url: `https://www.tiktok.com/@${shop.tiktok}` });
  if (shop.whatsapp) links.push({ label: fr.openShop.whatsapp, url: `https://wa.me/${whatsappDigits}` });
  const all = posts.data ?? [];
  const showcase = all.filter((p) => p.is_showcase);
  // a visitor only sees the Vitrine tab when there is something in it; it opens first when it does
  const tabs: Tab[] = isOwner || showcase.length > 0 ? ['showcase', 'posts', 'reviews'] : ['posts', 'reviews'];
  const tab: Tab = chosenTab && tabs.includes(chosenTab) ? chosenTab : showcase.length > 0 ? 'showcase' : 'posts';
  const list = tab === 'showcase' ? showcase : all.filter((p) => !p.is_showcase);
  const addToShowcase = () => router.push({ pathname: '/publish', params: { to: 'showcase' } });
  const cells: ((typeof all)[number] | 'add')[] = tab === 'showcase' && isOwner ? ['add', ...list] : list;
  const rows: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 3) rows.push(cells.slice(i, i + 3));

  const themeColor = shopThemeColor(shop.theme);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen style={styles.screen}>
      <View style={[styles.hero, { backgroundColor: themeColor }]}>
        {shop.cover_url ? (
          <Image source={{ uri: shop.cover_url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessibilityLabel={shop.name} />
        ) : (
          <BizzMark color="rgba(10, 10, 10, 0.12)" size={190} style={styles.ghost} />
        )}
        {shop.cover_url ? <LinearGradient pointerEvents="none" colors={['rgba(0, 0, 0, 0.28)', 'rgba(0, 0, 0, 0.05)', 'rgba(0, 0, 0, 0.7)']} style={StyleSheet.absoluteFill} /> : null}
        <View style={[styles.heroBar, { top: insets.top + spacing.sm }]}>
          <IconButton label={fr.common.back} icon={<ChevronLeft color={colors.text} size={22} strokeWidth={2.4} />} onPress={goBack} />
          {isOwner ? null : <IconButton label={fr.feed.more} icon={<Ellipsis color={colors.text} size={20} />} onPress={() => setMenuOpen(true)} testID="shop-more" />}
        </View>
        {shop.tagline ? (
          <Text variant="h1" numberOfLines={2} style={[styles.tagline, { color: shop.cover_url ? '#FFFFFF' : colors.text }]} testID="shop-tagline-text">
            {shop.tagline}
          </Text>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.identity}>
          <View style={styles.avatar}>
            <Avatar name={shop.name} uri={shop.avatar_url} size={84} />
          </View>
          <View style={styles.actions}>
            {isOwner ? (
              <PillButton label={fr.shop.edit} variant="secondary" icon={<Pencil color={colors.primary} size={16} />} onPress={() => router.push('/shop-edit')} style={styles.flex} testID="shop-edit" />
            ) : (
              <>
                <PillButton
                  label={following ? fr.feed.following : fr.shop.follow}
                  variant="secondary"
                  fill={following ? undefined : themeColor}
                  onPress={() => follow.mutate({ shopId: shop.id, following: !following })}
                  style={styles.flex}
                  testID="shop-follow"
                />
                <PillButton label={fr.shop.message} variant="primary" loading={contact.busy} onPress={() => void contact.open({ shopId: shop.id })} style={styles.flex} testID="shop-message" />
              </>
            )}
          </View>
        </View>

        <View style={styles.nameRow}>
          <Text variant="h1" style={styles.name} numberOfLines={2}>
            {shop.name}
          </Text>
          {shop.is_founder ? <StatusBadge kind="founder" /> : null}
        </View>
        <View style={styles.city}>
          <Text variant="caption" tone="secondary">
            @{shop.slug}
          </Text>
          {city ? (
            <>
              <MapPin color={colors.textSecondary} size={13} />
              <Text variant="caption" tone="secondary">
                {formatCity(city)}
              </Text>
            </>
          ) : null}
        </View>
        {shop.bio ? <Text style={styles.bio}>{shop.bio}</Text> : null}

        <View style={styles.counters}>
          <Counter value={String(shop.posts_count)} label={fr.shop.posts} />
          <Counter value={String(shop.followers_count)} label={fr.shop.followers} />
          <Counter value={shop.rating_count > 0 && shop.rating_avg !== null ? shop.rating_avg.toFixed(1).replace('.', ',') : fr.shop.noRating} label={fr.shop.rating} />
        </View>

        {links.length > 0 ? (
          <View style={styles.links}>
            {links.map((l) => (
              <Chip key={l.label} label={l.label} icon={<ArrowRight color={colors.text} size={14} strokeWidth={2.4} />} onPress={() => void Linking.openURL(l.url).catch(() => {})} />
            ))}
          </View>
        ) : null}

        <View style={styles.tabs} accessibilityRole="tablist">
          {tabs.map((t) => (
            <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setChosenTab(t)} hitSlop={6} style={styles.tab} testID={`shop-tab-${t}`}>
              <Text variant="button" style={{ color: tab === t ? colors.text : colors.textSecondary }}>
                {tabLabels[t]}
              </Text>
              <View style={[styles.tabMarker, tab === t && { backgroundColor: themeColor }]} />
            </Pressable>
          ))}
        </View>

        {tab === 'reviews' ? (
          <ReviewsTab shopId={shop.id} average={shop.rating_avg} count={shop.rating_count} />
        ) : posts.isPending ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : list.length === 0 ? (
          tab === 'showcase' ? (
            <EmptyState title={fr.showcase.emptyOwnerTitle} description={fr.showcase.emptyOwnerBody} actionLabel={fr.showcase.addShort} onAction={addToShowcase} />
          ) : (
            <EmptyState title={fr.shop.empty} />
          )
        ) : (
          <View style={styles.grid} testID={tab === 'showcase' ? 'shop-showcase' : 'shop-grid'}>
            {rows.map((row, i) => (
              <View key={i} style={styles.gridRow}>
                {row.map((cell) =>
                  cell === 'add' ? <AddTile key="add" onPress={addToShowcase} /> : <PostTile key={cell.id} post={cell} onPress={() => router.push({ pathname: '/post/[id]', params: { id: cell.id } })} />,
                )}
                {Array.from({ length: 3 - row.length }, (_, k) => (
                  <View key={`pad-${k}`} style={styles.flex} />
                ))}
              </View>
            ))}
          </View>
        )}
      </View>
      {!isOwner ? (
        <ContentMenu
          visible={menuOpen}
          onClose={() => setMenuOpen(false)}
          target={{ type: 'shop', id: shop.id }}
          seller={{ userId: shop.owner_id, name: shop.name }}
          onBlocked={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  flex: { flex: 1 },
  // the hero goes under the status bar and from edge to edge
  screen: { paddingTop: 0, paddingHorizontal: 0 },
  hero: { height: 230, justifyContent: 'flex-end', overflow: 'hidden' },
  ghost: { position: 'absolute', right: 12, bottom: -10 },
  heroBar: { position: 'absolute', left: spacing.screen, right: spacing.screen, flexDirection: 'row', justifyContent: 'space-between' },
  tagline: { paddingLeft: 116, paddingRight: spacing.screen, paddingBottom: spacing.md },
  body: { paddingHorizontal: spacing.screen },
  identity: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.lg },
  avatar: { marginTop: -42, padding: 3, borderRadius: radius.lg + 3, backgroundColor: colors.background },
  actions: { flex: 1, flexDirection: 'row', gap: spacing.sm, paddingBottom: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  name: { flexShrink: 1 },
  city: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  bio: { marginTop: spacing.sm },
  counters: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  counter: { flex: 1, paddingVertical: spacing.md, paddingHorizontal: spacing.md },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  tabs: { flexDirection: 'row', gap: spacing.xl, marginTop: spacing.xl, marginBottom: spacing.md },
  tab: { minHeight: 36, justifyContent: 'center' },
  tabMarker: { position: 'absolute', bottom: 2, left: 0, right: 0, height: 3, backgroundColor: 'transparent' },
  grid: { gap: spacing.sm },
  gridRow: { flexDirection: 'row', gap: spacing.sm },
  addTile: { flex: 1, aspectRatio: 0.8, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm },
  addIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
