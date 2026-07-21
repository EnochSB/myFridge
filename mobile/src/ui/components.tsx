import type { PropsWithChildren } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { colors, shadow } from './theme';

interface ButtonProps extends Omit<PressableProps, 'style'> {
  label: string;
  tone?: 'primary' | 'secondary' | 'danger';
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function AppButton({ label, tone = 'primary', compact, disabled, style, ...props }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        compact && styles.compact,
        tone === 'secondary' && styles.secondaryButton,
        tone === 'danger' && styles.dangerButton,
        disabled && styles.disabledButton,
        pressed && !disabled && styles.pressed,
        style,
      ]}
      {...props}
    >
      <Text
        style={[
          styles.buttonText,
          tone === 'secondary' && styles.secondaryText,
          tone === 'danger' && styles.dangerText,
          disabled && styles.disabledText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children }: PropsWithChildren) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 13,
    backgroundColor: colors.primary,
  },
  compact: { minHeight: 42, paddingVertical: 9, borderRadius: 13 },
  secondaryButton: { backgroundColor: colors.primarySoft },
  dangerButton: { backgroundColor: colors.dangerSoft },
  disabledButton: { backgroundColor: '#ECEEEC' },
  pressed: { opacity: 0.76 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  secondaryText: { color: colors.primary },
  dangerText: { color: colors.danger },
  disabledText: { color: colors.disabled },
  card: {
    borderRadius: 22,
    padding: 18,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    ...shadow,
  },
  sectionTitle: { color: colors.ink, fontSize: 20, fontWeight: '800', marginBottom: 12 },
});
