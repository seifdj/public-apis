import { useRouter } from 'expo-router';
import { Ban, Bell, Bookmark, Inbox, MapPin, Store } from '@/ui/icons';
import { StyleSheet, View } from 'react-native';

import { AccountMenu } from '@/features/account/AccountMenu';
import { formatCity } from '@/features/account/CityPicker';
import { useCity, useMyProfile } from '@/features/account/hooks';
import { ModeSwitchCard } from '@/features/account/ModeSwitchCard';
import { SuspensionBanner } from '@/features/moderation/SuspensionBanner';
import { useNotifications } from '@/features/notifications/hooks';
import { fr } from '@/i18n/fr';
import { colors, sizes, spacing, tints } from '@/theme/theme';
import { Avatar, CutShape, GlassCard, ListRow, PillButton, Screen, Text } from '@/ui';

/** Searcher profile: identity, the way back to the seller space (or "Ouvre ta boutique" without a shop), notifications, alerts, account settings. */
export default function ProfileScreen() {
  const router = useRouter();
  const unreadNotifications = (useNotifications().data ?? []).filter((n) => !n.read_at).length;
  const profile = useMyProfile().data;
  const city = useCity(profile?.city_id).data;
  if (!profile) return <Screen withTabBar>{null}</Screen>;

  return (
    <Screen withTabBar>
      <Text variant="h1">{fr.nav.profile}</Text>

      <GlassCard size="xl" style={styles.block}>
        <View style={styles.identity}>
          <Avatar name={profile.display_name} uri={profile.avatar_url} size={sizes.avatarLg} />
          <View style={styles.flex}>
            <Text variant="h2" numberOfLines={1}>
              {profile.display_name}
            </Text>
            <Text tone="secondary">@{profile.username}</Text>
            {city ? (
              <View style={styles.city}>
                <MapPin color={colors.textSecondary} size={14} />
                <Text variant="caption" tone="secondary">
                  {formatCity(city)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </GlassCard>

      <SuspensionBanner style={styles.block} />

      {profile.role === 'seller' ? (
        <View style={styles.block}>
          <ModeSwitchCard current="client" />
        </View>
      ) : (
        <GlassCard style={styles.block}>
          <View style={styles.shopRow}>
            <View style={styles.shopIcon}>
              <CutShape color={tints[0]} cut="sm" />
              <Store color={colors.accentText} size={24} />
            </View>
            <View style={styles.flex}>
              <Text variant="h3">{fr.profile.openShopTitle}</Text>
              <Text variant="caption" tone="secondary">
                {fr.profile.openShopBody}
              </Text>
            </View>
          </View>
          <PillButton label={fr.nav.openShop} variant="accent" fullWidth onPress={() => router.push('/open-shop')} style={styles.shopCta} testID="open-shop" />
        </GlassCard>
      )}

      <GlassCard style={styles.block} padding={16}>
        <ListRow first icon={<Bookmark color={colors.primary} size={20} />} label={fr.nav.favorites} onPress={() => router.push('/favorites')} />
        <ListRow icon={<Inbox color={colors.primary} size={20} />} label={fr.notifications.title} value={unreadNotifications > 0 ? String(unreadNotifications) : undefined} onPress={() => router.push('/notifications')} />
        <ListRow icon={<Bell color={colors.primary} size={20} />} label={fr.alerts.title} onPress={() => router.push('/alerts')} />
        <ListRow icon={<Ban color={colors.primary} size={20} />} label={fr.library.blocked} onPress={() => router.push('/blocked')} />
      </GlassCard>

      <View style={styles.block}>
        <AccountMenu profile={profile} />
      </View>
      <Text variant="caption" tone="muted" align="center" style={styles.block}>
        {fr.profile.memberSince(new Date(profile.created_at).getFullYear())}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: spacing.lg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  flex: { flex: 1 },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  shopIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shopCta: { marginTop: spacing.lg },
});
