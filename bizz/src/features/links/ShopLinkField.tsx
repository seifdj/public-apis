import { useState } from 'react';
import { View } from 'react-native';

import type { ShopLinkRow } from '@/features/links/api';
import { LinkStatusLine } from '@/features/links/LinkStatusLine';
import { fr } from '@/i18n/fr';
import { normalizeLink } from '@/lib/shopLink';
import { colors, spacing } from '@/theme/theme';
import { TextField } from '@/ui';
import { Globe } from '@/ui/icons';

/** The error to show for what is typed, or null when it is fine (an empty field is fine). */
export function linkFieldError(value: string): string | null {
  const r = normalizeLink(value);
  if ('url' in r) return null;
  return r.error === 'LINK_TOO_LONG' ? fr.siteLink.tooLong : fr.siteLink.invalid;
}

export interface ShopLinkFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** The link as saved, to show where its check stands (shop edit only). */
  saved?: ShopLinkRow | null;
}

/** Address of the seller's own online shop. Hidden from customers until the server has checked it. */
export function ShopLinkField({ value, onChange, saved }: ShopLinkFieldProps) {
  const [touched, setTouched] = useState(false);
  const error = touched ? linkFieldError(value) : null;
  const typed = normalizeLink(value);
  const unchanged = !!saved && 'url' in typed && typed.url === saved.url;
  return (
    <View style={{ gap: spacing.lg }}>
      <TextField
        label={fr.siteLink.label}
        optional={fr.common.optional}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\s/g, '').slice(0, 300))}
        onBlur={() => setTouched(true)}
        placeholder={fr.siteLink.placeholder}
        hint={fr.siteLink.hint}
        error={error}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        inputMode="url"
        left={<Globe color={colors.muted} size={18} />}
        testID="shop-link-input"
      />
      {unchanged && saved ? <LinkStatusLine link={saved} /> : null}
    </View>
  );
}
