import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text as RNText, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { APP_NAME } from '@/config/brand';
import { fr } from '@/i18n/fr';
import { displayLink } from '@/lib/links';
import { colors, fonts, gradients, media } from '@/theme/theme';
import { CutShape } from '@/ui';
import { BizzMark } from '@/ui/icons';

export const STORY_RATIO = 1 / media.aspect;

export interface StoryCardProps {
  /** Width on screen. Every size inside follows it, so the exported 1080 x 1920 image is identical. */
  width: number;
  title: string;
  price: string;
  shopName: string;
  shopSlug: string;
  city: string | null;
  coverUri: string | null;
  link: string;
}

/**
 * The image shared as a story: the photo full frame, the logo, title, price and shop written on it,
 * and a white ticket with the QR code that opens the post. Designed on a 360 x 640 base: its text
 * sizes scale with the image width (`u`), so they stay outside the app's font scale.
 */
export function StoryCard({ width, title, price, shopName, shopSlug, city, coverUri, link }: StoryCardProps) {
  const u = width / 360;
  return (
    <View style={[styles.root, { width, height: width * STORY_RATIO }]}>
      {coverUri ? <Image source={{ uri: coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
      <LinearGradient pointerEvents="none" colors={gradients.story} locations={[0, 0.22, 0.55, 1]} style={StyleSheet.absoluteFill} />

      {/* a white tile under the logo keeps it in its own colours and readable on any photo */}
      <View style={[styles.logoTile, { top: 40 * u, left: 24 * u, padding: 9 * u, borderRadius: 16 * u }]}>
        <BizzMark size={40 * u} color={colors.text} />
      </View>

      <View style={{ position: 'absolute', left: 24 * u, right: 24 * u, bottom: 40 * u }}>
        <RNText numberOfLines={1} style={[styles.shop, { fontSize: 13 * u, letterSpacing: 1.2 * u }]}>
          {shopName}
          {city ? ` · ${city}` : ''}
        </RNText>
        <RNText numberOfLines={3} style={[styles.title, { fontSize: 26 * u, lineHeight: 31 * u, marginTop: 6 * u }]}>
          {title}
        </RNText>
        <RNText numberOfLines={1} style={[styles.price, { fontSize: 64 * u, lineHeight: 66 * u, marginTop: 8 * u }]}>
          {price}
        </RNText>

        <View style={[styles.ticket, { marginTop: 18 * u, padding: 12 * u, gap: 14 * u }]}>
          <CutShape color={colors.textOnPrimary} cut={22 * u} radius={8 * u} />
          <QRCode value={link} size={84 * u} color={colors.text} backgroundColor={colors.textOnPrimary} ecl="M" />
          <View style={styles.flex}>
            <RNText style={[styles.scan, { fontSize: 19 * u, lineHeight: 21 * u }]}>{fr.story.scan}</RNText>
            <RNText numberOfLines={1} style={[styles.handle, { fontSize: 13 * u, marginTop: 4 * u }]}>
              @{shopSlug} · {APP_NAME}
            </RNText>
            <RNText numberOfLines={1} style={[styles.link, { fontSize: 10 * u, marginTop: 3 * u }]}>
              {displayLink(link)}
            </RNText>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.accent, overflow: 'hidden' },
  flex: { flex: 1 },
  logoTile: { position: 'absolute', backgroundColor: colors.textOnPrimary },
  shop: { fontFamily: fonts.bodyBold, color: colors.onInkStrong },
  title: { fontFamily: fonts.bodySemibold, color: colors.textOnPrimary },
  price: { fontFamily: fonts.titleStrong, color: colors.textOnPrimary },
  ticket: { flexDirection: 'row', alignItems: 'center' },
  scan: { fontFamily: fonts.titleStrong, color: colors.text },
  handle: { fontFamily: fonts.bodySemibold, color: colors.text },
  link: { fontFamily: fonts.bodyMedium, color: colors.textSecondary },
});
