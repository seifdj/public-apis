import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { useInvalidateAccount, useMyShop } from '@/features/account/hooks';
import { updateShop } from '@/features/posts/api';
import { fr } from '@/i18n/fr';
import type { Json, Shop } from '@/lib/database.types';
import { toUserMessage } from '@/lib/errors';
import { type Day, DAYS, draftFromHours, formatDay, formatTime, HALF_HOURS, hoursFromDraft, parisDateIn, parseHours, pauseState } from '@/lib/hours';
import { colors, radius, spacing } from '@/theme/theme';
import { Chip, GlassCard, PillButton, PressableScale, Screen, ScreenHeader, Sheet, Text, Toggle } from '@/ui';

/** « Retour prévu » : no date, a few usual lengths, or the date already saved. */
type Back = 'none' | 'w1' | 'w2' | 'm1' | 'kept';
const BACK_DAYS: Record<Exclude<Back, 'none' | 'kept'>, number> = { w1: 7, w2: 14, m1: 30 };

function TimeButton({ label, time, onPress, testID }: { label: string; time: string; onPress: () => void; testID: string }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${label}, ${formatTime(time)}`} onPress={onPress} haptic="none" pressedScale={0.97} style={styles.time} testID={testID}>
      <Text variant="button">{formatTime(time)}</Text>
    </PressableScale>
  );
}

function HoursForm({ shop }: { shop: Shop }) {
  const router = useRouter();
  const invalidate = useInvalidateAccount();
  const current = pauseState(shop.paused_at, shop.back_on);
  const [paused, setPaused] = useState(current.paused);
  const [back, setBack] = useState<Back>(current.backOn ? 'kept' : 'none');
  const [draft, setDraft] = useState(() => draftFromHours(parseHours(shop.hours)));
  // the time being picked: which day, and whether it is the opening or the closing
  const [picking, setPicking] = useState<{ day: Day; side: 'from' | 'to' } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setDay = (day: Day, patch: Partial<(typeof draft)[Day]>) => setDraft((d) => ({ ...d, [day]: { ...d[day], ...patch } }));
  const firstOpen = DAYS.find((d) => draft[d].open);
  const copyAll = () => {
    if (!firstOpen) return;
    const { from, to } = draft[firstOpen];
    setDraft((d) => Object.fromEntries(DAYS.map((day) => [day, { ...d[day], open: true, from, to }])) as typeof d);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const backOn = !paused || back === 'none' ? null : back === 'kept' ? current.backOn : parisDateIn(BACK_DAYS[back]);
      await updateShop(shop.id, {
        hours: hoursFromDraft(draft) as Json,
        // the day the pause began is kept while it lasts
        paused_at: paused ? (current.paused && shop.paused_at ? shop.paused_at : new Date().toISOString()) : null,
        back_on: backOn,
      });
      await invalidate();
      router.back();
    } catch (e) {
      setError(toUserMessage(e));
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <GlassCard padding={spacing.lg} testID="pause-card">
        <View style={styles.rowHead}>
          <View style={styles.flex}>
            <Text variant="bodyStrong">{fr.hours.pauseTitle}</Text>
            <Text variant="caption" tone="secondary">
              {fr.hours.pauseHint}
            </Text>
          </View>
          <Toggle accessibilityLabel={fr.hours.pauseTitle} value={paused} onValueChange={setPaused} testID="pause-toggle" />
        </View>
        {paused ? (
          <View style={styles.back}>
            <Text variant="label" tone="secondary">
              {fr.hours.back}
            </Text>
            <View style={styles.chips}>
              {current.backOn ? <Chip label={fr.hours.backKept(formatDay(current.backOn))} selected={back === 'kept'} onPress={() => setBack('kept')} testID="pause-back-kept" /> : null}
              {(['none', 'w1', 'w2', 'm1'] as const).map((b) => (
                <Chip key={b} label={fr.hours.backOptions[b]} selected={back === b} onPress={() => setBack(b)} testID={`pause-back-${b}`} />
              ))}
            </View>
          </View>
        ) : null}
      </GlassCard>

      <View style={styles.head}>
        <Text variant="h3">{fr.hours.weekTitle}</Text>
        <Text variant="caption" tone="secondary">
          {fr.hours.weekHint}
        </Text>
      </View>
      <GlassCard padding={spacing.lg} testID="hours-card">
        {DAYS.map((day, i) => (
          <View key={day} style={[styles.day, i > 0 && styles.divider]} testID={`hours-${day}`}>
            <Text variant="bodyStrong" style={styles.dayName}>
              {fr.hours.days[day]}
            </Text>
            {draft[day].open ? (
              <View style={styles.times}>
                <TimeButton label={fr.hours.opens(fr.hours.days[day])} time={draft[day].from} onPress={() => setPicking({ day, side: 'from' })} testID={`hours-${day}-from`} />
                <TimeButton label={fr.hours.closes(fr.hours.days[day])} time={draft[day].to} onPress={() => setPicking({ day, side: 'to' })} testID={`hours-${day}-to`} />
              </View>
            ) : (
              <Text tone="secondary" style={styles.flex}>
                {fr.hours.closed}
              </Text>
            )}
            <Toggle accessibilityLabel={fr.hours.days[day]} value={draft[day].open} onValueChange={(open) => setDay(day, { open })} testID={`hours-${day}-open`} />
          </View>
        ))}
      </GlassCard>
      {firstOpen ? <PillButton label={fr.hours.copyAll} variant="secondary" fullWidth onPress={copyAll} testID="hours-copy" /> : null}

      {error ? (
        <Text variant="caption" tone="danger" align="center" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
      <PillButton label={fr.common.save} variant="accent" size="lg" fullWidth loading={saving} onPress={save} testID="hours-save" />

      <Sheet visible={picking !== null} onClose={() => setPicking(null)} title={picking ? (picking.side === 'from' ? fr.hours.opens : fr.hours.closes)(fr.hours.days[picking.day]) : undefined}>
        {picking ? (
          <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.grid}>
            {HALF_HOURS.map((time) => (
              <Chip
                key={time}
                label={formatTime(time)}
                selected={draft[picking.day][picking.side] === time}
                onPress={() => {
                  setDay(picking.day, { [picking.side]: time });
                  setPicking(null);
                }}
                style={styles.slot}
                testID={`time-${time}`}
              />
            ))}
          </ScrollView>
        ) : null}
      </Sheet>
    </View>
  );
}

/** Horaires et pause : les jours et heures d'ouverture affichés sur la page, et la pause (congés) avec ou sans date de retour. */
export default function ShopHoursScreen() {
  const shop = useMyShop();
  return (
    <Screen>
      <ScreenHeader title={fr.hours.title} />
      {shop.data ? <HoursForm shop={shop.data} /> : <ActivityIndicator color={colors.primary} style={styles.loader} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  form: { gap: spacing.lg },
  flex: { flex: 1 },
  head: { gap: 2, marginTop: spacing.sm },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  back: { marginTop: spacing.lg, gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  day: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  dayName: { width: 84 },
  times: { flex: 1, flexDirection: 'row', gap: spacing.sm },
  time: { minHeight: 40, minWidth: 68, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.soft },
  scroll: { flexGrow: 0, flexShrink: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingVertical: spacing.sm },
  slot: { minWidth: 76, justifyContent: 'center' },
});
