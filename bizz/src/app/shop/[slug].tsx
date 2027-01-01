import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatCity } from '@/features/account/CityPicker';
import { ShopOpenLine } from '@/features/account/ShopOpenLine';
import { useCity } from '@/features/account/hooks';
import { useUserId } from '@/features/auth/AuthProvider';
import { deliveryLabels, deliveryTerms, paymentLabel } from '@/features/delivery/DeliveryLines';
import { ShopInfoCards } from '@/features/delivery/ShopInfoCards';
import { OwnerPendingNotice } from '@/features/posts/OwnerPendingNotice';
import { ShopInfoFold } from '@/features/delivery/ShopInfoFold';
import { ShopLinksRow } from '@/features/links/ShopLinksRow';
import { ReplySpeedLine } from '@/features/messages/ReplySpeedLine';
import { useContactSeller } from '@/features/messages/useContactSeller';
import { useCategories, useShopBySlug, useShopPastPosts, useShopPosts } from '@/features/posts/hooks';
import { PastPosts } from '@/features/posts/PastPosts';
import { PostTile } from '@/features/posts/PostTile';
import { PostPreviewLink } from '@/features/preview/PreviewLinks';
import { ShopItemCard } from '@/features/posts/ShopItemCard';
import { useShopReviews } from '@/features/reviews/hooks';
import { ReviewsTab } from '@/features/reviews/ReviewsTab';
import { ContentMenu } from '@/features/social/ContentMenu';
import { useIsFollowing, useSocialActions } from '@/features/social/hooks';
import { shopInk, ShopInkContext } from '@/features/studio/ink';
import { PinnedReview } from '@/features/studio/PinnedReview';
import { PinnedRow } from '@/features/studio/PinnedRow';
import { ShopHero } from '@/features/studio/ShopHero';
import { fr } from '@/i18n/fr';
import { handoverVoice } from '@/lib/delivery';
import { openState, parseHours, pauseState } from '@/lib/hours';
import { mapLink, shopLink } from '@/lib/links';
import { cleanOfferTypes } from '@/lib/offer';
import { replySpeed } from '@/lib/replyTime';
import { effectiveLook } from '@/lib/shopStyle';
import { colors, fonts, fontScale, radius, shopThemes, spacing } from '@/theme/theme';
import { Chip, EmptyState, IconButton, LoadingShapes, PillButton, PressableScale, Screen, ScreenHeader, StatusBadge, Text } from '@/ui';
import { ChevronLeft, Ellipsis, MapPin, Pencil, Plus, Share2, Sparkles, Star } from '@/ui/icons';

