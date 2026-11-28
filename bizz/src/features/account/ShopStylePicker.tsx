import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Pressable, StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { colors, radius, type ShopTheme, shopThemes, spacing } from '@/theme/theme';
import { CutShape, PressableScale, Text } from '@/ui';
import { BizzMark, Camera, Check } from '@/ui/icons';

export interface ShopStylePickerProps {
  /** Local file picked by the seller, or the current remote URL. */
  coverUri: string | null;
  onCoverPicked: (localUri: string) => void;
  theme: ShopTheme;
  onTheme: (theme: ShopTheme) => void;
}

/** Cover photo and colour of the shop page, with a live preview of the hero. */
export function ShopStylePicker({ coverUri, onCoverPicked, theme, onTheme }: ShopStylePickerProps) {
  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 9], quality: 0.9 });
    const asset = result.canceled ? null : result.assets[0];
    if (asset) onCoverPicked(asset.uri);
  };
  return (
    <View style={styles.root}>
      <Pressable accessibilityRole="button" accessibilityLabel={coverUri ? fr.shop.coverChange : fr.shop.cover} onPress={pick} style={[styles.cover, { backgroundColor: shopThemes[theme] }]} testID="shop-cover">
        {coverUri ? <Image source={{ uri: coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : <BizzMark color="rgba(10, 10, 10, 0.12)" size={120} style={styles.ghost} />}
        <View style={styles.coverLabel}>
          <CutShape color={colors.surface} cut="sm" />
          <Camera color={colors.text} size={16} />
          <Text variant="button">{coverUri ? fr.shop.coverChange : fr.shop.cover}</Text>
        </View>
      </Pressable>

      <Text variant="label" tone="secondary">
        {fr.shop.theme}
      </Text>
      <View style={styles.swatches} accessibilityRole="radiogroup">
        {(Object.keys(shopThemes) as ShopTheme[]).map((key) => (
          <PressableScale
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ selected: theme === key }}
            accessibilityLabel={fr.shop.themes[key]}
            onPress={() => onTheme(key)}
            pressedScale={0.88}
            style={styles.swatch}
            testID={`shop-theme-${key}`}
          >
            <CutShape color={shopThemes[key]} cut="sm" />
            {theme === key ? <Check color={colors.text} size={20} strokeWidth={3} /> : null}
          </PressableScale>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  cover: { height: 150, borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end', padding: spacing.md },
  ghost: { position: 'absolute', right: 18, top: 14 },
  coverLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 38, paddingLeft: spacing.md, paddingRight: spacing.lg },
  swatches: { flexDirection: 'row', gap: spacing.md },
  swatch: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
