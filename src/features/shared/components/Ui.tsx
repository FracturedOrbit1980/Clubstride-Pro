import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { ci } from '../ci';
import { pressStyle } from '../press';

export const ScreenTitle: React.FC<{ title: string; meta?: string }> = ({ title, meta }) => (
  <View style={styles.titleBlock}>
    <Text style={styles.title} maxFontSizeMultiplier={ci.fontCap}>{title}</Text>
    {meta ? <Text style={styles.meta} maxFontSizeMultiplier={ci.fontCap}>{meta}</Text> : null}
  </View>
);

export const EmptyState: React.FC<{ title: string; body: string }> = ({ title, body }) => (
  <View style={styles.card} accessibilityRole="summary">
    <Text style={styles.heading} maxFontSizeMultiplier={ci.fontCap}>{title}</Text>
    <Text style={styles.meta} maxFontSizeMultiplier={ci.fontCap}>{body}</Text>
  </View>
);

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <View style={styles.card}>
    <Text style={styles.error} maxFontSizeMultiplier={ci.fontCap}>{message}</Text>
    {onRetry ? (
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel="Try again"
        style={state => pressStyle(styles.secondary, state)}
      >
        <Text style={styles.secondaryLabel} maxFontSizeMultiplier={ci.fontCap}>Try again</Text>
      </Pressable>
    ) : null}
  </View>
);

export const Skeleton: React.FC<{ label: string }> = ({ label }) => (
  <View style={styles.skeleton} accessibilityLabel={label} accessibilityRole="progressbar">
    <View style={styles.boneWide} />
    <View style={styles.bone} />
    <View style={styles.boneShort} />
    <ActivityIndicator color={ci.color.primary} />
  </View>
);

export const PrimaryButton: React.FC<{ label: string; onPress: () => void; disabled?: boolean }> = ({ label, onPress, disabled }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={label}
    style={state => pressStyle([styles.primary, disabled && styles.disabled], state)}
  >
    <Text style={styles.primaryLabel} maxFontSizeMultiplier={ci.fontCap}>{label}</Text>
  </Pressable>
);

const styles = {
  titleBlock: { gap: 2 },
  title: { color: ci.color.text, fontSize: ci.type.title, fontWeight: '800' as const },
  heading: { color: ci.color.text, fontSize: ci.type.heading, fontWeight: '800' as const },
  meta: { color: ci.color.muted, fontSize: ci.type.meta, lineHeight: 19 },
  error: { color: ci.color.danger, fontSize: ci.type.meta, lineHeight: 19 },
  card: { padding: ci.space.lg, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: ci.space.sm, ...ci.elevation.card },
  primary: { minHeight: 48, borderRadius: ci.radius.control, backgroundColor: ci.color.primary, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 14 },
  primaryLabel: { color: ci.color.onPrimary, fontSize: ci.type.body, fontWeight: '800' as const },
  secondary: { minHeight: 44, alignSelf: 'flex-start' as const, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, justifyContent: 'center' as const, paddingHorizontal: 12 },
  secondaryLabel: { color: ci.color.primary, fontSize: 14, fontWeight: '700' as const },
  disabled: { opacity: 0.5 },
  skeleton: { gap: 8, padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface },
  boneWide: { height: 16, borderRadius: 8, backgroundColor: ci.color.raised, width: '72%' as const },
  bone: { height: 12, borderRadius: 8, backgroundColor: ci.color.raised, width: '54%' as const },
  boneShort: { height: 12, borderRadius: 8, backgroundColor: ci.color.raised, width: '36%' as const },
};
