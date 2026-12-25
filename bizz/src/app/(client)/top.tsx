import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useUserId } from '@/features/auth/AuthProvider';
import { ShopRating } from '@/features/reviews/ShopRating';
import { ShopPreviewLink } from '@/features/preview/PreviewLinks';
import { PlaceSheet } from '@/features/search/PlaceSheet';
import { usePlaceLabel } from '@/features/search/usePlaceLabel';
import { useSocialActions } from '@/features/social/hooks';
import { recordSponsorEvent } from '@/features/sponsor/api';
import { useSponsoredShop } from '@/features/sponsor/hooks';
import { SponsoredCard } from '@/features/sponsor/SponsoredCard';
import type { TopScope, TopShop } from '@/features/top/api';
import { useTopShops } from '@/features/top/hooks';
import { fr } from '@/i18n/fr';
import { usePlaceStore } from '@/store/place';
import { colors, fonts, shopThemeColor, spacing } from '@/theme/theme';
import { Appear, Avatar, Chip, CutShape, EmptyState, GlassCard, PillButton, PressableScale, Screen, StatusBadge, Text } from '@/ui';
import { ChevronRight, MapPin, Sparkles } from '@/ui/icons';

const where = (shop: TopShop) => (shop.distance_km !== null && shop.distance_km > 0 ? `${shop.city_name} · ${fr.feed.kmAway(shop.distance_km)}` : shop.city_name);
const audience = (shop: TopShop) => (shop.new_followers > 0 ? `${fr.top.followers(shop.followers_count)} · ${fr.top.gained(shop.new_followers)}` : fr.top.followers(shop.followers_count));

/** The first of the ranking: a large block in the colour the shop chose, with the follow button. */
function Leader({ shop, mine, following, onPress, onFollow }: { shop: TopShop; mine: boolean; following: boolean; onPress?: () => void; onFollow: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${fr.top.rank(1)}, ${shop.name}, ${where(shop)}`} onPress={onPress} haptic="none" pressedScale={0.98} style={styles.leader} testID="top-leader">
      <CutShape color={shopThemeColor(shop.theme)} cut="xl" />
      <View style={styles.leaderHead}>
        <Text variant="display" style={styles.ink}>
          {fr.top.rank(1)}
        </Text>
        {shop.is_founder ? <StatusBadge kind="founder" /> : null}
      </View>
      <View style={styles.leaderBody}>
        <Avatar name={shop.name} uri={shop.avatar_url} size={60} />
        <View style={styles.flex}>
          <Text variant="h2" numberOfLines={1} style={styles.ink}>
            {shop.name}
          </Text>
          <View style={styles.rated}>
            <ShopRating rating={{ avg: shop.rating_avg, count: shop.rating_count }} showCount color={colors.text} mutedColor={colors.text} starColor={colors.text} />
            <Text variant="caption" numberOfLines={1} style={[styles.ink, styles.flexShrink]}>
              · {where(shop)}
            </Text>
          </View>
          <Text variant="caption" numberOfLines={1} style={styles.inkStrong}>
            {audience(shop)}
          </Text>
        </View>
      </View>
      {mine ? (
        <Text variant="label" style={[styles.ink, styles.mine]}>
          {fr.top.you}
        </Text>
      ) : (
        <PillButton label={following ? fr.feed.following : fr.shop.follow} variant={following ? 'light' : 'primary'} size="sm" onPress={onFollow} style={styles.follow} testID="top-follow" />
      )}
    </PressableScale>
  );
}

/** Second and third: two cards side by side. */
function RunnerUp({ shop, onPress }: { shop: TopShop; onPress?: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${fr.top.rank(shop.rank)}, ${shop.name}, ${where(shop)}`} onPress={onPress} haptic="none" pressedScale={0.97} style={styles.runner} testID="top-runner">
      {/* same frame as the list below (GlassCard) */}
      <CutShape color={colors.surface} cut="lg" borderColor={colors.hairline} lifted />
      <Text variant="h1" style={styles.runnerHead}>
        {fr.top.rank(shop.rank)}
      </Text>
      {/* the shop's colour as a ring around its picture */}
      <View style={[styles.ring, { borderColor: shopThemeColor(shop.theme) }]}>
        <Avatar name={shop.name} uri={shop.avatar_url} size={48} />
      </View>
      <Text variant="bodyStrong" numberOfLines={1}>
        {shop.name}
      </Text>
      <View style={styles.rated}>
        <ShopRating rating={{ avg: shop.rating_avg, count: shop.rating_count }} />
        <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.flexShrink}>
          · {shop.city_name}
        </Text>
      </View>
    </PressableScale>
  );
}

