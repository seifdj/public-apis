import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { CategoryIcon } from '@/features/posts/CategoryPicker';
import { useCategories, useSubcategories } from '@/features/posts/hooks';
import { useSearchCount } from '@/features/search/hooks';
import { usePlaceLabel } from '@/features/search/usePlaceLabel';
import { fr } from '@/i18n/fr';
import { type QuickAnswers, type QuickKey, type QuickOption, quickPatch, quickQuestionCount, quickQuestions } from '@/lib/quickSearch';
import { usePlaceStore } from '@/store/place';
import { emptyFilters, type SearchFilters, useSearchStore } from '@/store/search';
import { useSearchHistory } from '@/store/searchHistory';
import { colors, fonts, fontScale, radius, spacing, washes } from '@/theme/theme';
import { PillButton, PressableScale, Sheet, Text, Toggle } from '@/ui';
import { ArrowRight, Zap } from '@/ui/icons';

/** What an answer is called: categories carry their own name, the fixed answers are worded here. */
function optionLabel(option: QuickOption): string {
  if (option.label) return option.label;
  if (option.euros !== undefined) return fr.search.quick.budget(option.euros);
  return fr.search.quick.options[option.key as keyof typeof fr.search.quick.options] ?? option.key;
}

/**
 * « Recherche rapide » on the search home: one big card (« Où manger ? ») and two smaller ones. Each opens a
 * sheet of two or three questions answered with big buttons, then the ordinary results screen.
 */
