import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { useUserId } from '@/features/auth/AuthProvider';
import { useContactSeller } from '@/features/messages/useContactSeller';
import { useCategories, useShopBySlug } from '@/features/posts/hooks';
import { searchPosts } from '@/features/search/api';
import { PlaceChip } from '@/features/search/PlaceChip';
import { QuickQuestions } from '@/features/search/QuickSearch';
import type { FeedItem } from '@/features/social/api';
import { fr } from '@/i18n/fr';
import { choose, pickContenders, seededRandom, startDuel } from '@/lib/duel';
import { mapLink } from '@/lib/links';
import { mediaCover } from '@/lib/media';
import { quickCategoryIds } from '@/lib/quickSearch';
import { placeKey, usePlaceStore } from '@/store/place';
import { emptyFilters } from '@/store/search';
import { colors, fonts, fontScale, gradients, radius, spacing } from '@/theme/theme';
import { EmptyState, formatPrice, PillButton, PressableScale, Screen, ScreenHeader, Sheet, Text } from '@/ui';
import { MapPin, MessageCircle, Repeat, Sparkles } from '@/ui/icons';

/** Dishes in a round: seven touches decide among eight. */
const ROUND = 8;

const where = (item: FeedItem) => (item.distance_km !== null && item.distance_km > 0 ? `${item.shop_name} · ${fr.feed.kmAway(item.distance_km)}` : `${item.shop_name} · ${item.city_name}`);

