import { useQuery } from '@tanstack/react-query';
import { LocateFixed, MapPin, Search, X } from '@/ui/icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { type CityLite, nearestCity, searchCities } from '@/features/account/api';
import { fr } from '@/i18n/fr';
import { requestPosition } from '@/lib/geo';
import { queryKeys } from '@/lib/queryClient';
import { colors, radius, sizes, spacing } from '@/theme/theme';
import { Halos, IconButton, Text, TextField } from '@/ui';

export interface CityPickerProps {
  label: string;
  value: CityLite | null;
  onChange: (city: CityLite) => void;
  error?: string | null;
}

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

export function formatCity(city: CityLite): string {
  return `${city.name} (${city.department})`;
}

/** Field that opens a full-screen search over the 35 000 French communes. */
export function CityPicker({ label, value, onChange, error }: CityPickerProps) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const term = useDebounced(query.trim(), 250);
  const enabled = open && term.length >= 2;
  const results = useQuery({ queryKey: queryKeys.citySearch(term), queryFn: () => searchCities(term), enabled, staleTime: 5 * 60_000 });
  const rows = enabled ? (results.data ?? []) : [];
  // Paris, Lyon, Marseille: the commune is followed by its arrondissements.
  const withDistricts = new Set(rows.map((c) => c.parent_id).filter((id) => id !== null));
  const [locating, setLocating] = useState(false);
  const [positionError, setPositionError] = useState<string | null>(null);

  const pick = (city: CityLite) => {
    onChange(city);
    setOpen(false);
    setQuery('');
    setPositionError(null);
  };
  // One tap instead of typing: the phone gives the position, the server the nearest place.
  const locateMe = async () => {
    if (locating) return;
    setLocating(true);
    setPositionError(null);
    try {
      const coords = await requestPosition({ fresh: true });
      const city = coords ? await nearestCity(coords) : null;
      if (city) pick(city);
      else setPositionError(coords ? fr.cityPicker.positionNotFound : fr.cityPicker.positionDenied);
    } catch {
      setPositionError(fr.errors.network);
    } finally {
      setLocating(false);
    }
  };

  return (
    <View style={styles.root}>
      <Text variant="label" tone="secondary" style={styles.label}>
        {label}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}${value ? `, ${formatCity(value)}` : ''}`} onPress={() => setOpen(true)} style={[styles.box, !!error && styles.boxError]} testID="city-field">
        <MapPin color={colors.primary} size={18} />
        <Text variant="bodyStrong" tone={value ? 'default' : 'muted'} style={styles.flex}>
          {value ? formatCity(value) : fr.profileSetup.cityPlaceholder}
        </Text>
      </Pressable>
      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : null}

      <Modal visible={open} animationType={Platform.OS === 'web' ? 'none' : 'slide'} onRequestClose={() => setOpen(false)} presentationStyle="pageSheet">
        <View style={[styles.modal, { paddingTop: insets.top + spacing.lg }]}>
          <Halos />
          <View style={styles.modalHeader}>
            <Text variant="h2" style={styles.flex}>
              {fr.cityPicker.title}
            </Text>
            <IconButton label={fr.common.close} icon={<X color={colors.primary} size={20} />} onPress={() => setOpen(false)} />
          </View>
          <TextField
            label={fr.cityPicker.title}
            value={query}
            onChangeText={setQuery}
            placeholder={fr.cityPicker.placeholder}
            autoFocus={Platform.OS !== 'web'}
            autoCorrect={false}
            returnKeyType="search"
            left={<Search color={colors.muted} size={18} />}
            right={results.isFetching ? <ActivityIndicator color={colors.primary} /> : null}
            testID="city-search"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={fr.cityPicker.useMyPosition}
            onPress={() => void locateMe()}
            style={({ pressed }) => [styles.position, pressed && styles.itemPressed]}
            testID="city-use-position"
          >
            <LocateFixed color={colors.primary} size={18} />
            <View style={styles.flex}>
              <Text variant="bodyStrong">{fr.cityPicker.useMyPosition}</Text>
              <Text variant="caption" tone={positionError ? 'danger' : 'secondary'} accessibilityLiveRegion="polite" testID="city-position-hint">
                {positionError ?? fr.cityPicker.positionHint}
              </Text>
            </View>
            {locating ? <ActivityIndicator color={colors.primary} /> : null}
          </Pressable>
          <FlatList
            data={rows}
            keyExtractor={(c) => String(c.id)}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl, paddingTop: spacing.md }}
            ListEmptyComponent={
              <Text tone="secondary" align="center" style={styles.empty}>
                {results.isError ? fr.errors.network : enabled && results.isSuccess ? fr.cityPicker.empty : fr.cityPicker.hint}
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => pick(item)}
                style={({ pressed }) => [styles.item, item.parent_id !== null && styles.district, pressed && styles.itemPressed]}
                testID={`city-result-${item.id}`}
              >
                <MapPin color={item.parent_id !== null ? colors.muted : colors.primary} size={18} />
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{item.name}</Text>
                  <Text variant="caption" tone="secondary">
                    {withDistricts.has(item.id)
                      ? fr.cityPicker.wholeCity
                      : item.parent_id !== null
                        ? `${fr.cityPicker.district} · ${item.postal_codes.join(', ')}`
                        : item.postal_codes.slice(0, 3).join(', ') || item.department}
                  </Text>
                </View>
                <Text variant="caption" tone="secondary">
                  {item.department}
                </Text>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  label: { paddingHorizontal: 4 },
  flex: { flex: 1 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.glassOpaque,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  boxError: { borderColor: colors.danger },
  modal: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.screen },
  modalHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  empty: { marginTop: spacing.xxl },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.touchMin + 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  district: { paddingLeft: spacing.lg },
  position: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: sizes.touchMin + 12, marginTop: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.soft },
  itemPressed: { opacity: 0.6 },
});