export function QuickSearch() {
  const [open, setOpen] = useState<QuickKey | null>(null);
  const categories = useCategories().data;
  const subcategories = useSubcategories().data;
  // until both lists are there, the card announces the three questions it normally has
  const eatQuestions = categories && subcategories ? quickQuestionCount('eat', categories, subcategories) : 0;

  return (
    <View testID="quick-search">
      <View style={styles.header}>
        <View style={styles.bolt}>
          <Zap color={colors.text} size={14} fill={colors.text} />
        </View>
        <Text variant="h3" style={styles.flex}>
          {fr.search.quick.title}
        </Text>
        <Text variant="caption" tone="secondary">
          {fr.search.quick.hint}
        </Text>
      </View>

      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${fr.search.quick.cards.eat.title} ${fr.search.quick.cards.eat.sub}`}
        onPress={() => setOpen('eat')}
        pressedScale={0.98}
        style={styles.hero}
        testID="quick-eat"
      >
        <View style={styles.flex}>
          <Text style={styles.heroTitle}>{fr.search.quick.cards.eat.title}</Text>
          <Text variant="caption" style={styles.heroSub}>
            {fr.search.quick.cards.eat.sub}
          </Text>
          <View style={styles.heroPill}>
            <Text variant="button" style={styles.heroPillLabel}>
              {fr.search.quick.questionCount(eatQuestions || 3)}
            </Text>
            <ArrowRight color={colors.textOnAccent} size={16} strokeWidth={2.4} />
          </View>
        </View>
        <View style={styles.heroDiscs}>
          <View style={[styles.heroDisc, styles.heroDiscBack]}>
            <CategoryIcon name="burger" color={colors.text} size={30} />
          </View>
          <View style={[styles.heroDisc, styles.heroDiscFront]}>
            <CategoryIcon name="cutlery" color={colors.text} size={26} />
          </View>
        </View>
      </PressableScale>

      <View style={styles.tiles}>
        {(['sneakers', 'cake'] as const).map((key) => (
          <PressableScale
            key={key}
            accessibilityRole="button"
            accessibilityLabel={`${fr.search.quick.cards[key].title} ${fr.search.quick.cards[key].sub}`}
            onPress={() => setOpen(key)}
            pressedScale={0.97}
            style={[styles.tile, { backgroundColor: key === 'sneakers' ? washes.lilac : washes.peach }]}
            testID={`quick-${key}`}
          >
            <Text style={styles.tileTitle} numberOfLines={1}>
              {fr.search.quick.cards[key].title}
            </Text>
            <Text variant="caption" style={styles.tileSub} numberOfLines={1}>
              {fr.search.quick.cards[key].sub}
            </Text>
          </PressableScale>
        ))}
      </View>

      <Sheet visible={open !== null} onClose={() => setOpen(null)} title={open ? fr.search.quick.cards[open].title : undefined}>
        {open ? <QuickQuestions quick={open} onDone={() => setOpen(null)} /> : null}
      </Sheet>
    </View>
  );
}

/** The questions of one quick search. The button says how many results the answers give, as they change. */
function QuickQuestions({ quick, onDone }: { quick: QuickKey; onDone: () => void }) {
  const router = useRouter();
  const start = useSearchStore((s) => s.start);
  const addRecent = useSearchHistory((s) => s.add);
  const categories = useCategories().data ?? [];
  const subcategories = useSubcategories().data ?? [];
  const radiusKm = usePlaceStore((s) => s.radiusKm);
  const { label: placeLabel } = usePlaceLabel();
  const [answers, setAnswers] = useState<QuickAnswers>({});
  const [nearby, setNearby] = useState(true);
  // off to start with: few shops have given their hours yet, and the filter leaves the others out
  const [openNow, setOpenNow] = useState(false);

  const questions = quickQuestions(quick, categories, subcategories, answers);
  const patch = quickPatch(quick, categories, subcategories, answers);
  const filters: SearchFilters = { ...emptyFilters, ...patch, nearbyOnly: nearby, openNow };
  const count = useSearchCount(filters, patch !== null);

  if (!patch) {
    return (
      <Text tone="secondary" style={styles.unavailable} testID="quick-unavailable">
        {fr.search.quick.unavailable}
      </Text>
    );
  }

  const total = count.data;
  const see = () => {
    addRecent({ query: '', categoryId: patch.categoryId, categoryLabel: categories.find((c) => c.id === patch.categoryId)?.label ?? null });
    start({ ...patch, nearbyOnly: nearby, openNow });
    onDone();
    router.push('/search-results');
  };

  return (
    <>
      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        {questions.map((q) => (
          <View key={q.id} style={styles.question} accessibilityRole="radiogroup" accessibilityLabel={fr.search.quick.questions[q.id]}>
            <Text variant="bodyStrong">{fr.search.quick.questions[q.id]}</Text>
            <View style={styles.options}>
              {q.options.map((option) => {
                const selected = option.key === q.selected;
                return (
                  <PressableScale
                    key={option.key}
                    accessibilityRole="radio"
                    aria-checked={selected}
                    onPress={() => setAnswers((a) => ({ ...a, [q.id]: option.key }))}
                    pressedScale={0.96}
                    style={[styles.option, selected && styles.optionOn]}
                    testID={`quick-${q.id}-${option.key}`}
                  >
                    <Text variant="button" style={styles.optionLabel} numberOfLines={1}>
                      {optionLabel(option)}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
          </View>
        ))}
        <View style={styles.nearby}>
          <Text variant="bodyStrong" style={styles.flex}>
            {fr.search.quick.nearby(placeLabel, radiusKm)}
          </Text>
          <Toggle accessibilityLabel={fr.search.quick.nearby(placeLabel, radiusKm)} value={nearby} onValueChange={setNearby} testID="quick-nearby" />
        </View>
        <View style={[styles.nearby, styles.openNow]}>
          <Text variant="bodyStrong" style={styles.flex}>
            {fr.search.openNow}
          </Text>
          <Toggle accessibilityLabel={fr.search.openNow} value={openNow} onValueChange={setOpenNow} testID="quick-open-now" />
        </View>
      </ScrollView>
      <PillButton
        label={total === undefined ? fr.search.quick.see : total === 0 ? fr.search.quick.none : fr.search.quick.seeCount(total)}
        variant="accent"
        size="lg"
        fullWidth
        disabled={total === 0}
        iconRight={total === 0 ? undefined : <ArrowRight color={colors.textOnAccent} size={20} strokeWidth={2.4} />}
        onPress={see}
        style={styles.go}
        testID="quick-go"
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xxl, marginBottom: 10 },
  bolt: { width: 26, height: 26, borderRadius: radius.pill, backgroundColor: colors.highlight, alignItems: 'center', justifyContent: 'center' },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: 24, backgroundColor: colors.primary },
  heroTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.7, color: colors.textOnPrimary },
  heroSub: { marginTop: 2, color: colors.onInkSecondary },
  heroPill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minHeight: 34, paddingHorizontal: 14, marginTop: spacing.md, borderRadius: radius.pill, backgroundColor: colors.accent },
  heroPillLabel: { ...fontScale.s14, color: colors.textOnAccent },
  heroDiscs: { width: 104, height: 92 },
  heroDisc: { position: 'absolute', borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.primary },
  heroDiscBack: { left: 0, top: 0, width: 68, height: 68, backgroundColor: colors.surface },
  heroDiscFront: { right: 0, bottom: 0, width: 60, height: 60, backgroundColor: colors.highlight },
  tiles: { flexDirection: 'row', gap: 10, marginTop: 10 },
  tile: { flex: 1, padding: 14, borderRadius: 20 },
  tileTitle: { fontFamily: fonts.display, ...fontScale.s16, letterSpacing: -0.3, color: colors.text },
  tileSub: { marginTop: 2, color: colors.text, opacity: 0.72 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  question: { marginTop: spacing.lg, gap: spacing.sm },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // a big target: these are pressed in a hurry, sometimes from the passenger seat
  option: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.soft, borderWidth: 2, borderColor: colors.soft, maxWidth: '100%' },
  optionOn: { backgroundColor: colors.highlight, borderColor: colors.text },
  optionLabel: { ...fontScale.s16, color: colors.text },
  nearby: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xl },
  openNow: { marginTop: spacing.md },
  go: { marginTop: spacing.lg },
  unavailable: { marginVertical: spacing.lg },
});
