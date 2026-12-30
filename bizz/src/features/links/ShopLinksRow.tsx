import { Linking, StyleSheet, View } from 'react-native';

import { ShopWebsite } from '@/features/links/ShopWebsite';
import { useShopLink } from '@/features/links/hooks';
import { useShopInk } from '@/features/studio/ink';
import { fr } from '@/i18n/fr';
import { colors, radius, spacing } from '@/theme/theme';
import { PressableScale } from '@/ui';
import { Instagram, Snapchat, TikTok, WhatsApp } from '@/ui/icons';

export interface ShopNetworks {
  id: string;
  instagram: string | null;
  snapchat: string | null;
  tiktok: string | null;
  whatsapp: string | null;
}

/** The networks a seller filled in, with the address each one opens. */
export function networkLinks(shop: ShopNetworks) {
  const whatsappDigits = (shop.whatsapp ?? '').replace(/\D/g, '').replace(/^0/, '33');
  return [
    shop.instagram ? { key: 'instagram', label: fr.openShop.instagram, url: `https://instagram.com/${shop.instagram}`, Icon: Instagram } : null,
    shop.tiktok ? { key: 'tiktok', label: fr.openShop.tiktok, url: `https://www.tiktok.com/@${shop.tiktok}`, Icon: TikTok } : null,
    shop.snapchat ? { key: 'snapchat', label: fr.openShop.snapchat, url: `https://www.snapchat.com/add/${shop.snapchat}`, Icon: Snapchat } : null,
    shop.whatsapp ? { key: 'whatsapp', label: fr.openShop.whatsapp, url: `https://wa.me/${whatsappDigits}`, Icon: WhatsApp } : null,
  ].filter((l) => l !== null);
}

/** Shop page, one line under the bio: the online shop in a small pill (once checked), then a round button per network. */
export function ShopLinksRow({ shop, isOwner }: { shop: ShopNetworks; isOwner: boolean }) {
  const site = useShopLink(shop.id).data;
  const networks = networkLinks(shop);
  const ink = useShopInk();
  if (!site && networks.length === 0) return null;
  return (
    <View style={styles.row} testID="shop-links">
      <ShopWebsite shopId={shop.id} isOwner={isOwner} compact />
      {networks.map(({ key, label, url, Icon }) => (
        <PressableScale
          key={key}
          accessibilityRole="link"
          accessibilityLabel={fr.shop.openLink(label)}
          onPress={() => void Linking.openURL(url).catch(() => {})}
          haptic="none"
          pressedScale={0.9}
          hitSlop={3}
          style={[styles.network, { backgroundColor: ink.panel }]}
          testID={`shop-link-${key}`}
        >
          <Icon color={ink.text} size={19} strokeWidth={1.9} />
        </PressableScale>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.lg },
  network: { width: 38, height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
});