/** One dish of the duel: its photo on the whole card, what it is, what it costs and who makes it. */
function DishCard({ item, onPress, testID }: { item: FeedItem; onPress: () => void; testID: string }) {
  const uri = mediaCover(item.media[0], 1080);
  return (
    // keyed by the dish: a new challenger fades in, the winner does not move
    <Animated.View key={item.id} entering={FadeIn.duration(220)} style={styles.flex}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${item.title}, ${formatPrice(item.price_cents, item.price_mode)}, ${where(item)}`}
        onPress={onPress}
        haptic="light"
        pressedScale={0.97}
        style={styles.dish}
        testID={testID}
      >
        {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
        <LinearGradient pointerEvents="none" colors={gradients.reelBottom} style={styles.dishFade} />
        <View style={styles.dishText}>
          <Text variant="h3" numberOfLines={1} style={styles.onPhoto}>
            {item.title}
          </Text>
          <Text variant="caption" numberOfLines={1} style={styles.onPhotoQuiet}>
            <Text variant="caption" style={styles.dishPrice}>
              {formatPrice(item.price_cents, item.price_mode)}
            </Text>
            {`  ·  ${where(item)}`}
          </Text>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

/**
 * « Où manger ? » (opened from the quick search). Two dishes from around me, I touch the one I want more; the
 * winner meets the next one, and after seven touches one is left: where to eat, with the way there and a
 * message to the shop. « Choisis pour nous » draws one at once. The old questions stay behind « Par critères ».
 */
export default function EatScreen() {
  const router = useRouter();
  const userId = useUserId();
  const contact = useContactSeller();
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  const categories = useCategories().data;
  const ids = useMemo(() => (categories ? quickCategoryIds('eat', categories) : []), [categories]);

  // what is cooked around me: the first page of each kind (snacks, restaurants, caterers)
  const dishes = useQuery({
    queryKey: ['eat', ids, placeKey(place), radiusKm],
    queryFn: async () => (await Promise.all(ids.map((categoryId) => searchPosts({ ...emptyFilters, categoryId, nearbyOnly: true }, place, radiusKm, 0)))).flatMap((page) => page.items),
    enabled: !!userId && ids.length > 0,
    staleTime: 60_000,
  });

  // A round is drawn from a seed, and the duel is the choices replayed on it: nothing drawn is kept in state.
  const [seed] = useState(() => Date.now() % 100000);
  const [round, setRound] = useState(0);
  const [picks, setPicks] = useState<(0 | 1)[]>([]);
  const [lucky, setLucky] = useState<string | null>(null);
  const [criteria, setCriteria] = useState(false);
  // a dish to eat now has a photo and a price: what is sold on quote (a room to hire, a buffet to order) is left out
  const eatable = useMemo(() => (dishes.data ?? []).filter((d) => d.price_mode === 'fixed' && d.media.length > 0), [dishes.data]);
  const contenders = useMemo(() => pickContenders(eatable, ROUND, seededRandom(seed + round)), [eatable, seed, round]);
  const duel = useMemo(() => {
    let state = startDuel(contenders);
    for (const side of picks) if (state) state = choose(state, side);
    return state;
  }, [contenders, picks]);

  const luckyDish = lucky ? contenders.find((c) => c.id === lucky) : undefined;
  const winner = luckyDish ?? duel?.winner ?? null;
  const runnerUp = luckyDish ? null : (duel?.runnerUp ?? null);
  const replay = () => {
    setRound((r) => r + 1);
    setPicks([]);
    setLucky(null);
  };
  const drawOne = () => {
    const drawn = contenders[Math.floor(Math.random() * contenders.length)];
    if (drawn) setLucky(drawn.id);
  };
  // the way there: only a shop that receives its clients has an address to go to
  const shop = useShopBySlug(winner?.shop_slug).data;
  const address = shop?.pickup && shop.address ? shop.address : null;
  const openPost = (id: string) => router.push({ pathname: '/post/[id]', params: { id } });

  const header = <ScreenHeader title={fr.eat.title} right={<PlaceChip />} />;

  if (dishes.isPending || !categories) {
    return (
      <Screen scroll={false}>
        {header}
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      </Screen>
    );
  }

  if (!duel) {
    return (
      <Screen scroll={false}>
        {header}
        <EmptyState
          icon={<MapPin color={colors.primary} size={28} />}
          title={dishes.isError ? fr.errors.network : fr.eat.empty.title}
          description={dishes.isError ? undefined : fr.eat.empty.body}
          actionLabel={dishes.isError ? fr.common.retry : undefined}
          onAction={dishes.isError ? () => void dishes.refetch() : undefined}
        />
      </Screen>
    );
  }

  if (winner) {
    const uri = mediaCover(winner.media[0], 1080);
    const mine = winner.author_id === userId;
    return (
      <Screen scroll={false}>
        {header}
        <Animated.View key={winner.id} entering={FadeInDown.duration(260)} style={styles.flex} testID="eat-result">
          <Pressable accessibilityRole="button" accessibilityLabel={winner.title} onPress={() => openPost(winner.id)} style={[styles.dish, styles.flex]} testID="eat-winner">
            {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
            <LinearGradient pointerEvents="none" colors={gradients.reelBottom} style={styles.dishFade} />
            <View style={styles.verdict}>
              <Text variant="label" style={styles.verdictText}>
                {luckyDish ? fr.eat.luckyResult : duel.total === 0 ? fr.eat.onlyOne : fr.eat.result}
              </Text>
            </View>
            <View style={styles.dishText}>
              <Text variant="h2" numberOfLines={2} style={styles.onPhoto} testID="eat-winner-title">
                {winner.title}
              </Text>
              <Text variant="caption" numberOfLines={1} style={styles.onPhotoQuiet}>
                <Text variant="caption" style={styles.dishPrice}>
                  {formatPrice(winner.price_cents, winner.price_mode)}
                </Text>
                {`  ·  ${where(winner)}`}
              </Text>
            </View>
          </Pressable>
          {runnerUp ? (
            <Pressable accessibilityRole="button" onPress={() => openPost(runnerUp.id)} hitSlop={6} style={styles.otherwise} testID="eat-runner-up">
              <Text variant="caption" tone="secondary" numberOfLines={1}>
                {fr.eat.otherwise(runnerUp.title, runnerUp.shop_name)}
              </Text>
            </Pressable>
          ) : null}
          <View style={styles.actions}>
            {address ? (
              <PillButton
                label={fr.eat.go}
                variant="accent"
                size="lg"
                fullWidth
                icon={<MapPin color={colors.textOnAccent} size={18} />}
                onPress={() => void Linking.openURL(mapLink(address, winner.city_name)).catch(() => {})}
                testID="eat-go"
              />
            ) : null}
            {mine ? null : (
              <PillButton
                label={fr.feed.reel.askShop}
                variant={address ? 'secondary' : 'accent'}
                size="lg"
                fullWidth
                icon={<MessageCircle color={address ? colors.text : colors.textOnAccent} size={18} />}
                onPress={() => void contact.open({ shopId: winner.shop_id, postId: winner.id, ask: true })}
                testID="eat-write"
              />
            )}
            <PillButton label={fr.eat.replay} variant="ghost" icon={<Repeat color={colors.text} size={16} />} onPress={replay} testID="eat-replay" />
          </View>
        </Animated.View>
      </Screen>
    );
  }

  const [top, bottom] = duel.pair!;
  return (
    <Screen scroll={false}>
      {header}
      <View style={styles.prompt}>
        <Text variant="bodyStrong" style={styles.flex}>
          {fr.eat.prompt}
        </Text>
        <Text variant="caption" tone="secondary" testID="eat-progress">
          {fr.eat.progress(duel.played + 1, duel.total)}
        </Text>
      </View>
      <View style={styles.arena} testID="eat-duel">
        <DishCard item={top} onPress={() => setPicks((p) => [...p, 0])} testID="eat-top" />
        <View pointerEvents="none" style={styles.versus}>
          <Text variant="label" style={styles.versusText}>
            {fr.eat.versus}
          </Text>
        </View>
        <DishCard item={bottom} onPress={() => setPicks((p) => [...p, 1])} testID="eat-bottom" />
      </View>
      <View style={styles.foot}>
        <PillButton label={fr.eat.lucky} variant="secondary" icon={<Sparkles color={colors.text} size={16} />} onPress={drawOne} style={styles.flex} testID="eat-lucky" />
        <PillButton label={fr.eat.criteria} variant="ghost" onPress={() => setCriteria(true)} testID="eat-criteria" />
      </View>
      <Sheet visible={criteria} onClose={() => setCriteria(false)} title={fr.eat.title}>
        {criteria ? <QuickQuestions quick="eat" onDone={() => setCriteria(false)} /> : null}
      </Sheet>
    </Screen>
  );
}

const VERSUS = 40;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { marginTop: spacing.xxxl },
  prompt: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md, marginBottom: spacing.md },
  arena: { flex: 1, gap: spacing.sm },
  dish: { flex: 1, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.tile, justifyContent: 'flex-end' },
  dishFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '60%' },
  dishText: { padding: spacing.lg, gap: 2 },
  onPhoto: { color: colors.textOnPrimary },
  onPhotoQuiet: { color: colors.onInkStrong },
  dishPrice: { fontFamily: fonts.bodyBold, color: colors.textOnPrimary },
  // « ou », on the seam between the two dishes
  versus: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -VERSUS / 2,
    width: VERSUS,
    height: VERSUS,
    borderRadius: VERSUS / 2,
    backgroundColor: colors.highlight,
    borderWidth: 3,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  versusText: { fontFamily: fonts.bodyBold, ...fontScale.s13, color: colors.text },
  foot: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md },
  // the result
  verdict: { position: 'absolute', top: spacing.lg, left: spacing.lg, height: 30, paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: colors.highlight, justifyContent: 'center' },
  verdictText: { fontFamily: fonts.bodyBold, color: colors.text },
  otherwise: { minHeight: 32, justifyContent: 'center', marginTop: spacing.sm },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
