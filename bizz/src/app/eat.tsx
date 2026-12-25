import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { useUserId } from '@/features/auth/AuthProvider';
import { type Dish, fetchDishes } from '@/features/eat/api';
import { CategoryIcon } from '@/features/posts/CategoryPicker';
import { useCategories, useSubcategories } from '@/features/posts/hooks';
import { PostPreviewLink } from '@/features/preview/PreviewLinks';
import { PlaceChip } from '@/features/search/PlaceChip';
import { QuickQuestions } from '@/features/search/QuickSearch';
import { ResultTile } from '@/features/search/ResultTile';
import { fr } from '@/i18n/fr';
import { type Budget, groupByKind, type Hunger, isMeal, matchMood, type MoodDish, type Pace } from '@/lib/mood';
import { placeKey, usePlaceStore } from '@/store/place';
import { colors, fonts, fontScale, radius, spacing, washes } from '@/theme/theme';
import { Chip, EmptyState, PillButton, PressableScale, Screen, ScreenHeader, Sheet, Text } from '@/ui';
import { Cake, Clock, MapPin, Repeat, Sparkles, Wallet, Zap } from '@/ui/icons';

/** The categories one eats from: snacks, restaurants, caterers' dishes, pastries. */
const FAMILIES = ['snack', 'restaurant', 'traiteur', 'food'];

interface Choice<V extends string> {
  value: V;
  wash: string;
  icon: ReactNode;
}
const ICON = 26;
const HUNGERS: Choice<Hunger>[] = [
  { value: 'small', wash: washes.sun, icon: <Cake color={colors.text} size={ICON} /> },
  { value: 'big', wash: washes.peach, icon: <CategoryIcon name="burger" color={colors.text} size={ICON} /> },
];
const PACES: Choice<Pace>[] = [
  { value: 'fast', wash: washes.lime, icon: <Zap color={colors.text} size={ICON} /> },
  { value: 'seated', wash: washes.lilac, icon: <Clock color={colors.text} size={ICON} /> },
];
const BUDGETS: Choice<Budget>[] = [
  { value: 'low', wash: washes.mint, icon: <Wallet color={colors.text} size={ICON} /> },
  { value: 'mid', wash: washes.sky, icon: <Wallet color={colors.text} size={ICON} /> },
  { value: 'any', wash: washes.pink, icon: <Sparkles color={colors.text} size={ICON} /> },
];

/** One question: its answers as large tiles that share the height of the screen; a touch answers and moves on. */
function Question<V extends string>({ id, choices, onAnswer }: { id: 'hunger' | 'pace' | 'budget'; choices: Choice<V>[]; onAnswer: (value: V) => void }) {
  const copy = fr.eat.steps[id] as { question: string } & Record<string, string | { label: string; hint: string }>;
  return (
    <Animated.View key={id} entering={FadeIn.duration(200)} style={styles.flex} testID={`eat-step-${id}`}>
      <Text variant="h1" style={styles.question}>
        {copy.question}
      </Text>
      <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={copy.question}>
        {choices.map((choice) => {
          const text = copy[choice.value] as { label: string; hint: string };
          return (
            <PressableScale
              key={choice.value}
              accessibilityRole="radio"
              accessibilityLabel={`${text.label}, ${text.hint}`}
              onPress={() => onAnswer(choice.value)}
              haptic="light"
              pressedScale={0.97}
              style={[styles.choice, { backgroundColor: choice.wash }]}
              testID={`eat-${id}-${choice.value}`}
            >
              <View style={styles.flex}>
                <Text style={styles.choiceLabel}>{text.label}</Text>
                <Text variant="caption" tone="secondary">
                  {text.hint}
                </Text>
              </View>
              <View style={styles.choiceDisc}>{choice.icon}</View>
            </PressableScale>
          );
        })}
      </View>
    </Animated.View>
  );
}

/**
 * « Où manger ? » (opened from the quick search). Three questions answered with large tiles (how hungry, how
 * fast, how much), then the kinds of food that fit among what is cooked around me, the one most shops make
 * first, with its dishes. The other kinds that fit are one touch away. The old questions stay behind « Par critères ».
 */
