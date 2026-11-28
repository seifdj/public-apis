import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AccountMenu } from '@/features/account/AccountMenu';
import { formatCity } from '@/features/account/CityPicker';
import { useCity, useMyProfile } from '@/features/account/hooks';
import { ModeSwitchCard } from '@/features/account/ModeSwitchCard';
import { SuspensionBanner } from '@/features/moderation/SuspensionBanner';
import { useNotifications } from '@/features/notifications/hooks';
import { useAlerts } from '@/features/search/hooks';
import { useFollowedShops, useSavedPosts } from '@/features/social/hooks';
import { fr } from '@/i18n/fr';
import { colors, sizes, spacing, tintAt, tints } from '@/theme/theme';
import { Appear, Avatar, CutShape, Ember, GlassCard, ListRow, PillButton, PressableScale, Screen, Text } from '@/ui';
import { Ban, Bell, Bookmark, Heart, type Icon, Inbox, MapPin, Store } from '@/ui/icons';

/** One of the three shortcuts under the header: a number, what it counts, and where it leads. */
function Tile({ index, icon: TileIcon, value, label, onPress, testID }: { index: number; icon: Icon; value: number | undefined; label: string; onPress: () => void; testID: string }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${label}, ${value ?? 0}`} onPress={onPress} pressedScale={0.95} style={styles.tile} testID={testID}>
      <CutShape color={tintAt(index)} cut="md" />
      <TileIcon color={colors.text} size={20} strokeWidth={2.2} />
      <Text variant="h1">{value ?? '–'}</Text>
      <Text variant="label" numberOfLines={1}>
        {label}
      </Text>
    </PressableScale>
  );
}

/** Searcher profile: who I am on an ink header, three shortcuts with their numbers, the way to the seller space (or to opening a shop), then the account. */
export default function ProfileScreen() {
  const router = useRouter();
  const unreadNotifications = (useNotifications().data ?? []).filter((n) => !n.read_at).length;
  const profile = useMyProfile().data;
  const city = useCity(profile?.city_id).data;
  const saved = useSavedPosts().data;
  const followed = useFollowedShops().data;
  const alerts = useAlerts().data;
  if (!profile) return <Screen withTabBar>{null}</Screen>;

  return (
    <Screen withTabBar>
      <Appear>
        <Text variant="h1">{fr.nav.profile}</Text>
        <View style={styles.hero} testID="profile-hero">
          <CutShape color={colors.primary} cut="xl" radius={12} />
          <Ember corner={12} />
          <Avatar name={profile.display_name} uri={profile.avatar_url} size={sizes.avatarLg} />
          <View style={styles.flex}>
            <Text variant="h2" tone="onPrimary" numberOfLines={1}>
              {profile.display_name}
            </Text>
            <Text style={styles.onInk}>@{profile.username}</Text>
            {city ? (
              <View style={styles.city}>
                <MapPin color={colors.accent} size={14} />
                <Text variant="caption" style={styles.onInk}>
                  {formatCity(city)}
                </Text>
              </View>
            ) : null}
            <Text variant="caption" style={styles.since}>
              {fr.profile.memberSince(new Date(profile.created_at).getFullYear())}
            </Text>
          </View>
        </View>
        <View style={styles.tiles}>
          <Tile index={0} icon={Bookmark} value={saved?.length} label={fr.profile.tiles.saved} onPress={() => router.push('/favorites')} testID="profile-saved" />
          <Tile index={2} icon={Heart} value={followed?.length} label={fr.profile.tiles.following} onPress={() => router.push('/favorites')} testID="profile-following" />
          <Tile index={4} icon={Bell} value={alerts?.length} label={fr.profile.tiles.alerts} onPress={() => router.push('/alerts')} testID="profile-alerts" />
        </View>
      </Appear>

      <Appear index={1}>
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
      </Appear>

      <Appear index={2}>
        <GlassCard style={styles.block} padding={16}>
          <ListRow
            first
            icon={<Inbox color={colors.primary} size={20} />}
            label={fr.notifications.title}
            value={unreadNotifications > 0 ? String(unreadNotifications) : undefined}
            onPress={() => router.push('/notifications')}
          />
          <ListRow icon={<Bookmark color={colors.primary} size={20} />} label={fr.nav.favorites} onPress={() => router.push('/favorites')} />
          <ListRow icon={<Ban color={colors.primary} size={20} />} label={fr.library.blocked} onPress={() => router.push('/blocked')} />
        </GlassCard>

        <View style={styles.block}>
          <AccountMenu profile={profile} />
        </View>
      </Appear>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: spacing.lg },
  flex: { flex: 1, minWidth: 0 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, padding: spacing.lg, marginTop: spacing.lg },
  onInk: { color: 'rgba(255, 255, 255, 0.78)' },
  since: { color: 'rgba(255, 255, 255, 0.5)', marginTop: 4 },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  tiles: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  tile: { flex: 1, minWidth: 0, padding: spacing.md, gap: 2 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  shopIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  shopCta: { marginTop: spacing.lg },
});
