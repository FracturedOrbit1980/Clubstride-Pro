import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ci } from '../ci';
import type { AppMode } from '../appMode';
import { BrandLockup } from './BrandLockup';
import { useAppLayout } from '../layout';

/** Signing in is one door for both products, so it wears the identity this device is set to. */
export const AuthScreen: React.FC<{ children: React.ReactNode; tier?: AppMode | undefined }> = ({ children, tier = 'pro' }) => {
  const layout = useAppLayout();
  return (
    <KeyboardAvoidingView
      style={authStyles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'android' ? 24 : 0}
    >
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={[authStyles.screen, { paddingHorizontal: layout.gutter }]}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
      >
        <View style={[authStyles.authColumn, { maxWidth: layout.desktop ? 480 : layout.tablet ? 520 : '100%' }]}>
          <BrandLockup size={32} tier={tier} />
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

interface AuthFieldProps extends TextInputProps {
  label: string;
}

export const AuthField: React.FC<AuthFieldProps> = ({ label, style, secureTextEntry, ...input }) => {
  const [hidden, setHidden] = useState(true);
  const secret = secureTextEntry === true;
  return (
    <View style={authStyles.field}>
      <Text style={authStyles.label}>{label}</Text>
      <View>
        <TextInput
          {...input}
          secureTextEntry={secret ? hidden : false}
          accessibilityLabel={input.accessibilityLabel ?? label}
          style={[authStyles.input, secret && authStyles.inputSecret, style]}
          placeholderTextColor={ci.color.disabledText}
          selectionColor={ci.color.accent}
        />
        {secret ? (
          <Pressable
            onPress={() => setHidden(current => !current)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? `Show ${label.toLowerCase()}` : `Hide ${label.toLowerCase()}`}
            style={authStyles.reveal}
          >
            <Text style={authStyles.revealLabel}>{hidden ? 'Show' : 'Hide'}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
};

interface ButtonProps {
  label: string;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}

export const PrimaryButton: React.FC<ButtonProps> = ({ label, onPress, busy = false, disabled = false }) => {
  const blocked = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={blocked}
      aria-busy={busy}
      disabled={blocked}
      onPress={onPress}
      style={({ pressed }) => [
        authStyles.primary,
        blocked && authStyles.primaryBlocked,
        pressed && !blocked && authStyles.primaryPressed,
      ]}
    >
      {busy ? <ActivityIndicator color={ci.color.onPrimary} /> : <Text style={authStyles.primaryLabel}>{label}</Text>}
    </Pressable>
  );
};

export const SecondaryButton: React.FC<ButtonProps> = ({ label, onPress, busy = false, disabled = false }) => {
  const blocked = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={blocked}
      aria-busy={busy}
      disabled={blocked}
      onPress={onPress}
      style={({ pressed }) => [
        authStyles.secondary,
        blocked && authStyles.secondaryBlocked,
        pressed && !blocked && authStyles.secondaryPressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={ci.color.muted} />
      ) : (
        <View style={authStyles.secondaryInner}>
          <View style={authStyles.googleBadge}>
            <Text style={authStyles.googleBadgeLabel}>G</Text>
          </View>
          <Text style={authStyles.secondaryLabel}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
};

export const LinkButton: React.FC<{ label: string; onPress: () => void }> = ({ label, onPress }) => (
  <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8} style={authStyles.linkTap}>
    <Text style={authStyles.link}>{label}</Text>
  </Pressable>
);

export const authStyles = {
  flex: { flex: 1, backgroundColor: ci.color.background },
  screen: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 24,
    paddingVertical: 32,
    backgroundColor: ci.color.background,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  authColumn: { width: '100%', alignSelf: 'center', gap: 12 },
  title: { color: ci.color.text, fontSize: 24, fontWeight: '800' },
  subtitle: { color: ci.color.muted, fontSize: 14, lineHeight: 20, marginBottom: 6 },
  field: { gap: 5 },
  label: { color: ci.color.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  input: {
    borderWidth: 1,
    borderColor: ci.color.borderInput,
    borderRadius: ci.radius.control,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: ci.color.text,
    backgroundColor: ci.color.raised,
    fontSize: 15,
    minHeight: 46,
  },
  inputSecret: { paddingRight: 72 },
  reveal: {
    position: 'absolute',
    right: 4,
    top: 1,
    bottom: 1,
    minWidth: 64,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  revealLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '700' },
  forgot: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingVertical: 2 },
  forgotLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '700' },
  error: { color: ci.color.danger, fontSize: 13, lineHeight: 19 },
  notice: { color: ci.color.warning, fontSize: 13, lineHeight: 19 },
  success: { color: ci.color.go, fontSize: 13, lineHeight: 19 },
  muted: { color: ci.color.muted, fontSize: 13, lineHeight: 19 },
  primary: {
    paddingVertical: 13,
    borderRadius: ci.radius.control,
    backgroundColor: ci.color.primary,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  primaryPressed: { opacity: 0.85 },
  primaryBlocked: { backgroundColor: ci.color.disabledBg },
  primaryLabel: { color: ci.color.onPrimary, fontSize: 15, fontWeight: '800' },
  secondary: {
    paddingVertical: 12,
    borderRadius: ci.radius.control,
    backgroundColor: ci.color.surface,
    borderWidth: 1,
    borderColor: ci.color.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 46,
  },
  secondaryPressed: { backgroundColor: ci.color.raised },
  secondaryBlocked: { opacity: 0.6 },
  secondaryInner: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  googleBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBadgeLabel: { color: '#1a73e8', fontSize: 13, fontWeight: '900' },
  secondaryLabel: { color: ci.color.text, fontSize: 15, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  divider: { flex: 1, height: 1, backgroundColor: ci.color.border },
  dividerText: { color: ci.color.muted, fontSize: 12, fontWeight: '700' },
  linkRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 4 },
  // react-native-web drops hitSlop, so the underline itself has to carry the target.
  linkTap: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { color: ci.color.primary, fontSize: 13, fontWeight: '700', textDecorationLine: 'underline' },
  card: { padding: 16, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 10 },
  cardTitle: { color: ci.color.text, fontSize: 18, fontWeight: '800' },
  back: { alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 10, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, minHeight: 44, minWidth: 44, justifyContent: 'center' },
  backLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '700' },
  center: { alignItems: 'center', gap: 10, paddingVertical: 20 },
} as const;
