import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { useInvalidateAccount, useMyShop } from '@/features/account/hooks';
import { DeliveryFields } from '@/features/delivery/DeliveryFields';
import { PaymentFields } from '@/features/delivery/PaymentFields';
import { updateShop } from '@/features/posts/api';
import { fr } from '@/i18n/fr';
import type { Shop } from '@/lib/database.types';
import { cleanPaymentMethods, draftFromShop, handoverVoice, hasHandover, toDeliveryPatch } from '@/lib/delivery';
import { toUserMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme/theme';
import { PillButton, Screen, ScreenHeader, Text } from '@/ui';

function DeliveryForm({ shop }: { shop: Shop }) {
  const router = useRouter();
  const invalidate = useInvalidateAccount();
  const [delivery, setDelivery] = useState(() => draftFromShop(shop));
  const [payments, setPayments] = useState(() => cleanPaymentMethods(shop.payment_methods));
  const [address, setAddress] = useState(shop.address ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // an address is optional, but two letters are not one
  const addressBad = delivery.pickup && address.trim().length > 0 && address.trim().length < 3;
  const canSave = hasHandover(delivery) && !addressBad && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      // what the shop is (sur place, à domicile, à distance) follows these choices on the server (0059)
      await updateShop(shop.id, { ...toDeliveryPatch(delivery), payment_methods: payments, address: delivery.pickup ? address.trim() || null : null });
      await invalidate();
      router.back();
    } catch (e) {
      setError(toUserMessage(e));
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      <DeliveryFields value={delivery} onChange={setDelivery} voice={handoverVoice(shop.offer_types)} address={address} onAddress={setAddress} addressError={addressBad ? fr.delivery.addressError : undefined} />
      <PaymentFields value={payments} onChange={setPayments} />
      {error ? (
        <Text variant="caption" tone="danger" align="center">
          {error}
        </Text>
      ) : null}
      <PillButton label={fr.common.save} variant="accent" size="lg" fullWidth loading={saving} disabled={!canSave} onPress={save} testID="delivery-save" />
    </View>
  );
}

/** Remise et paiement : comment les clients reçoivent leurs commandes (retrait, livraison, colis, frais, délai) et les moyens de paiement acceptés. */
export default function ShopDeliveryScreen() {
  const shop = useMyShop();
  return (
    <Screen>
      <ScreenHeader title={shop.data && handoverVoice(shop.data.offer_types) === 'service' ? fr.shop.deliveryService.title : fr.shop.deliveryTitle} />
      {shop.data ? <DeliveryForm shop={shop.data} /> : <ActivityIndicator color={colors.primary} style={styles.loader} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xxxl },
  form: { gap: spacing.lg },
});
