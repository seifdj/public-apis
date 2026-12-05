import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { colors, shadows, spacing } from '@/theme/theme';
import { Text, type TextProps } from '@/ui/Text';

export interface PriceTagProps extends Omit<TextProps, 'children'> {
  priceCents: number | null;
  mode?: 'fixed' | 'on_quote';
}

const whole = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
const withCents = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 3500 -> "35 €", 3990 -> "39,90 €" (never "39,9 €"). */
export function formatPrice(priceCents: number | null, mode: 'fixed' | 'on_quote' = 'fixed'): string {
  if (mode === 'on_quote' || priceCents === null) return fr.price.onQuote;
  if (priceCents === 0) return fr.price.free;
  return (priceCents % 100 === 0 ? whole : withCents).format(priceCents / 100);
}

/** Price in bold ink. On a detail page the caller wraps it in the lime highlight. */
export function PriceTag({ priceCents, mode = 'fixed', ...rest }: PriceTagProps) {
  return (
    <Text variant="price" {...rest}>
      {formatPrice(priceCents, mode)}
    </Text>
  );
}

export interface PriceOnPhotoProps {
  /** The formatted price (`formatPrice`). */
  label: string;
  /** sm: a tile of a grid; md: a card of the feed; lg: a detail page. */
  size?: 'sm' | 'md' | 'lg';
  /** Raises the tag above something at the bottom of the photo (video controls, sound button). */
  lift?: number;
  testID?: string;
}

const onPhoto = {
  sm: { inset: 8, font: 15, line: 20, padH: 8, radius: 8 },
  md: { inset: 12, font: 20, line: 26, padH: 12, radius: 10 },
  lg: { inset: spacing.screen, font: 24, line: 32, padH: spacing.md, radius: 10 },
} as const;

/** The price on a photo, bottom right, in the lime highlight. Place it inside the photo box (position relative). */
export function PriceOnPhoto({ label, size = 'md', lift = 0, testID }: PriceOnPhotoProps) {
  const o = onPhoto[size];
  return (
    <View pointerEvents="none" style={[styles.onPhoto, { right: o.inset, bottom: o.inset + lift, paddingHorizontal: o.padH, borderRadius: o.radius }]} testID={testID}>
      <Text variant="price" style={{ fontSize: o.font, lineHeight: o.line }}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  onPhoto: { position: 'absolute', paddingVertical: 2, backgroundColor: colors.highlight, ...shadows.button },
});