export default function EatScreen() {
  const router = useRouter();
  const userId = useUserId();
  const place = usePlaceStore((s) => s.place);
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  const categories = useCategories().data;
  const subcategories = useSubcategories().data;
  const families = useMemo(() => (categories ?? []).filter((c) => FAMILIES.includes(c.slug)), [categories]);
  const ids = useMemo(() => families.map((c) => c.id), [families]);

  const dishes = useQuery({
    queryKey: ['eat', ids, placeKey(place), radiusKm],
    queryFn: () => fetchDishes(ids, place, radiusKm),
    enabled: !!userId && ids.length > 0,
    staleTime: 60_000,
  });

  const [hunger, setHunger] = useState<Hunger | null>(null);
  const [pace, setPace] = useState<Pace | null>(null);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [kind, setKind] = useState<string | null>(null);
  const [criteria, setCriteria] = useState(false);
  const step = hunger === null ? 0 : pace === null ? 1 : budget === null ? 2 : 3;

  // each dish with the two things the questions look at: its category and its kind, by their stable names
  const meals = useMemo(() => {
    const family = new Map(families.map((c) => [c.id, c.slug]));
    const kindOf = new Map((subcategories ?? []).map((s) => [s.id, s.slug]));
    return (dishes.data ?? []).map((d): Dish & MoodDish => ({ ...d, family: family.get(d.category_id) ?? '', kind: d.subcategory_id !== null ? (kindOf.get(d.subcategory_id) ?? null) : null }));
  }, [dishes.data, families, subcategories]);
  const match = useMemo(() => (hunger && pace && budget ? matchMood(meals, { hunger, pace, budget }) : null), [meals, hunger, pace, budget]);
  const groups = useMemo(() => (match ? groupByKind(match.dishes) : []), [match]);
  const group = groups.find((g) => g.key === kind) ?? groups[0];
  const label = (key: string) => subcategories?.find((s) => s.slug === key)?.label ?? families.find((c) => c.slug === key)?.label ?? key;

  const back = () => {
    if (step === 3) setBudget(null);
    else if (step === 2) setPace(null);
    else if (step === 1) setHunger(null);
    else if (router.canGoBack()) router.back();
    else router.replace('/(client)/search');
    setKind(null);
  };
  const again = () => {
    setHunger(null);
    setPace(null);
    setBudget(null);
    setKind(null);
  };
  const header = <ScreenHeader title={fr.eat.title} onBack={back} right={<PlaceChip />} />;

  if (dishes.isPending || !categories || !subcategories) {
    return (
      <Screen scroll={false}>
        {header}
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      </Screen>
    );
  }

  // nothing to eat in this zone at all: no need to ask
  if (dishes.isError || !meals.some(isMeal)) {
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

  if (step < 3) {
    return (
      <Screen scroll={false}>
        {header}
        <View style={styles.bars} accessibilityLabel={fr.eat.progress(step + 1)}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.bar, i <= step && styles.barOn]} />
          ))}
        </View>
        {step === 0 ? (
          <Question id="hunger" choices={HUNGERS} onAnswer={setHunger} />
        ) : step === 1 ? (
          <Question id="pace" choices={PACES} onAnswer={setPace} />
        ) : (
          <Question id="budget" choices={BUDGETS} onAnswer={setBudget} />
        )}
        <PillButton label={fr.eat.criteria} variant="ghost" onPress={() => setCriteria(true)} style={styles.criteria} testID="eat-criteria" />
        <Sheet visible={criteria} onClose={() => setCriteria(false)} title={fr.eat.title}>
          {criteria ? <QuickQuestions quick="eat" onDone={() => setCriteria(false)} /> : null}
        </Sheet>
      </Screen>
    );
  }

  const rows: (Dish & MoodDish)[][] = [];
  for (let i = 0; i < (group?.dishes.length ?? 0); i += 2) rows.push(group!.dishes.slice(i, i + 2));
  return (
    <Screen>
      {header}
      <Animated.View key={group?.key} entering={FadeInDown.duration(240)} testID="eat-result">
        <View style={styles.verdict}>
          <Text variant="label" style={styles.verdictText}>
            {fr.eat.forYou}
          </Text>
        </View>
        <Text variant="h1" testID="eat-kind">
          {group ? label(group.key) : ''}
        </Text>
        <Text variant="caption" tone="secondary" style={styles.count}>
          {fr.eat.addresses(group?.shops ?? 0)}
        </Text>
        {match && match.relaxed !== 'none' ? (
          <Text variant="caption" style={styles.relaxed} testID="eat-relaxed">
            {fr.eat.relaxed[match.relaxed]}
          </Text>
        ) : null}
        {groups.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.kinds} contentContainerStyle={styles.kindsRow} testID="eat-kinds">
            {groups.map((g) => (
              <Chip key={g.key} label={`${label(g.key)} · ${g.shops}`} selected={g.key === group?.key} onPress={() => setKind(g.key)} onBackground testID={`eat-kind-${g.key}`} />
            ))}
          </ScrollView>
        ) : null}
        <View style={styles.grid}>
          {rows.map((row) => (
            <View key={row[0]!.id} style={styles.row}>
              {row.map((dish) => (
                <PostPreviewLink key={dish.id} id={dish.id} title={dish.title}>
                  <ResultTile item={dish} />
                </PostPreviewLink>
              ))}
              {row.length === 1 ? <View style={styles.flex} /> : null}
            </View>
          ))}
        </View>
        <PillButton label={fr.eat.again} variant="ghost" icon={<Repeat color={colors.text} size={16} />} onPress={again} style={styles.again} testID="eat-again" />
      </Animated.View>
    </Screen>
  );
}

const DISC = 56;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  loader: { marginTop: spacing.xxxl },
  // where one is among the three questions
  bars: { flexDirection: 'row', gap: 6, marginBottom: spacing.lg },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.soft },
  barOn: { backgroundColor: colors.text },
  question: { marginBottom: spacing.lg },
  choices: { flex: 1, gap: spacing.md },
  choice: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, borderRadius: 24 },
  choiceLabel: { fontFamily: fonts.display, ...fontScale.s25, letterSpacing: -0.6, color: colors.text },
  choiceDisc: { width: DISC, height: DISC, borderRadius: DISC / 2, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  criteria: { alignSelf: 'center', marginTop: spacing.sm },
  // the answer
  verdict: { alignSelf: 'flex-start', height: 28, paddingHorizontal: spacing.md, borderRadius: radius.pill, backgroundColor: colors.highlight, justifyContent: 'center', marginBottom: spacing.sm },
  verdictText: { fontFamily: fonts.bodyBold, color: colors.text },
  count: { marginTop: 2 },
  relaxed: { marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.noticeSoft, color: colors.noticeText },
  kinds: { marginTop: spacing.lg, marginHorizontal: -spacing.screen },
  kindsRow: { gap: spacing.sm, paddingHorizontal: spacing.screen },
  grid: { gap: spacing.lg, marginTop: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.md },
  again: { alignSelf: 'center', marginTop: spacing.xl },
});
