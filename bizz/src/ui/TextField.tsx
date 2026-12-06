import { type ComponentRef, type ReactNode, type Ref, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { colors, fonts, fontScale, radius, sizes, spacing } from '@/theme/theme';
import { Text } from '@/ui/Text';

export interface TextFieldProps extends TextInputProps {
  label: string;
  /** Shown under the field. `error` wins over `hint`. */
  hint?: string;
  error?: string | null;
  success?: string | null;
  left?: ReactNode;
  right?: ReactNode;
  optional?: string;
  /** Hides the visible label (search bars); the label stays as the accessible name. */
  hideLabel?: boolean;
  /** Multiline only: the field grows with its text, up to this height, then scrolls. */
  autoGrowMax?: number;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function TextField({ label, hint, error, success, left, right, optional, hideLabel = false, autoGrowMax, style, onFocus, onBlur, onContentSizeChange, multiline, ref, ...rest }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [contentHeight, setContentHeight] = useState(0);
  const autoGrow = !!multiline && !!autoGrowMax;
  // native: the height follows onContentSizeChange. Web only reports it while typing, not when the value is set
  // by code: the textarea is measured after each render instead.
  const grow = autoGrow && Platform.OS !== 'web' ? { height: Math.min(Math.max(contentHeight, MULTILINE_MIN), autoGrowMax ?? 0) } : null;
  const inner = useRef<ComponentRef<typeof TextInput> | null>(null);
  const setRef = useCallback(
    (node: ComponentRef<typeof TextInput> | null) => {
      inner.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) (ref as { current: ComponentRef<typeof TextInput> | null }).current = node;
    },
    [ref],
  );
  const value = rest.value;
  useLayoutEffect(() => {
    if (!autoGrow || Platform.OS !== 'web') return;
    const node = inner.current as unknown as HTMLTextAreaElement | null;
    if (!node?.style) return;
    node.style.height = '0px';
    node.style.height = `${Math.min(Math.max(node.scrollHeight, MULTILINE_MIN), autoGrowMax ?? 0)}px`;
  }, [autoGrow, autoGrowMax, value]);
  const message = error ?? success ?? hint;
  return (
    <View style={styles.root}>
      {hideLabel ? null : (
        <View style={styles.labelRow}>
          <Text variant="label" tone="secondary">
            {label}
          </Text>
          {optional ? (
            <Text variant="label" tone="muted">
              {optional}
            </Text>
          ) : null}
        </View>
      )}
      <View style={[styles.box, multiline && styles.boxMultiline, focused && styles.boxFocused, !!error && styles.boxError]}>
        {left}
        <TextInput
          ref={setRef}
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          selectionColor={colors.primary}
          multiline={multiline}
          style={[styles.input, webNoOutline, multiline && styles.inputMultiline, grow, style]}
          onContentSizeChange={(e) => {
            if (autoGrow && Platform.OS !== 'web') setContentHeight(Math.ceil(e.nativeEvent.contentSize.height));
            onContentSizeChange?.(e);
          }}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {right}
      </View>
      {message ? (
        <Text variant="caption" tone={error ? 'danger' : success ? 'success' : 'secondary'} accessibilityLiveRegion={error ? 'polite' : 'none'}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const MULTILINE_MIN = 84;

// The box already shows focus. Browsers draw their own two-tone ring around a focused input, whose white
// inner line hid the top and bottom of the box border: it is switched off on the web.
const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const styles = StyleSheet.create({
  root: { gap: 6 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 2 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
  },
  boxMultiline: { alignItems: 'flex-start', paddingVertical: spacing.md },
  // focus: ink outline and a soft halo around it
  boxFocused: { borderColor: colors.primary, boxShadow: `0px 0px 0px 4px ${colors.focusRing}` },
  boxError: { borderColor: colors.danger },
  // minWidth 0 lets the input shrink beside a suffix; the box already shows focus, so no web outline.
  input: { flex: 1, minWidth: 0, minHeight: sizes.touchMin, fontFamily: fonts.bodyMedium, fontSize: fontScale.s15.fontSize, color: colors.text, paddingVertical: 0, outlineWidth: 0, outlineColor: 'transparent' },
  inputMultiline: { minHeight: MULTILINE_MIN, textAlignVertical: 'top' },
});
