import { StyleSheet, View } from 'react-native';

import { fr } from '@/i18n/fr';
import { DELIVERY_NOTE_MAX, DELIVERY_RADII, type DeliveryDraft, hasHandover } from '@/lib/delivery';
import { colors, radius, spacing } from '@/theme/theme';
import { Chip, Text, TextField, Toggle } from '@/ui';

function Row({ title, hint, value, onChange, testID, children }: { title: string; hint: string; value: boolean; onChange: (v: boolean) => void; testID: string; children?: React.ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <View style={styles.flex}>
          <Text variant="bodyStrong">{title}</Text>
          <Text variant="caption" tone="secondary">
            {hint}
          </Text>
        </View>
        <Toggle accessibilityLabel={title} value={value} onValueChange={onChange} testID={testID} />
      </View>
      {children}
    </View>
  );
}

/** How the shop hands over its orders: collected on the spot, brought within a radius, sent by parcel. At least one. */
export function DeliveryFields({ value, onChange }: { value: DeliveryDraft; onChange: (next: DeliveryDraft) => void }) {
  const patch = (p: Partial<DeliveryDraft>) => onChange({ ...value, ...p });
  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text variant="h3">{fr.delivery.title}</Text>
        <Text variant="caption" tone="secondary">
          {fr.delivery.hint}
        </Text>
      </View>
      <View style={styles.card}>
        <Row title={fr.delivery.pickup} hint={fr.delivery.pickupHint} value={value.pickup} onChange={(pickup) => patch({ pickup })} testID="delivery-pickup" />
        <View style={styles.divider} />
        <Row title={fr.delivery.local} hint={fr.delivery.localHint} value={value.local} onChange={(local) => patch({ local })} testID="delivery-local">
          {value.local ? (
            <View style={styles.chips}>
              {DELIVERY_RADII.map((km) => (
                <Chip key={km} label={fr.delivery.km(km)} selected={value.km === km} onPress={() => patch({ km })} testID={`delivery-km-${km}`} />
              ))}
            </View>
          ) : null}
        </Row>
        <View style={styles.divider} />
        <Row title={fr.delivery.ships} hint={fr.delivery.shipsHint} value={value.ships} onChange={(ships) => patch({ ships })} testID="delivery-ships" />
      </View>
      {hasHandover(value) ? null : (
        <Text variant="caption" tone="danger" accessibilityLiveRegion="polite" testID="delivery-error">
          {fr.delivery.needOne}
        </Text>
      )}
      {value.local || value.ships ? (
        <TextField
          label={fr.delivery.note}
          optional={fr.common.optional}
          value={value.note}
          onChangeText={(note) => patch({ note })}
          placeholder={fr.delivery.notePlaceholder}
          maxLength={DELIVERY_NOTE_MAX}
          testID="delivery-note"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md, marginTop: spacing.sm },
  head: { gap: 2 },
  flex: { flex: 1 },
  card: { borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: spacing.lg },
  row: { paddingVertical: spacing.md, gap: spacing.md },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
