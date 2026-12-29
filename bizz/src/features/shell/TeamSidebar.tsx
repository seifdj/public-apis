import { type Href, usePathname, useRouter } from 'expo-router';
import type { ComponentType } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useMyProfile } from '@/features/account/hooks';
import { signOut } from '@/features/auth/api';
import { useLinkQueue } from '@/features/links/hooks';
import { useModerationQueue, useReviewQueue } from '@/features/moderation/hooks';
import { fr } from '@/i18n/fr';
import { colors, fonts, fontScale, radius, spacing } from '@/theme/theme';
import { Text, Wordmark } from '@/ui';
import { Ban, Clock, Flag, LayoutDashboard, LayoutGrid, LogOut, Megaphone, ShieldCheck, SlidersHorizontal, User, Users } from '@/ui/icons';

interface Item {
  href: Href;
  /** The start of the addresses that belong to this entry (a page and the screens opened from it). */
  paths: string[];
  label: string;
  Icon: ComponentType<{ color: string; size: number }>;
  badge?: number;
}

function Entry({ item, active, onPress }: { item: Item; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      aria-current={active ? 'page' : undefined}
      onPress={onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.entry, (hovered || pressed) && styles.entryHover, active && styles.entryOn]}
      testID={`side-${item.paths[0]!.slice(1)}`}
    >
      <item.Icon color={active ? colors.text : colors.textSecondary} size={19} />
      <Text style={[styles.entryLabel, active && styles.entryLabelOn]} numberOfLines={1}>
        {item.label}
      </Text>
      {item.badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{item.badge > 99 ? '99+' : item.badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * The menu of the team site, down the left edge of a computer screen: the pages of the administration (for an
 * admin) and of the moderation, the account signed in, and the way out. On a phone the same pages keep their
 * bar at the bottom.
 */
export function TeamSidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const profile = useMyProfile().data;
  // the same total as the « N à traiter » title of the queue
  const waiting = (useModerationQueue().data?.length ?? 0) + (useReviewQueue().data?.length ?? 0) + (useLinkQueue().data?.length ?? 0);

  const admin: Item[] = [
    { href: '/(admin)/overview', paths: ['/overview'], label: fr.team.nav.overview, Icon: LayoutDashboard },
    { href: '/(admin)/users', paths: ['/users', '/admin-user'], label: fr.nav.accounts, Icon: Users },
    { href: '/(admin)/announce', paths: ['/announce'], label: fr.nav.announce, Icon: Megaphone },
    { href: '/(admin)/team', paths: ['/team', '/admin-moderator'], label: fr.team.nav.team, Icon: ShieldCheck },
    { href: '/(admin)/settings', paths: ['/settings'], label: fr.nav.settings, Icon: SlidersHorizontal },
    { href: '/admin-categories', paths: ['/admin-categories'], label: fr.admin.categories, Icon: LayoutGrid },
    { href: '/admin-keywords', paths: ['/admin-keywords'], label: fr.admin.keywords, Icon: Ban },
  ];
  const moderation: Item[] = [
    { href: '/(moderation)/queue', paths: ['/queue', '/moderation-report'], label: fr.team.nav.queue, Icon: Flag, badge: waiting },
    { href: '/(moderation)/history', paths: ['/history'], label: fr.nav.history, Icon: Clock },
    { href: '/(moderation)/accounts', paths: ['/accounts'], label: fr.team.nav.sanctions, Icon: User },
  ];
  const isOn = (item: Item) => item.paths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const group = (title: string, items: Item[]) => (
    <View style={styles.group}>
      <Text style={styles.groupTitle}>{title}</Text>
      {items.map((item) => (
        <Entry key={item.paths[0]} item={item} active={isOn(item)} onPress={() => router.navigate(item.href)} />
      ))}
    </View>
  );

  return (
    <View style={styles.root} accessibilityRole="menu" testID="team-sidebar">
      <Pressable accessibilityRole="link" accessibilityLabel={fr.team.title} onPress={() => router.navigate('/equipe')} style={styles.brand}>
        <Wordmark size={24} />
        <Text style={styles.brandText}>{fr.team.short}</Text>
      </Pressable>
      <ScrollView style={styles.flex} showsVerticalScrollIndicator={false}>
        {profile?.is_admin ? group(fr.team.admin.title, admin) : null}
        {group(fr.team.moderation.title, moderation)}
      </ScrollView>
      <View style={styles.foot}>
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {profile ? `@${profile.username}` : ''}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void signOut()}
          style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.entry, (hovered || pressed) && styles.entryHover]}
          testID="side-signout"
        >
          <LogOut color={colors.textSecondary} size={19} />
          <Text style={styles.entryLabel}>{fr.auth.signOut}</Text>
        </Pressable>
      </View>
    </View>
  );
}

export const SIDEBAR_WIDTH = 248;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  root: { width: SIDEBAR_WIDTH, backgroundColor: colors.surface, borderRightWidth: 1, borderRightColor: colors.hairline, paddingHorizontal: spacing.md, paddingTop: spacing.xl, paddingBottom: spacing.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.sm, marginBottom: spacing.xl },
  brandText: { fontFamily: fonts.display, ...fontScale.s17, letterSpacing: -0.4, color: colors.text },
  group: { marginBottom: spacing.xl, gap: 2 },
  groupTitle: { fontFamily: fonts.bodyBold, ...fontScale.s11, letterSpacing: 0.6, textTransform: 'uppercase', color: colors.mutedText, paddingHorizontal: spacing.sm, marginBottom: spacing.xs },
  entry: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, height: 40, paddingHorizontal: spacing.sm, borderRadius: radius.sm },
  entryHover: { backgroundColor: colors.soft },
  entryOn: { backgroundColor: colors.highlight },
  entryLabel: { flex: 1, fontFamily: fonts.bodySemibold, ...fontScale.s14, color: colors.textSecondary },
  entryLabelOn: { fontFamily: fonts.bodyBold, color: colors.text },
  badge: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.bodyBold, ...fontScale.s11, color: colors.textOnAccent },
  foot: { borderTopWidth: 1, borderTopColor: colors.hairline, paddingTop: spacing.md, gap: spacing.xs, paddingHorizontal: 0 },
});