/** From the fourth on: one line per shop. */
function RankRow({ shop, first, onPress }: { shop: TopShop; first: boolean; onPress?: () => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${fr.top.rank(shop.rank)}, ${shop.name}, ${where(shop)}`}
      onPress={onPress}
      haptic="none"
      pressedScale={0.98}
      style={[styles.row, !first && styles.divider]}
      testID="top-row"
    >
      <Text variant="price" style={styles.rank}>
        {shop.rank}
      </Text>
      <Avatar name={shop.name} uri={shop.avatar_url} size={40} />
      <View style={styles.flex}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {shop.name}
        </Text>
        <View style={styles.rated}>
          <ShopRating rating={{ avg: shop.rating_avg, count: shop.rating_count }} showCount />
          <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.flexShrink}>
            · {where(shop)}
          </Text>
        </View>
      </View>
      <ChevronRight color={colors.muted} size={18} />
    </PressableScale>
  );
}

/**
 * Onglet « Top » du mode recherche : les boutiques du moment, classées sur l'activité des 7 derniers jours,
 * près de moi ou partout. Au-dessus du classement, la boutique mise en avant autour d'ici quand il y en a
 * une : elle dit « Sponsorisé », et le classement en dessous ne change pas.
 */
export default function TopScreen() {
  const router = useRouter();
  const userId = useUserId();
  const [scope, setScope] = useState<TopScope>('nearby');
  const [placeOpen, setPlaceOpen] = useState(false);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  const { label: placeLabel } = usePlaceLabel();
  const query = useTopShops(scope);
  const { follow } = useSocialActions();
  // what I just tapped, shown at once without waiting for the ranking to be read again
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const shops = query.data ?? [];
  const [leader, ...others] = shops;
  const runners = others.slice(0, 2);
  const rest = others.slice(2);
  const sponsored = useSponsoredShop().data ?? null;
  // one view per spot and per visit of this screen
  const counted = useRef<string | null>(null);
  useEffect(() => {
    if (sponsored && counted.current !== sponsored.sponsorship_id) {
      counted.current = sponsored.sponsorship_id;
      recordSponsorEvent(sponsored.sponsorship_id, 'view');
    }
  }, [sponsored]);

  return (
    <Screen withTabBar>
      <Text variant="h1">{fr.top.title}</Text>
      <Text variant="caption" tone="secondary" style={styles.subtitle}>
        {fr.top.subtitle}
      </Text>
      <View style={styles.scopes}>
        {/* two choices on one line: my zone (a second tap changes it), or everywhere */}
        <Chip
          label={fr.place.chip(placeLabel, radiusKm)}
          icon={<MapPin color={colors.accentText} size={14} />}
          selected={scope === 'nearby'}
          onPress={() => (scope === 'nearby' ? setPlaceOpen(true) : setScope('nearby'))}
          testID="top-scope-nearby"
        />
        <Chip label={fr.top.scopes.everywhere} selected={scope === 'everywhere'} onPress={() => setScope('everywhere')} testID="top-scope-everywhere" />
      </View>
      <PlaceSheet visible={placeOpen} onClose={() => setPlaceOpen(false)} />

      {sponsored ? (
        <Appear style={styles.sponsored}>
          <SponsoredCard
            shop={sponsored}
            mine={sponsored.owner_id === userId}
            following={followed[sponsored.id] ?? sponsored.following}
            onOpen={() => {
              recordSponsorEvent(sponsored.sponsorship_id, 'visit');
              router.push({ pathname: '/shop/[slug]', params: { slug: sponsored.slug } });
            }}
            onFollow={() => {
              const next = !(followed[sponsored.id] ?? sponsored.following);
              setFollowed((f) => ({ ...f, [sponsored.id]: next }));
              follow.mutate({ shopId: sponsored.id, following: next });
            }}
          />
        </Appear>
      ) : null}

      {query.isPending ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : !leader ? (
        scope === 'nearby' ? (
          <EmptyState
            icon={<Sparkles color={colors.primary} size={28} />}
            title={fr.top.emptyNearby.title}
            description={fr.top.emptyNearby.body}
            actionLabel={fr.top.seeEverywhere}
            onAction={() => setScope('everywhere')}
          />
        ) : (
          <EmptyState icon={<Sparkles color={colors.primary} size={28} />} title={fr.top.empty.title} description={fr.top.empty.body} />
        )
      ) : (
        <View testID="top-list">
          <Appear>
            <ShopPreviewLink slug={leader.slug} name={leader.name}>
              <Leader
                shop={leader}
                mine={leader.owner_id === userId}
                following={followed[leader.id] ?? leader.following}
                onFollow={() => {
                  const next = !(followed[leader.id] ?? leader.following);
                  setFollowed((f) => ({ ...f, [leader.id]: next }));
                  follow.mutate({ shopId: leader.id, following: next });
                }}
              />
            </ShopPreviewLink>
          </Appear>
          <Appear index={1}>
            {runners.length > 0 ? (
              <View style={styles.runners}>
                {runners.map((shop) => (
                  <ShopPreviewLink key={shop.id} slug={shop.slug} name={shop.name}>
                    <RunnerUp shop={shop} />
                  </ShopPreviewLink>
                ))}
                {runners.length === 1 ? <View style={styles.flex} /> : null}
              </View>
            ) : null}
          </Appear>
          <Appear index={2}>
            {rest.length > 0 ? (
              <GlassCard style={styles.rest} padding={spacing.md}>
                {rest.map((shop, i) => (
                  <ShopPreviewLink key={shop.id} slug={shop.slug} name={shop.name}>
                    <RankRow shop={shop} first={i === 0} />
                  </ShopPreviewLink>
                ))}
              </GlassCard>
            ) : null}
          </Appear>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  flexShrink: { flexShrink: 1 },
  rated: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  subtitle: { marginTop: spacing.xs },
  scopes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginVertical: spacing.lg },
  sponsored: { marginBottom: spacing.lg },
  loader: { marginTop: spacing.xxxl },
  // every theme colour is light: ink text on all of them
  ink: { color: colors.text },
  inkStrong: { color: colors.text, fontFamily: fonts.bodyBold },
  leader: { padding: spacing.lg, gap: spacing.md },
  leaderHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  leaderBody: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  follow: { alignSelf: 'flex-start' },
  mine: { alignSelf: 'flex-start' },
  runners: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  runner: { flex: 1, minWidth: 0, padding: spacing.md, gap: 3 },
  runnerHead: { marginBottom: spacing.xs },
  ring: { alignSelf: 'flex-start', padding: 2, borderWidth: 2, borderRadius: 999 },
  rest: { marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  rank: { width: 26, textAlign: 'center' },
});
