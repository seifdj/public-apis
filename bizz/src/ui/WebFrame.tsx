import { useSegments } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';

import { colors, shadows } from '@/theme/theme';

/** From this width on, the window is a computer's: the app no longer stretches across it. */
const DESKTOP = 720;
/** The app is drawn for a phone: on a computer it keeps a phone's width… */
const PHONE = 460;
/** …except the team's screens (lists of accounts, queues, figures), which get the room of a sheet of paper. */
const TEAM = 820;
const TEAM_ROUTES = new Set(['(admin)', '(moderation)', 'admin-user', 'admin-categories', 'admin-keywords', 'admin-moderator', 'moderation-report', 'equipe']);

/**
 * On a computer screen (web only), the app sits in a centred column on a soft background instead of being
 * stretched from edge to edge. On a phone, and in the installed app, it changes nothing.
 */
export function WebFrame({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const segments = useSegments();
  if (Platform.OS !== 'web' || width < DESKTOP) return <>{children}</>;
  const team = TEAM_ROUTES.has(segments[0] ?? '');
  return (
    <View style={styles.backdrop}>
      <View style={[styles.frame, { maxWidth: team ? TEAM : PHONE }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', backgroundColor: colors.soft },
  frame: { flex: 1, width: '100%', backgroundColor: colors.background, overflow: 'hidden', ...shadows.card },
});
