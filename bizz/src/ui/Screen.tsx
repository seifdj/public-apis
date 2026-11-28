import type { PropsWithChildren, ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LinearGradient } from 'expo-linear-gradient';

import { colors, gradients, spacing } from '@/theme/theme';

interface ScreenProps extends PropsWithChildren {
  /** Scrollable content (default) or a fixed container. */
  scroll?: boolean;
  /** The screen sits above the tab bar: no bottom inset, just a little air. */
  withTabBar?: boolean;
  padded?: boolean;
  /** Pinned under the content, above the keyboard (primary action of a form). */
  footer?: ReactNode;
  style?: ViewStyle;
}

/** The first design drew two soft halos behind every screen. A single warm light at the top of the page replaced them; kept so screens need no change. */
export function Halos() {
  return null;
}

export function Screen({ children, scroll = true, withTabBar = false, padded = true, footer, style }: ScreenProps) {
  const insets = useSafeAreaInsets();
  // The tab bar is docked under the screen and already covers the bottom inset.
  const bottomPad = withTabBar ? spacing.xl : footer ? spacing.lg : insets.bottom + spacing.lg;
  const horizontal = padded ? spacing.screen : 0;
  const content: ViewStyle = { paddingTop: insets.top + spacing.lg, paddingBottom: bottomPad, paddingHorizontal: horizontal };
  return (
    <View style={styles.root}>
      <LinearGradient pointerEvents="none" colors={gradients.aura} style={styles.aura} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView style={styles.flex} contentContainerStyle={[styles.grow, content, style]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flex, content, style]}>{children}</View>
        )}
        {footer ? <View style={[styles.footer, { paddingHorizontal: horizontal, paddingBottom: insets.bottom + spacing.md }]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  // a warm light falling from the top of the page, behind the content; it fades to nothing, no edge
  aura: { position: 'absolute', top: 0, left: 0, right: 0, height: 300 },
  grow: { flexGrow: 1 },
  footer: { paddingTop: spacing.md, gap: spacing.sm },
});
