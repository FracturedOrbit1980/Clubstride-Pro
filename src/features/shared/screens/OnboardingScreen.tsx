import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ci } from '../ci';
import { pressStyle } from '../press';
import { BrandLockup } from '../components/BrandLockup';
import { useAppLayout } from '../layout';

const ROLES = [
  { title: 'Coach or manager', body: 'Run the squad, take the register, plan training and record the match.' },
  { title: 'Parent', body: 'See your child’s week, ratings and fixtures, and approve a player photo.' },
  { title: 'Player', body: 'Open your own card, add a photo, and see the squad fixtures.' },
] as const;

export const OnboardingScreen: React.FC<{
  onSample: () => void;
  onSignIn: () => void;
  onDemo: () => void;
}> = ({ onSample, onSignIn, onDemo }) => {
  const layout = useAppLayout();
  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingHorizontal: layout.gutter }]}>
      <View style={[styles.column, { maxWidth: layout.desktop ? 560 : layout.tablet ? 520 : '100%' }]}>
        <BrandLockup size={32} />
        <Text style={styles.title} maxFontSizeMultiplier={ci.fontCap}>Welcome to Clubstride</Text>
        <Text style={styles.meta} maxFontSizeMultiplier={ci.fontCap}>
          One app for the people around a youth squad. Pick how you will use it, then take the first register.
        </Text>
        {ROLES.map(role => (
          <View key={role.title} style={styles.card}>
            <Text style={styles.heading} maxFontSizeMultiplier={ci.fontCap}>{role.title}</Text>
            <Text style={styles.meta} maxFontSizeMultiplier={ci.fontCap}>{role.body}</Text>
          </View>
        ))}
        <Pressable onPress={onDemo} accessibilityRole="button" accessibilityLabel="Try the demo" style={state => pressStyle(styles.primary, state)}>
          <Text style={styles.primaryLabel} maxFontSizeMultiplier={ci.fontCap}>Try the demo</Text>
        </Pressable>
        <Pressable onPress={onSignIn} accessibilityRole="button" accessibilityLabel="Sign in" style={state => pressStyle(styles.secondary, state)}>
          <Text style={styles.secondaryLabel} maxFontSizeMultiplier={ci.fontCap}>Sign in</Text>
        </Pressable>
        <Pressable onPress={onSample} accessibilityRole="button" accessibilityLabel="Look at a sample squad" style={state => pressStyle(styles.secondary, state)}>
          <Text style={styles.secondaryLabel} maxFontSizeMultiplier={ci.fontCap}>Look at a sample squad</Text>
        </Pressable>
        <Text style={styles.meta} maxFontSizeMultiplier={ci.fontCap}>
          A sample squad is only for looking around. Nothing on it is saved to a club.
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = {
  screen: { flexGrow: 1, backgroundColor: ci.color.background, paddingVertical: 24, alignItems: 'center' as const },
  column: { width: '100%' as const, gap: 12 },
  title: { color: ci.color.text, fontSize: 28, fontWeight: '800' as const },
  heading: { color: ci.color.text, fontSize: 17, fontWeight: '800' as const },
  meta: { color: ci.color.muted, fontSize: 14, lineHeight: 20 },
  card: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 6 },
  primary: { minHeight: 48, borderRadius: ci.radius.control, backgroundColor: ci.color.primary, alignItems: 'center' as const, justifyContent: 'center' as const },
  primaryLabel: { color: ci.color.onPrimary, fontSize: 15, fontWeight: '800' as const },
  secondary: { minHeight: 48, borderRadius: ci.radius.control, backgroundColor: ci.color.raised, alignItems: 'center' as const, justifyContent: 'center' as const },
  secondaryLabel: { color: ci.color.primary, fontSize: 15, fontWeight: '800' as const },
};