type Tab = 'showcase' | 'posts' | 'reviews';
const tabLabels: Record<Tab, string> = { showcase: fr.shop.tabShowcase, posts: fr.shop.tabPosts, reviews: fr.shop.tabReviews };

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
 * 6. Profil boutique, dans le look choisi au studio : la couverture d'un bord à l'autre (photo ou couleur),
 * une feuille blanche arrondie qui monte dessus avec la photo de profil à cheval, Suivre (ou Modifier pour
 * le vendeur), le nom, une ligne note · ville · abonnés, la bio, le site et les réseaux en petits ronds,
 * remise / frais / paiement en trois cartes. Puis À la une, trois onglets soulignés (Vitrine, Publications,
 * Avis), des filtres par catégorie quand il y en a plusieurs, et la grille : trois colonnes arrondies, ou
 * deux grandes cartes avec titre et prix. Le look vient du studio (ambiance, couleur de la page, forme de
 * l'en-tête et des cartes, avis mis en avant) ; sans Bizz+, la page montre sa version standard.
 * Le visiteur garde « Écrire » en bas de l'écran.
 */
export default function ShopScreen() {
  const { slug, tab: openTab } = useLocalSearchParams<{ slug: string; tab?: string }>();
  const router = useRouter();
  const userId = useUserId();
  const shopQuery = useShopBySlug(slug);
  const shop = shopQuery.data;
  const city = useCity(shop?.city_id).data;
  const offers = cleanOfferTypes(shop?.offer_types)
    .map((t) => fr.offer.types[t])
    .join(' · ');
  const posts = useShopPosts(shop?.id);
  const past = useShopPastPosts(shop?.id).data ?? [];
  const reviews = useShopReviews(shop?.id).data ?? [];
  // `?tab=reviews` opens the page on a tab (the seller's « Avis clients » row)
  const [chosenTab, setChosenTab] = useState<Tab | null>(openTab === 'reviews' || openTab === 'posts' || openTab === 'showcase' ? openTab : null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [category, setCategory] = useState<number | null>(null);
  const categories = useCategories().data ?? [];
  // what the shop says it is (0057): its specialties rather than the broad « objets, services… », and its kind
  const specialtyLabels = (shop?.specialties ?? []).map((id) => categories.find((c) => c.id === id)?.label).filter((l): l is string => !!l);
  const headline = specialtyLabels.length > 0 ? specialtyLabels.join(' · ') : offers;
  const following = useIsFollowing(shop?.id).data ?? false;
  const { follow } = useSocialActions();
  const contact = useContactSeller();
  const insets = useSafeAreaInsets();

  if (shopQuery.isPending) {
    return (
      <Screen>
        <ScreenHeader />
        <LoadingShapes kind="shop" />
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
  const all = posts.data ?? [];
  const showcase = all.filter((p) => p.is_showcase);
  // a visitor only sees the Vitrine tab when there is something in it; it opens first when it does
  const tabs: Tab[] = isOwner || showcase.length > 0 ? ['showcase', 'posts', 'reviews'] : ['posts', 'reviews'];
  const tab: Tab = chosenTab && tabs.includes(chosenTab) ? chosenTab : showcase.length > 0 ? 'showcase' : 'posts';
  const tabList = tab === 'showcase' ? showcase : all.filter((p) => !p.is_showcase);
  // the categories present in this tab, in the app's order; the filter row shows when there are two or more
  const filters = categories.filter((c) => tabList.some((p) => p.category_id === c.id));
  const list = category === null ? tabList : tabList.filter((p) => p.category_id === category);
  const addToShowcase = () => router.push({ pathname: '/publish', params: { to: 'showcase' } });
  const look = effectiveLook(shop.theme, shop.style, shop.plus_until);
  const color = shopThemes[look.color];
  const color2 = look.style.color2 ? shopThemes[look.style.color2] : null;
  const columns = look.style.grid;
  const centered = look.style.header === 'centered';
  // what is written on the page follows the colour of the page: ink on a light page, light on a night page
  const ink = shopInk(look.style.paper, color);
  // the review the shop chose to show; one that was hidden or deleted simply is not there
  const pinnedReview = look.style.review ? reviews.find((r) => r.id === look.style.review) : undefined;
  const cells: ((typeof all)[number] | 'add')[] = tab === 'showcase' && isOwner ? ['add', ...list] : list;
  const rows: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += columns) rows.push(cells.slice(i, i + columns));
  // in the order the seller chose; a post that went away simply disappears
  const pinned = look.style.pinned.flatMap((id) => all.filter((p) => p.id === id));
  const openPost = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const rated = shop.rating_count > 0 && shop.rating_avg !== null;
  const share = () => void Share.share({ message: `${fr.shop.shareText(shop.name, shop.slug, fr.common.appName)}\n${shopLink(shop.slug)}` }).catch(() => {});
  const meta = [city ? formatCity(city) : null, fr.shop.followersCount(shop.followers_count)].filter(Boolean).join(' · ');
  // the practical details, folded behind one line that says what is inside
  const voice = handoverVoice(shop.offer_types);
  const pause = pauseState(shop.paused_at, shop.back_on);
  const hours = pause.paused ? null : parseHours(shop.hours);
  const ways = deliveryLabels(shop, voice);
  const terms = deliveryTerms(shop, voice);
  const payment = paymentLabel(shop.payment_methods);
  const hasAddress = Boolean(shop.address && shop.pickup);
  const practicalCount = [replySpeed(shop.reply_minutes) !== null, hasAddress, hours !== null, ways.length > 0, terms.length > 0, Boolean(payment), Boolean(shop.delivery_note)].filter(Boolean).length;
  const practicalSummary = [hours ? (openState(hours).open ? fr.shop.practical.open : fr.hours.closed) : null, ...ways].filter(Boolean).join(' · ');
  const tabColor = look.plus ? (color2 ?? color) : colors.text;
  const practical = (
    <>
      <ReplySpeedLine minutes={shop.reply_minutes} testID="shop-reply" />
      {hasAddress && shop.address ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={fr.shop.openMap(shop.address)}
          onPress={() => void Linking.openURL(mapLink(shop.address!, city?.name)).catch(() => {})}
          hitSlop={8}
          style={styles.address}
          testID="shop-address-line"
        >
          <MapPin color={ink.accent} size={14} />
          <Text variant="caption" style={[styles.flexShrink, styles.addressText, { color: ink.text }]}>
            {shop.address}
          </Text>
        </Pressable>
      ) : null}
      {pause.paused ? null : <ShopOpenLine shop={shop} />}
      <ShopInfoCards shop={shop} voice={voice} style={styles.infoCards} />
    </>
  );
  return (
    <ShopInkContext.Provider value={ink}>
      <Screen
        style={styles.screen}
        background={ink.paper}
        footer={
          isOwner ? null : (
            <View style={styles.ask}>
              <View style={styles.flex}>
                <Text variant="label" numberOfLines={1} style={{ color: ink.text }}>
                  {fr.shop.askTitle}
                </Text>
                <Text variant="caption" numberOfLines={1} style={{ color: ink.secondary }}>
                  {fr.shop.askHint}
                </Text>
              </View>
              <PillButton label={fr.shop.write} variant="accent" size="sm" loading={contact.busy} onPress={() => void contact.open({ shopId: shop.id })} testID="shop-message" />
            </View>
          )
        }
      >
        <ShopHero
          name={shop.name}
          avatarUrl={shop.avatar_url}
          coverUrl={shop.cover_url}
          tagline={shop.tagline}
          color={color}
          color2={color2}
          style={look.style}
          coverHeight={196 + insets.top}
          top={
            <View style={[styles.bar, { marginTop: insets.top }]}>
              <IconButton size={40} label={fr.common.back} icon={<ChevronLeft color={colors.text} size={22} />} onPress={goBack} />
              <View style={styles.barRight}>
                <IconButton size={40} label={fr.shop.share} icon={<Share2 color={colors.text} size={18} />} onPress={share} testID="shop-share" />
                {isOwner ? null : <IconButton size={40} label={fr.feed.more} icon={<Ellipsis color={colors.text} size={20} />} onPress={() => setMenuOpen(true)} testID="shop-more" />}
              </View>
            </View>
          }
          action={
            isOwner ? (
              <>
                <PillButton label={fr.shop.editShort} variant="secondary" size="sm" icon={<Pencil color={colors.primary} size={15} />} onPress={() => router.push('/shop-edit')} testID="shop-edit" />
                <IconButton
                  variant="plain"
                  size={40}
                  label={fr.studio.customize}
                  icon={<Sparkles color={colors.text} size={18} />}
                  onPress={() => router.push('/shop-studio')}
                  style={styles.soft}
                  testID="shop-customize"
                />
              </>
            ) : (
              <PillButton
                label={following ? fr.feed.following : fr.shop.follow}
                variant={following ? 'secondary' : 'primary'}
                // on a night page an ink button would not be seen: « Suivre » takes the shop colour
                fill={ink.dark && !following ? color : undefined}
                size="sm"
                onPress={() => follow.mutate({ shopId: shop.id, following: !following })}
                testID="shop-follow"
              />
            )
          }
          badges={
            <>
              {shop.is_founder ? <StatusBadge kind="founder" onInk={ink.dark} /> : null}
              {look.plus ? <StatusBadge kind="plus" onInk={ink.dark} /> : null}
            </>
          }
        >
          <View style={centered ? styles.centered : undefined}>
            <View style={styles.meta}>
              {rated ? (
                <View style={styles.rating}>
                  <Star color={colors.accent} fill={colors.accent} size={13} />
                  <Text variant="caption" style={[styles.ratingValue, { color: ink.text }]}>
                    {shop.rating_avg!.toFixed(1).replace('.', ',')}
                  </Text>
                  <Text variant="caption" style={{ color: ink.secondary }}>
                    {`(${shop.rating_count})`}
                  </Text>
                  <Text variant="caption" style={{ color: ink.secondary }}>
                    {' · '}
                  </Text>
                </View>
              ) : null}
              <Text variant="caption" numberOfLines={1} style={[styles.flexShrink, { color: ink.secondary }]}>
                {meta}
              </Text>
            </View>
            {headline ? (
              <Text variant="caption" align={centered ? 'center' : undefined} style={[styles.offers, { color: ink.text }]} testID="shop-offers">
                {headline}
              </Text>
            ) : null}
            {/* a pause is said at once; the rest of the practical details waits behind « Infos pratiques » */}
            {pause.paused ? <ShopOpenLine shop={shop} /> : null}
            {shop.bio ? (
              <Text align={centered ? 'center' : undefined} style={[styles.bio, { color: ink.text }]}>
                {shop.bio}
              </Text>
            ) : null}
            <ShopLinksRow shop={shop} isOwner={isOwner} />
          </View>
          {/* a single detail is shown as it is: folding one line behind another would hide nothing */}
          {practicalCount > 1 ? <ShopInfoFold summary={practicalSummary}>{practical}</ShopInfoFold> : practicalCount === 1 ? <View style={styles.practicalAlone}>{practical}</View> : null}
        </ShopHero>

        <PinnedReview
          review={pinnedReview}
          onPress={() => {
            setChosenTab('reviews');
            setCategory(null);
          }}
        />
        <PinnedRow posts={pinned} color={color} onOpen={openPost} shape={look.style.cards} />

        {isOwner ? <OwnerPendingNotice /> : null}

        <View style={[styles.tabs, { borderBottomColor: ink.hairline }]} accessibilityRole="tablist">
          {tabs.map((t) => (
            <Pressable
              key={t}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t }}
              aria-selected={tab === t}
              onPress={() => {
                setChosenTab(t);
                setCategory(null);
              }}
              style={styles.tab}
              testID={`shop-tab-${t}`}
            >
              <Text variant={tab === t ? 'bodyStrong' : 'body'} style={[styles.tabLabel, { color: tab === t ? ink.text : ink.secondary }]}>
                {t === 'reviews' ? fr.shop.reviewsTab(shop.rating_count) : tabLabels[t]}
              </Text>
              <View style={[styles.tabLine, tab === t ? { backgroundColor: tabColor } : null]} />
            </Pressable>
          ))}
        </View>

        {tab !== 'reviews' && filters.length >= 2 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters} testID="shop-filters">
            <Chip label={`${fr.shop.all} · ${tabList.length}`} selected={category === null} onPress={() => setCategory(null)} dark={ink.dark} />
            {filters.map((c) => (
              <Chip key={c.id} label={c.label} selected={category === c.id} onPress={() => setCategory(c.id)} dark={ink.dark} />
            ))}
          </ScrollView>
        ) : null}

        {tab === 'reviews' ? (
          <View style={ink.dark ? styles.lightPanel : styles.padded}>
            <ReviewsTab shopId={shop.id} average={shop.rating_avg} count={shop.rating_count} />
          </View>
        ) : posts.isPending ? (
          <LoadingShapes kind="grid" />
        ) : list.length === 0 && !(tab === 'showcase' && isOwner && tabList.length > 0) ? (
          <View style={ink.dark ? styles.lightPanel : styles.padded}>
            {tab === 'showcase' ? (
              <EmptyState title={fr.showcase.emptyOwnerTitle} description={fr.showcase.emptyOwnerBody} actionLabel={fr.showcase.addShort} onAction={addToShowcase} />
            ) : past.length > 0 && category === null ? null : (
              <EmptyState title={fr.shop.empty} />
            )}
          </View>
        ) : (
          <View style={[styles.grid, { gap: columns === 2 ? spacing.lg : 6 }]} testID={tab === 'showcase' ? 'shop-showcase' : 'shop-grid'}>
            {rows.map((row, i) => (
              <View key={i} style={[styles.gridRow, { gap: columns === 2 ? spacing.md : 6 }]}>
                {row.map((cell) =>
                  cell === 'add' ? (
                    <AddTile key="add" onPress={addToShowcase} />
                  ) : columns === 2 ? (
                    <PostPreviewLink key={cell.id} id={cell.id} title={cell.title}>
                      <ShopItemCard post={cell} shape={look.style.cards} />
                    </PostPreviewLink>
                  ) : (
                    <PostPreviewLink key={cell.id} id={cell.id} title={cell.title}>
                      <PostTile post={cell} rounded square={look.style.cards === 'square'} />
                    </PostPreviewLink>
                  ),
                )}
                {Array.from({ length: columns - row.length }, (_, k) => (
                  <View key={`pad-${k}`} style={styles.flex} />
                ))}
              </View>
            ))}
          </View>
        )}
        {tab === 'posts' && category === null && past.length > 0 ? (
          <View style={ink.dark ? styles.lightBlock : undefined}>
            <PastPosts posts={past} />
          </View>
        ) : null}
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
    </ShopInkContext.Provider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  // the page manages its own gutters: the cover goes from edge to edge
  screen: { paddingTop: 0, paddingHorizontal: 0 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.screen, paddingTop: spacing.sm },
  barRight: { flexDirection: 'row', gap: spacing.sm },
  soft: { backgroundColor: colors.soft, borderRadius: radius.pill },
  padded: { paddingHorizontal: spacing.screen, paddingTop: spacing.lg },
  meta: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xs },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingValue: { fontFamily: fonts.bodySemibold, color: colors.text },
  offers: { fontFamily: fonts.bodySemibold, marginTop: 2 },
  address: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.xs, minHeight: 28 },
  infoCards: { marginTop: spacing.xs },
  practicalAlone: { marginTop: spacing.xl },
  // on a night page, what is not redrawn for the dark (the reviews and their form, an empty tab, the past
  // publications) sits on a white sheet of its own
  lightPanel: { marginHorizontal: spacing.screen, marginTop: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
  lightBlock: { marginHorizontal: spacing.sm, marginTop: spacing.lg, paddingBottom: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.surface },
  // the « centered » layout: every line of the introduction sits in the middle, like the name above it
  centered: { alignItems: 'center' },
  addressText: { textDecorationLine: 'underline' },
  bio: { marginTop: spacing.md },
  // underline tabs: the open one in ink (in the shop colour with Bizz+)
  tabs: { flexDirection: 'row', marginHorizontal: spacing.screen, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  tab: { flex: 1, alignItems: 'center', paddingTop: spacing.md },
  tabLabel: { ...fontScale.s15, paddingBottom: spacing.md },
  tabLine: { alignSelf: 'stretch', height: 2, marginBottom: -1, borderRadius: 1 },
  filters: { gap: spacing.sm, paddingHorizontal: spacing.screen, paddingTop: spacing.lg },
  ask: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  grid: { paddingHorizontal: spacing.screen, paddingTop: spacing.lg },
  gridRow: { flexDirection: 'row' },
  addTile: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, borderRadius: radius.md, backgroundColor: colors.soft },
  addIcon: { width: 44, height: 44, borderRadius: radius.lg, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
