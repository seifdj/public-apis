import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Eye, MapPin, Pencil, Plus } from '@/ui/icons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AccountMenu } from '@/features/account/AccountMenu';
import { formatCity } from '@/features/account/CityPicker';
import { useCity, useMyProfile, useMyShop } from '@/features/account/hooks';
import { ModeSwitchCard } from '@/features/account/ModeSwitchCard';
import { useMyPosts, useShowcaseAllowance } from '@/features/posts/hooks';
import { ReferralCard } from '@/features/referral/ReferralCard';
import { coverUrl } from '@/features/posts/PostTile';
import { fr } from '@/i18n/fr';
import { colors, media, radius, sizes, spacing } from '@/theme/theme';
import { Avatar, Chip, GlassCard, PillButton, Screen, StatusBadge, Text } from '@/ui';

/** Seller "Boutique" tab: shop summary, public page and edit, the showcase (articles added without a publication), then the account settings. */
export default function ShopScreen() {
  const router = useRouter();
  const profile = useMyProfile().data;
  const shop = useMyShop().data;
  const city = useCity(shop?.city_id).data;
  const allowance = useShowcaseAllowance().data;
  const showcase = (useMyPosts().data ?? []).filter((p) => p.is_showcase);
  if (!profile || !shop) return <Screen withTabBar>{null}</Screen>;

  const links = [
    shop.instagram ? `${fr.openShop.instagram} @${shop.instagram}` : null,
    shop.snapchat ? `${fr.openShop.snapchat} @${shop.snapchat}` : null,
    shop.tiktok ? `${fr.openShop.tiktok} @${shop.tiktok}` : null,
    shop.whatsapp ? fr.openShop.whatsapp : null,
  ].filter((l): l is string => l !== null);

  return (
    <Screen withTabBar>
      <Text variant="h1">{fr.nav.shop}</Text>
      <GlassCard size="xl" style={styles.block}>
        <View style={styles.center}>
          <Avatar name={shop.name} uri={shop.avatar_url} size={sizes.avatarLg} />
          <Text variant="h2" align="center">
            {shop.name}
          </Text>
          <Text tone="secondary">@{shop.slug}</Text>
          <View style={styles.row}>
            {shop.is_founder ? <StatusBadge kind="founder" /> : null}
            {city ? (
              <View style={styles.city}>
                <MapPin color={colors.textSecondary} size={14} />
                <Text variant="caption" tone="secondary">
                  {formatCity(city)}
                </Text>
              </View>
            ) : null}
          </View>
          {shop.bio ? (
            <Text align="center" tone="secondary">
              {shop.bio}
            </Text>
          ) : null}
        </View>
        {links.length > 0 ? (
          <View style={styles.links}>
            {links.map((l) => (
              <Chip key={l} label={l} />
            ))}
          </View>
        ) : null}
        <View style={styles.actions}>
          <PillButton
            label={fr.shop.view}
            variant="secondary"
            icon={<Eye color={colors.primary} size={16} />}
            onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: shop.slug } })}
            style={styles.flex}
            testID="shop-view"
          />
          <PillButton label={fr.post.edit} variant="secondary" icon={<Pencil color={colors.primary} size={16} />} onPress={() => router.push('/shop-edit')} style={styles.flex} testID="shop-edit" />
        </View>
      </GlassCard>
      <GlassCard style={styles.block} testID="my-showcase">
        <View style={styles.showcaseHead}>
          <Text variant="h3" style={styles.flex}>
            {fr.showcase.mine}
          </Text>
          {allowance ? (
            <Text variant="caption" tone="secondary" testID="my-showcase-count">
              {fr.showcase.count(allowance.used, allowance.max)}
            </Text>
          ) : null}
        </View>
        <Text variant="caption" tone="secondary">
          {fr.showcase.explain}
        </Text>
        {showcase.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs} style={styles.thumbRow}>
            {showcase.map((post) => {
              const uri = coverUrl(post);
              return (
                <Pressable key={post.id} accessibilityRole="button" accessibilityLabel={post.title} onPress={() => router.push({ pathname: '/post/[id]', params: { id: post.id } })}>
                  {uri ? <Image source={{ uri }} style={styles.thumb} contentFit="cover" transition={150} /> : <View style={styles.thumb} />}
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
        <PillButton
          label={fr.showcase.addShort}
          variant="accent"
          fullWidth
          icon={<Plus color={colors.textOnAccent} size={16} strokeWidth={2.8} />}
          onPress={() => router.push({ pathname: '/publish', params: { to: 'showcase' } })}
          style={styles.showcaseAdd}
          testID="my-showcase-add"
        />
      </GlassCard>
      <View style={styles.block}>
        <ReferralCard />
      </View>
      <View style={styles.block}>
        <ModeSwitchCard current="seller" />
      </View>
      <View style={styles.block}>
        <AccountMenu profile={profile} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: spacing.lg },
  center: { alignItems: 'center', gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginVertical: spacing.xs },
  city: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, marginTop: spacing.lg },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  flex: { flex: 1 },
  showcaseHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.xs },
  thumbRow: { marginTop: spacing.md, flexGrow: 0 },
  thumbs: { gap: spacing.sm },
  thumb: { width: 54, height: 54 / media.aspect, borderRadius: radius.sm + 2, backgroundColor: colors.mutedSoft },
  showcaseAdd: { marginTop: spacing.md },
});
