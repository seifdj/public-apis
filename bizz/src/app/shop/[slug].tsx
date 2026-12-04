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
import { DeliveryLines } from '@/features/delivery/DeliveryLines';
import { ShopWebsite } from '@/features/links/ShopWebsite';
import { fr } from '@/i18n/fr';
import { cleanOfferTypes } from '@/lib/offer';
import { colors, fonts, radius, shopThemeColor, spacing } from '@/theme/theme';
import { Avatar, Chip, EmptyState, IconButton, PillButton, PressableScale, Screen, ScreenHeader, StatusBadge, Text } from '@/ui';
import { ArrowRight, ChevronLeft, Ellipsis, MapPin, Pencil, Plus, Star } from '@/ui/icons';

type Tab = 'showcase' | 'posts' | 'reviews';
const tabLabels: Record<Tab, string> = { showcase: fr.shop.tabShowcase, posts: fr.shop.tabPosts, reviews: fr.shop.tabReviews };

function Counter({ value, label, star = false }: { value: string; label: string; star?: boolean }) {
  return (
    <View style={styles.counter}>
      <View style={styles.counterValue}>
        <Text variant="h3">{value}</Text>
        {star ? <Star color={colors.accent} fill={colors.accent} size={14} /> : null}
      </View>
      <Text variant="caption" tone="secondary" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Owner-only first tile of the showcase grid: adds an article without publishing it in the feed. */
function AddTile({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={fr.showcase.addShort} onPress={onPress} style={styles.addTile} testID="showcase-add">
      <View style={styles.addIcon}>
        <Plus color={colors.textOnAccent} size={22} strokeWidth={2.4} />
      </View>
      <Text variant="label" align="center">
        {fr.showcase.addShort}
      </Text>
    </PressableScale>
  );
}

/**
 * 6. Profil boutique, présenté comme un profil : le pseudo en haut, l'avatar cerclé de la couleur
 * choisie par le vendeur avec les chiffres à côté, le nom, la ville, la bio, les deux actions, les liens,
 * puis trois onglets : Vitrine (articles ajoutés directement à la boutique), Publications (passées par
 * le fil), Avis. Les photos sont en grille serrée de trois colonnes, d'un bord à l'autre.
 */
export default function ShopScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const userId = useUserId();
  const shopQuery = useShopBySlug(slug);
  const shop = shopQuery.data;
  const city = useCity(shop?.city_id).data;
  const offers = cleanOfferTypes(shop?.offer_types)
    .map((t) => fr.offer.types[t])
    .join(' · ');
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

  const rated = shop.rating_count > 0 && shop.rating_avg !== null;
  return (
    <Screen style={styles.screen}>
      <View style={[styles.bar, { marginTop: insets.top }]}>
        <IconButton variant="plain" size={44} label={fr.common.back} icon={<ChevronLeft color={colors.text} size={24} />} onPress={goBack} />
        <View style={styles.barTitle}>
          <Text variant="h3" numberOfLines={1}>
            {shop.slug}
          </Text>
          {shop.is_founder ? <StatusBadge kind="founder" /> : null}
        </View>
        {isOwner ? <View style={styles.barSpace} /> : <IconButton variant="plain" size={44} label={fr.feed.more} icon={<Ellipsis color={colors.text} size={22} />} onPress={() => setMenuOpen(true)} testID="shop-more" />}
      </View>

      <View style={styles.body}>
        {shop.cover_url ? (
          <View style={styles.cover}>
            <Image source={{ uri: shop.cover_url }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessibilityLabel={shop.name} />
            {shop.tagline ? <LinearGradient pointerEvents="none" colors={['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0.62)']} style={StyleSheet.absoluteFill} /> : null}
            {shop.tagline ? (
              <Text variant="h2" numberOfLines={2} style={styles.coverTagline} testID="shop-tagline-text">
                {shop.tagline}
              </Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.identity}>
          {/* the ring is the colour the seller chose for the shop */}
          <View style={[styles.ring, { borderColor: themeColor }]}>
            <Avatar name={shop.name} uri={shop.avatar_url} size={78} />
          </View>
          <View style={styles.counters}>
            <Counter value={String(shop.posts_count)} label={fr.shop.posts} />
            <Counter value={String(shop.followers_count)} label={fr.shop.followers} />
            <Counter value={rated ? shop.rating_avg!.toFixed(1).replace('.', ',') : fr.shop.noRating} label={rated ? fr.reviews.count(shop.rating_count) : fr.shop.rating} star={rated} />
          </View>
        </View>

        <Text variant="title" style={styles.name}>
          {shop.name}
        </Text>
        {offers ? (
          <Text variant="caption" style={styles.offers} testID="shop-offers">
            {offers}
          </Text>
        ) : null}
        {city ? (
          <View style={styles.city}>
            <MapPin color={colors.textSecondary} size={13} />
            <Text variant="caption" tone="secondary">
              {formatCity(city)}
            </Text>
          </View>
        ) : null}
        <DeliveryLines shop={shop} />
        {shop.tagline && !shop.cover_url ? (
          <Text variant="bodyStrong" style={styles.bio} testID="shop-tagline-text">
            {shop.tagline}
          </Text>
        ) : null}
        {shop.bio ? <Text style={styles.bio}>{shop.bio}</Text> : null}

        <View style={styles.actions}>
          {isOwner ? (
            <PillButton label={fr.shop.edit} variant="secondary" icon={<Pencil color={colors.primary} size={16} />} onPress={() => router.push('/shop-edit')} style={styles.flex} testID="shop-edit" />
          ) : (
            <>
              <PillButton
                label={following ? fr.feed.following : fr.shop.follow}
                variant={following ? 'secondary' : 'primary'}
                onPress={() => follow.mutate({ shopId: shop.id, following: !following })}
                style={styles.flex}
                testID="shop-follow"
              />
              <PillButton label={fr.shop.message} variant="secondary" loading={contact.busy} onPress={() => void contact.open({ shopId: shop.id })} style={styles.flex} testID="shop-message" />
            </>
          )}
        </View>

        {links.length > 0 ? (
          <View style={styles.links}>
            {links.map((l) => (
              <Chip key={l.label} label={l.label} icon={<ArrowRight color={colors.text} size={14} />} onPress={() => void Linking.openURL(l.url).catch(() => {})} />
            ))}
          </View>
        ) : null}
        <ShopWebsite shopId={shop.id} isOwner={isOwner} />
      </View>

      <View style={styles.tabs} accessibilityRole="tablist">
        {tabs.map((t) => (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            aria-selected={tab === t}
            onPress={() => setChosenTab(t)}
            style={[styles.tab, tab === t && styles.tabOn]}
            testID={`shop-tab-${t}`}
          >
            <Text variant={tab === t ? 'bodyStrong' : 'body'} tone={tab === t ? 'default' : 'secondary'} style={styles.tabLabel}>
              {tabLabels[t]}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'reviews' ? (
        <View style={styles.padded}>
          <ReviewsTab shopId={shop.id} average={shop.rating_avg} count={shop.rating_count} />
        </View>
      ) : posts.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : list.length === 0 ? (
        <View style={styles.padded}>
          {tab === 'showcase' ? (
            <EmptyState title={fr.showcase.emptyOwnerTitle} description={fr.showcase.emptyOwnerBody} actionLabel={fr.showcase.addShort} onAction={addToShowcase} />
          ) : (
            <EmptyState title={fr.shop.empty} />
          )}
        </View>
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
  // the page manages its own gutters: the photo grid goes from edge to edge
  screen: { paddingTop: 0, paddingHorizontal: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', height: 52, paddingHorizontal: 6 },
  barTitle: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  barSpace: { width: 44 },
  body: { paddingHorizontal: spacing.screen },
  padded: { paddingHorizontal: spacing.screen, paddingTop: spacing.lg },
  cover: { height: 132, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.tile, justifyContent: 'flex-end', marginBottom: spacing.lg },
  coverTagline: { color: '#FFFFFF', padding: spacing.lg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl, marginTop: spacing.xs },
  ring: { padding: 3, borderRadius: radius.pill, borderWidth: 2 },
  counters: { flex: 1, flexDirection: 'row' },
  counter: { flex: 1, alignItems: 'center', gap: 1 },
  counterValue: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { marginTop: spacing.md },
  offers: { fontFamily: fonts.bodySemibold, marginTop: 1 },
  city: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  bio: { marginTop: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  tabs: { flexDirection: 'row', marginTop: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
  tab: { flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderTopWidth: 2, borderTopColor: 'transparent', marginTop: -1 },
  tabOn: { borderTopColor: colors.text },
  tabLabel: { fontSize: 14, lineHeight: 19 },
  grid: { gap: 2 },
  gridRow: { flexDirection: 'row', gap: 2 },
  addTile: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, backgroundColor: colors.soft },
  addIcon: { width: 44, height: 44, borderRadius: radius.lg, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
