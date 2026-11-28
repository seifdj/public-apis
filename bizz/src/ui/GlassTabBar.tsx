import { BlurView } from 'expo-blur';
import type { BottomTabBarProps } from 'expo-router/tabs';
import type { ComponentType } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useUiStore } from '@/store/ui';
import { blur, colors, radius, shadows, sizes, spacing } from '@/theme/theme';
import { CutShape } from '@/ui/CutBox';
import { Plus } from '@/ui/icons';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

export interface TabIconProps {
  color: string;
  size: number;
  strokeWidth?: number;
}

export interface GlassTabBarProps extends BottomTabBarProps {
  /** Route name -> line icon. */
  icons: Record<string, ComponentType<TabIconProps>>;
  /** Optional raised square button in the middle. */
  centerAction?: { label: string; onPress: () => void };
  /** Unread counters per route name. */
  badges?: Record<string, number | undefined>;
}

/**
 * Floating frosted-glass tab bar used by the four navigations. Accepts any number of tabs; when
 * `centerAction` is set, the raised + button (an ink tile with the cut) is inserted in the middle.
 */
export function GlassTabBar({ state, descriptors, emitter, navigateToTab, icons, centerAction, badges }: GlassTabBarProps) {
  const insets = useSafeAreaInsets();
  const glassMode = useUiStore((s) => s.glassMode);
  // Expo Router hides a tab with `href: null`; the option is not in the base type.
  const routes = state.routes.filter((r) => (descriptors[r.key]?.options as { href?: string | null } | undefined)?.href !== null);
  const mid = Math.ceil(routes.length / 2);

  const renderTab = (route: (typeof routes)[number]) => {
    const index = state.routes.findIndex((r) => r.key === route.key);
    const focused = state.index === index;
    const options = descriptors[route.key]?.options;
    const Icon = icons[route.name];
    const label = typeof options?.title === 'string' ? options.title : route.name;
    const badge = badges?.[route.name];
    const color = focused ? colors.text : colors.textSecondary;

    const onPress = () => {
      const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!focused && !event.defaultPrevented) navigateToTab(route.key);
    };

    return (
      <PressableScale
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={options?.tabBarAccessibilityLabel ?? label}
        onPress={onPress}
        onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
        pressedScale={0.88}
        style={styles.tab}
      >
        <View style={styles.iconWrap}>
          {Icon ? <Icon color={color} size={22} strokeWidth={focused ? 2.6 : 2} /> : null}
          {badge ? (
            <View style={styles.badge} accessibilityLabel={`${badge}`}>
              <Text variant="label" style={styles.badgeText}>
                {badge > 99 ? '99+' : badge}
              </Text>
            </View>
          ) : null}
        </View>
        <Text variant="label" style={[styles.label, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
          {label}
        </Text>
        <View style={[styles.marker, focused && styles.markerOn]} />
      </PressableScale>
    );
  };

  return (
    <View pointerEvents="box-none" style={[styles.root, { bottom: insets.bottom + sizes.tabBarBottomGap }]}>
      <View style={[styles.bar, shadows.floating]}>
        <View style={styles.clip}>
          {glassMode === 'blur' ? <BlurView intensity={blur.intensity} tint={blur.tint} blurMethod={Platform.OS === 'android' ? 'dimezisBlurViewSdk31Plus' : undefined} style={StyleSheet.absoluteFill} /> : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: glassMode === 'blur' ? colors.glass : colors.glassOpaque }]} />
          <View style={styles.border} pointerEvents="none" />
          <View style={styles.row}>
            {routes.slice(0, centerAction ? mid : routes.length).map(renderTab)}
            {centerAction ? <View style={styles.centerSpacer} /> : null}
            {centerAction ? routes.slice(mid).map(renderTab) : null}
          </View>
        </View>
      </View>
      {centerAction ? (
        <PressableScale accessibilityRole="button" accessibilityLabel={centerAction.label} haptic="medium" pressedScale={0.9} onPress={centerAction.onPress} style={styles.plus}>
          <CutShape color={colors.primary} cut="md" radius={radius.sm} />
          <Plus color={colors.accent} size={28} strokeWidth={2.8} />
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', left: spacing.md, right: spacing.md, alignItems: 'center' },
  bar: { alignSelf: 'stretch', borderRadius: radius.xl },
  clip: { borderRadius: radius.xl, overflow: 'hidden' },
  border: { ...StyleSheet.absoluteFill, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.glassBorder },
  row: { flexDirection: 'row', alignItems: 'center', height: sizes.tabBarHeight, paddingHorizontal: 4 },
  label: { fontSize: 9.5, lineHeight: 12, letterSpacing: 0.6 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: sizes.touchMin, height: sizes.tabBarHeight },
  iconWrap: { width: 36, height: 26, alignItems: 'center', justifyContent: 'center' },
  marker: { position: 'absolute', bottom: 5, width: 16, height: 3, borderRadius: 2, backgroundColor: 'transparent' },
  markerOn: { backgroundColor: colors.accent },
  centerSpacer: { width: sizes.plusButton + 8 },
  plus: { position: 'absolute', top: (sizes.tabBarHeight - sizes.plusButton) / 2 - 10, width: sizes.plusButton, height: sizes.plusButton, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -5, right: -4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 4, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 10, lineHeight: 12, letterSpacing: 0, color: colors.textOnAccent },
});
