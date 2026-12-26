import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useShopInk } from '@/features/studio/ink';
import { fr } from '@/i18n/fr';
import { DAYS, formatDay, formatTime, openState, parisNow, parseHours, pauseState } from '@/lib/hours';
import { colors, fonts, radius, spacing } from '@/theme/theme';
import { Text } from '@/ui';
import { ChevronDown, Clock } from '@/ui/icons';

/**
 * On a shop page (0061): « En pause jusqu'au 3 janvier », or « Ouvert · ferme à 19 h » / « Fermé · ouvre demain à
 * 9 h » with the week behind a press. Nothing when the shop said neither.
 */
export function ShopOpenLine({ shop }: { shop: { hours: unknown; paused_at: string | null; back_on: string | null } }) {
  const [week, setWeek] = useState(false);
  const ink = useShopInk();
  const pause = pauseState(shop.paused_at, shop.back_on);
  if (pause.paused) {
    return (
      <View style={styles.pause} testID="shop-paused">
        <Text variant="bodyStrong" style={styles.pauseTitle}>
          {pause.backOn ? fr.hours.pausedUntil(formatDay(pause.backOn)) : fr.hours.paused}
        </Text>
        <Text variant="caption" style={styles.pauseBody}>
          {fr.hours.pausedBody}
        </Text>
      </View>
    );
  }
  const hours = parseHours(shop.hours);
  if (!hours) return null;
  const state = openState(hours);
  const time = state.at ? formatTime(state.at) : '';
  const line = state.open
    ? fr.hours.openNow(time)
    : state.when === 'today'
      ? fr.hours.opensToday(time)
      : state.when === 'tomorrow'
        ? fr.hours.opensTomorrow(time)
        : state.when
          ? fr.hours.opensDay(fr.hours.days[state.when], time)
          : fr.hours.closedNow;
  const today = parisNow().day;
  return (
    <View style={styles.root} testID="shop-hours">
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: week }}
        aria-expanded={week}
        accessibilityHint={week ? fr.hours.hideWeek : fr.hours.showWeek}
        onPress={() => setWeek((w) => !w)}
        hitSlop={8}
        style={styles.line}
        testID="shop-hours-line"
      >
        <Clock color={state.open ? ink.success : ink.secondary} size={14} />
        <Text variant="caption" style={[styles.flexShrink, state.open ? styles.open : styles.closed, { color: state.open ? ink.success : ink.text }]}>
          {line}
        </Text>
        <View style={week ? styles.flipped : undefined}>
          <ChevronDown color={ink.secondary} size={14} />
        </View>
      </Pressable>
      {week ? (
        <View style={[styles.week, { backgroundColor: ink.panel }]} testID="shop-hours-week">
          {DAYS.map((day) => (
            <View key={day} style={styles.day}>
              <Text variant="caption" style={[styles.dayName, day === today && styles.today, { color: ink.text }]}>
                {fr.hours.days[day]}
              </Text>
              <Text variant="caption" style={[day === today ? styles.today : undefined, { color: hours[day] ? ink.text : ink.secondary }]}>
                {hours[day] ? fr.hours.range(formatTime(hours[day][0]), formatTime(hours[day][1])) : fr.hours.closed}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { marginTop: spacing.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', minHeight: 28 },
  flexShrink: { flexShrink: 1 },
  open: { color: colors.success, fontFamily: fonts.bodySemibold },
  closed: { color: colors.text },
  flipped: { transform: [{ rotate: '180deg' }] },
  week: { marginTop: spacing.xs, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.primarySoft, gap: 4 },
  day: { flexDirection: 'row', gap: spacing.md },
  dayName: { width: 84 },
  today: { fontFamily: fonts.bodyBold, color: colors.text },
  pause: { marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.noticeSoft, gap: 2 },
  pauseTitle: { color: colors.noticeText },
  pauseBody: { color: colors.noticeText },
});
