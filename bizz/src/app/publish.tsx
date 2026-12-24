import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useCity, useMyProfile, useMyShop, useSmsEnabled } from '@/features/account/hooks';
import { SuspensionBanner, useSuspendedUntil } from '@/features/moderation/SuspensionBanner';
import { useAllowance, useCreatePost, useShowcaseAllowance } from '@/features/posts/hooks';
import { PostForm } from '@/features/posts/PostForm';
import { type PublishMode, PublishModeSwitch } from '@/features/posts/PublishModeSwitch';
import { quotaHeadline, resetCountdown } from '@/features/posts/QuotaCard';
import { fr } from '@/i18n/fr';
import { formTypes } from '@/lib/offer';
import { colors, radius, spacing } from '@/theme/theme';
import { EmptyState, GlassCard, PillButton, Screen, ScreenHeader, Text } from '@/ui';
import { Clock, Smartphone, Store } from '@/ui/icons';

/**
 * 9. Publier : photos, type, titre, prix, ville, catégorie. Two destinations: a publication in the
 * feed (uses the daily quota) or an article added straight to the shop showcase (`?to=showcase`).
 */
export default function PublishScreen() {
  const router = useRouter();
  const { to } = useLocalSearchParams<{ to?: string }>();
  const [mode, setMode] = useState<PublishMode>(to === 'showcase' ? 'showcase' : 'feed');
  const profile = useMyProfile().data;
  const sms = useSmsEnabled();
  const shop = useMyShop().data;
  const shopCity = useCity(shop?.city_id).data;
  const allowance = useAllowance();
  const showcase = useShowcaseAllowance();
  const create = useCreatePost();
  const toShowcase = mode === 'showcase';
  const suspended = useSuspendedUntil() !== null;

  let content;
  if (!profile || !shop || sms === undefined || allowance.isPending || showcase.isPending || (shop.city_id && shopCity === undefined)) {
    content = <ActivityIndicator color={colors.primary} style={styles.loader} />;
  } else if (suspended) {
    // a suspended account cannot publish anywhere; the server refuses it too
    content = <SuspensionBanner />;
  } else if (sms && !profile.phone_verified) {
    // only while SMS are switched on (features.sms); the server checks the same
    content = (
      <GlassCard>
        <EmptyState
          icon={<Smartphone color={colors.primary} size={28} />}
          title={fr.quota.verifyPhoneTitle}
          description={fr.quota.verifyPhoneBody}
          actionLabel={fr.profile.verifyPhone}
          onAction={() => router.push('/verify-phone')}
        />
      </GlassCard>
    );
  } else if (toShowcase && showcase.data && showcase.data.used >= showcase.data.max) {
    content = (
      <GlassCard testID="showcase-full">
        <EmptyState
          icon={<Store color={colors.primary} size={28} />}
          title={fr.showcase.fullTitle}
          description={fr.showcase.fullBody(showcase.data.max)}
          actionLabel={fr.showcase.see}
          onAction={() => router.replace({ pathname: '/shop/[slug]', params: { slug: shop.slug } })}
        />
      </GlassCard>
    );
  } else if (!toShowcase && allowance.data && !allowance.data.canPost) {
    content = (
      <GlassCard testID="quota-exhausted">
        <EmptyState icon={<Clock color={colors.primary} size={28} />} title={fr.quota.exhaustedTitle} description={`${fr.quota.exhaustedBody}\n${resetCountdown(allowance.data.nextReset)}`} />
        <View style={styles.exhaustedActions}>
          <PillButton label={fr.showcase.add} variant="accent" fullWidth onPress={() => setMode('showcase')} testID="quota-to-showcase" />
          <PillButton label={fr.quota.publishMoreSoon} variant="ghost" fullWidth onPress={() => router.replace('/publish-more')} testID="quota-publish-more" />
        </View>
      </GlassCard>
    );
  } else {
    const headline = toShowcase ? (showcase.data ? { title: fr.showcase.placesLeft(showcase.data.max - showcase.data.used), body: fr.showcase.explain } : null) : allowance.data ? quotaHeadline(allowance.data) : null;
    content = (
      <>
        {headline ? (
          <View style={styles.quota} testID={toShowcase ? 'publish-showcase-info' : 'publish-quota'}>
            <Text variant="bodyStrong" tone="primary">
              {headline.title}
            </Text>
            <Text variant="caption" tone="secondary">
              {headline.body}
            </Text>
          </View>
        ) : null}
        <PostForm
          types={formTypes(shop.offer_types)}
          initial={{ images: [], type: formTypes(shop.offer_types)[0] ?? 'object', title: '', priceMode: 'fixed', priceCents: null, city: shopCity ?? null, categoryId: null, description: '', hashtags: [] }}
          submitLabel={toShowcase ? fr.showcase.add : fr.post.publish}
          onSubmit={async (input) => {
            const id = await create.mutateAsync({ ...input, showcase: toShowcase });
            router.replace({ pathname: '/post/[id]', params: { id, published: toShowcase ? 'showcase' : '1' } });
          }}
        />
      </>
    );
  }

  return (
    <Screen>
      <ScreenHeader title={toShowcase ? fr.showcase.newTitle : fr.post.newTitle} />
      {suspended ? null : <PublishModeSwitch mode={mode} onChange={setMode} />}
      {content}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  quota: { backgroundColor: colors.primarySoft, borderRadius: radius.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, marginBottom: spacing.lg, gap: 2 },
  exhaustedActions: { gap: spacing.sm },
});
