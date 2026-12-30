import { type Href, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { AccountMenu } from '@/features/account/AccountMenu';
import { formatCity } from '@/features/account/CityPicker';
import { useCity, useMyProfile, useMyShop } from '@/features/account/hooks';
import { ModeSwitchCard } from '@/features/account/ModeSwitchCard';
import { useShopLink } from '@/features/links/hooks';
import { useShowcaseAllowance } from '@/features/posts/hooks';
import { useMySponsorship } from '@/features/sponsor/hooks';
import { MySponsorshipCard } from '@/features/sponsor/MySponsorshipCard';
import { fr } from '@/i18n/fr';
import { handoverVoice } from '@/lib/delivery';
import { formatDay, pauseState } from '@/lib/hours';
import { shopLink } from '@/lib/links';
import { isPlusActive, parseStyle, plusFeatures } from '@/lib/shopStyle';
import { type ShopGap, shopCompletion } from '@/lib/shopCompletion';
import { colors, cut, radius, rhythm, shopThemeColor, spacing, washes } from '@/theme/theme';
import { Appear, Avatar, GlassCard, ListRow, PillButton, Screen, StatusBadge, Text } from '@/ui';
import { Clock, Eye, Gift, LayoutGrid, Pencil, Share2, Sparkles, Star, Truck } from '@/ui/icons';

/** Where the seller fills in what the shop page still misses. */
const GAP_ROUTE: Record<ShopGap, Href> = {
  article: { pathname: '/publish', params: { to: 'showcase' } },
  avatar: '/shop-edit',
  specialties: '/shop-edit',
  bio: '/shop-edit',
  links: '/shop-edit',
  cover: '/shop-studio',
  payment: '/shop-delivery',
};

/** How complete the shop page is: an orange bar that fills up once, when the screen opens. */
function CompletionBar({ percent }: { percent: number }) {
  const still = useReducedMotion();
  const shown = useSharedValue(still ? percent : 0);
  useEffect(() => {
    shown.set(withDelay(250, withTiming(percent, { duration: 700, easing: Easing.out(Easing.cubic) })));
  }, [percent, shown]);
  const animated = useAnimatedStyle(() => ({ width: `${shown.get()}%` }));
  return (
    <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <Animated.View style={[styles.fill, animated]} />
    </View>
  );
}

/**
 * Onglet « Boutique » du vendeur : la carte de la boutique (voir ma page, partager), ce qu'il lui manque
 * pour être complète, le menu « Gérer ma boutique » (infos et réseaux, remise et paiement, personnaliser,
 * vitrine, avis, parrainage), puis le compte.
 */
export default function ShopScreen() {
  const router = useRouter();
  const profile = useMyProfile().data;
  const shop = useMyShop().data;
  const city = useCity(shop?.city_id).data;
  const allowance = useShowcaseAllowance().data;
  const site = useShopLink(shop?.id).data;
  const spot = useMySponsorship(!!shop).data;
  if (!profile || !shop) return <Screen withTabBar>{null}</Screen>;

  // anything online counts: a publication of the week, or an article of the showcase
  const { percent, missing } = shopCompletion(shop, !!site?.url, shop.posts_count > 0 || (allowance?.used ?? 0) > 0);
  const paused = pauseState(shop.paused_at, shop.back_on);
  // Bizz+ settings saved without Bizz+ (or after it stopped): the page shows the standard shop, the style waits
  const styleWaiting = !isPlusActive(shop.plus_until) && plusFeatures(shop.theme, parseStyle(shop.style)).length > 0;
  const gap = missing[0];
  const rated = shop.rating_count > 0 && shop.rating_avg !== null;
  const average = rated ? shop.rating_avg!.toFixed(1).replace('.', ',') : '';
  const share = () => void Share.share({ message: `${fr.shop.shareText(shop.name, shop.slug, fr.common.appName)}\n${shopLink(shop.slug)}` }).catch(() => {});
  const openPage = (tab?: 'reviews') => router.push({ pathname: '/shop/[slug]', params: tab ? { slug: shop.slug, tab } : { slug: shop.slug } });

  return (
    <Screen withTabBar>
      <Text variant="h1">{fr.nav.shop}</Text>

      <Appear style={[styles.block, styles.card, { backgroundColor: shopThemeColor(shop.theme) }]}>
        <View style={[styles.disc, styles.discTop]} />
        <View style={[styles.disc, styles.discBottom]} />
        <View style={styles.identity}>
          <Avatar name={shop.name} uri={shop.avatar_url} size={64} />
          <View style={styles.flex}>
            <Text variant="h2" numberOfLines={2}>
              {shop.name}
            </Text>
            <Text variant="caption" numberOfLines={1}>
              {[`@${shop.slug}`, city ? formatCity(city) : null].filter(Boolean).join(' · ')}
            </Text>
            <View style={styles.badges}>
              {shop.is_founder ? <StatusBadge kind="founder" /> : null}
              {rated ? (
                <View style={styles.rating} testID="shop-rating">
                  <Star color={colors.accent} fill={colors.accent} size={13} />
                  <Text variant="label">{fr.shop.ratingShort(average, shop.rating_count)}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
        <View style={styles.actions}>
          <PillButton label={fr.shop.viewPage} icon={<Eye color={colors.textOnPrimary} size={16} />} onPress={() => openPage()} style={styles.flex} testID="shop-view" />
          <PillButton label={fr.shop.shareShort} variant="light" icon={<Share2 color={colors.text} size={16} />} onPress={share} style={styles.flex} testID="shop-share" />
        </View>
      </Appear>

      {spot ? (
        <View style={styles.block}>
          <MySponsorshipCard spot={spot} />
        </View>
      ) : null}

      {gap ? (
        <GlassCard style={styles.block} testID="shop-completion">
          <View style={styles.completeHead}>
            <Text variant="bodyStrong" style={styles.flex}>
              {fr.shop.complete(percent)}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`${fr.shop.add} ${fr.shop.missingItems[gap]}`} onPress={() => router.push(GAP_ROUTE[gap])} hitSlop={12} testID="shop-completion-add">
              <Text variant="button" style={styles.link}>
                {fr.shop.add}
              </Text>
            </Pressable>
          </View>
          <CompletionBar percent={percent} />
          <Text variant="caption" tone="secondary">
            {fr.shop.missing(fr.shop.missingItems[gap])}
          </Text>
        </GlassCard>
      ) : null}

      <GlassCard padding={spacing.lg} style={styles.block} testID="shop-menu">
        <Text variant="label" tone="secondary">
          {fr.shop.menu.page}
        </Text>
        <ListRow first icon={<Pencil color={colors.primary} size={20} />} tint={washes.peach} label={fr.shop.editTitle} hint={fr.shop.infoHint} onPress={() => router.push('/shop-edit')} testID="shop-edit" />
        <ListRow
          icon={<Sparkles color={colors.primary} size={20} />}
          tint={washes.lilac}
          label={fr.studio.entry}
          hint={styleWaiting ? fr.studio.entryHintWaiting : fr.studio.entryHint}
          onPress={() => router.push('/shop-studio')}
          testID="shop-studio-entry"
        />
        <ListRow
          icon={<LayoutGrid color={colors.primary} size={20} />}
          tint={washes.lime}
          label={fr.showcase.mine}
          hint={allowance ? fr.showcase.count(allowance.used, allowance.max) : undefined}
          onPress={() => router.push('/(seller)/posts')}
          testID="shop-showcase"
        />
      </GlassCard>

      <GlassCard padding={spacing.lg} style={styles.block} testID="shop-menu-selling">
        <Text variant="label" tone="secondary">
          {fr.shop.menu.selling}
        </Text>
        <ListRow
          first
          icon={<Truck color={colors.primary} size={20} />}
          tint={washes.sky}
          label={handoverVoice(shop.offer_types) === 'service' ? fr.shop.deliveryService.title : fr.shop.deliveryTitle}
          hint={handoverVoice(shop.offer_types) === 'service' ? fr.shop.deliveryService.hint : fr.shop.deliveryHint}
          onPress={() => router.push('/shop-delivery')}
          testID="shop-delivery"
        />
        <ListRow
          icon={<Clock color={colors.primary} size={20} />}
          tint={washes.mint}
          label={fr.hours.entry}
          hint={paused.paused ? (paused.backOn ? fr.hours.pausedUntil(formatDay(paused.backOn)) : fr.hours.paused) : fr.hours.entryHint}
          onPress={() => router.push('/shop-hours')}
          testID="shop-hours-entry"
        />
      </GlassCard>

      <GlassCard padding={spacing.lg} style={styles.block} testID="shop-menu-clients">
        <Text variant="label" tone="secondary">
          {fr.shop.menu.clients}
        </Text>
        <ListRow
          first
          icon={<Star color={colors.primary} size={20} />}
          tint={washes.sun}
          label={fr.shop.reviewsRow}
          hint={rated ? fr.shop.reviewsHint(shop.rating_count, average) : fr.shop.noReviews}
          onPress={() => openPage('reviews')}
          testID="shop-reviews"
        />
        <ListRow icon={<Gift color={colors.primary} size={20} />} tint={washes.pink} label={fr.referral.title} hint={fr.shop.referralHint} onPress={() => router.push('/referral')} testID="referral-open" />
      </GlassCard>

      <View style={styles.block}>
        <ModeSwitchCard current="seller" />
      </View>
      <View style={styles.block}>
        <AccountMenu profile={profile} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: rhythm.block },
  flex: { flex: 1 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  badges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surface },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  completeHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  link: { textDecorationLine: 'underline' },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.tile, marginVertical: spacing.sm, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
  card: { borderRadius: cut.xl, padding: spacing.lg, overflow: 'hidden' },
  // the same soft light discs as the cover of the shop page
  disc: { position: 'absolute', borderRadius: 999, backgroundColor: colors.discStrong },
  discTop: { width: 180, height: 180, right: -50, top: -60 },
  discBottom: { width: 140, height: 140, left: -30, bottom: -70, backgroundColor: colors.discSoft },
});
