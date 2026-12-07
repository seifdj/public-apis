import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { type ComponentRef, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Share, StyleSheet, useWindowDimensions, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { useCity } from '@/features/account/hooks';
import { usePost } from '@/features/posts/hooks';
import { coverUrl } from '@/features/posts/PostTile';
import { STORY_RATIO, StoryCard } from '@/features/story/StoryCard';
import { fr } from '@/i18n/fr';
import { postLink } from '@/lib/links';
import { colors, radius, spacing } from '@/theme/theme';
import { EmptyState, formatPrice, PillButton, Screen, ScreenHeader, Text } from '@/ui';
import { ArrowRight } from '@/ui/icons';

/** The share sheet with an image needs a native app; in a browser only the link can be shared. */
const canShareImage = Platform.OS !== 'web';

/** Story : l'image 1080 x 1920 de la publication (photo, titre, prix, boutique, QR code), à partager ou dont copier le lien. */
export default function StoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width, height } = useWindowDimensions();
  const query = usePost(id);
  const post = query.data;
  const city = useCity(post?.shop?.city_id ?? post?.city_id).data;
  const card = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

  if (query.isPending) {
    return (
      <Screen>
        <ScreenHeader title={fr.story.title} />
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      </Screen>
    );
  }
  if (!post || !post.shop) {
    return (
      <Screen>
        <ScreenHeader title={fr.story.title} />
        <EmptyState title={fr.post.notFound} />
      </Screen>
    );
  }

  const link = postLink(post.id);
  const price = formatPrice(post.price_cents, post.price_mode);
  // as large as the screen allows, keeping room for the header and the buttons
  const previewWidth = Math.round(Math.min(width - spacing.screen * 2, 320, (height - 330) / STORY_RATIO));

  const shareStory = async () => {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile', width: 1080, height: 1920 });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: fr.story.share });
    } catch {
      setNotice({ text: fr.story.failed, error: true });
    } finally {
      setBusy(false);
    }
  };
  const copyLink = async () => {
    await Clipboard.setStringAsync(link);
    setNotice({ text: fr.story.copied, error: false });
  };
  const shareLink = () => void Share.share({ message: `${fr.feed.shareText(post.title, price, post.shop!.slug, fr.common.appName)}\n${link}` }).catch(() => {});

  return (
    <Screen
      footer={
        <>
          {notice ? (
            <Text variant="caption" tone={notice.error ? 'danger' : 'success'} align="center" accessibilityLiveRegion="polite" testID="story-notice">
              {notice.text}
            </Text>
          ) : null}
          {canShareImage ? (
            <PillButton
              label={fr.story.share}
              variant="accent"
              size="lg"
              fullWidth
              loading={busy}
              iconRight={<ArrowRight color={colors.textOnAccent} size={18} strokeWidth={2.6} />}
              onPress={shareStory}
              testID="story-share"
            />
          ) : null}
          <View style={styles.row}>
            <PillButton label={fr.story.copy} variant="secondary" onPress={copyLink} style={styles.flex} testID="story-copy" />
            <PillButton label={fr.story.shareLink} variant="secondary" onPress={shareLink} style={styles.flex} testID="story-link" />
          </View>
        </>
      }
    >
      <ScreenHeader title={fr.story.title} />
      <View ref={card} collapsable={false} style={[styles.card, { width: previewWidth }]} testID="story-card">
        <StoryCard width={previewWidth} title={post.title} price={price} shopName={post.shop.name} shopSlug={post.shop.slug} city={city?.name ?? null} coverUri={coverUrl(post)} link={link} />
      </View>
      <Text variant="caption" tone="secondary" align="center" style={styles.hint}>
        {canShareImage ? fr.story.hint : fr.story.hintWeb}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  flex: { flex: 1 },
  card: { alignSelf: 'center', borderRadius: radius.md, overflow: 'hidden' },
  hint: { marginTop: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
});
