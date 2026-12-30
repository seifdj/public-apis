import { usePathname, useSegments } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { TeamSidebar } from '@/features/shell/TeamSidebar';
import { colors, shadows, spacing } from '@/theme/theme';
import { useDesktop } from '@/ui/useDesktop';

/** The app is drawn for a phone: on a computer it keeps a phone's width. */
const PHONE = 460;
/** The team's entrance: a sign-in form in the middle of a sheet. */
const ENTRANCE = 820;
/** The pages of the team spaces: figures and tables use the width, forms and cards stay readable. */
const WIDE = 1180;
const READABLE = 780;
const TEAM_ROUTES = new Set(['(admin)', '(moderation)', 'admin-user', 'admin-categories', 'admin-keywords', 'admin-moderator', 'moderation-report']);
/** One account, one moderator or one report to read: a column, not a table. */
const READABLE_PATHS = ['/admin-user', '/admin-moderator', '/moderation-report'];

/**
 * On a computer screen (web only). The team's spaces become a management site: a menu down the left edge and the
 * page beside it, as wide as its content needs. The rest of the app, drawn for a phone, sits in a centred column
 * instead of being stretched from edge to edge. On a phone, and in the installed app, this changes nothing.
 */
export function WebFrame({ children }: { children: ReactNode }) {
  const desktop = useDesktop();
  const segments = useSegments();
  const pathname = usePathname();
  if (!desktop) return <>{children}</>;

  if (TEAM_ROUTES.has(segments[0] ?? '')) {
    const wide = !READABLE_PATHS.some((p) => pathname.startsWith(p));
    return (
      <View style={styles.site} testID="team-site">
        <TeamSidebar />
        <View style={styles.page}>
          <View style={[styles.sheet, { maxWidth: wide ? WIDE : READABLE }]}>{children}</View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.backdrop}>
      <View style={[styles.frame, { maxWidth: segments[0] === 'equipe' ? ENTRANCE : PHONE }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', backgroundColor: colors.soft },
  frame: { flex: 1, width: '100%', backgroundColor: colors.background, overflow: 'hidden', ...shadows.card },
  site: { flex: 1, flexDirection: 'row', backgroundColor: colors.background },
  page: { flex: 1, paddingHorizontal: spacing.xl },
  sheet: { flex: 1, width: '100%' },
});
