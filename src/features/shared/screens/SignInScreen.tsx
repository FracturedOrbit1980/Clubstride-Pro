import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../../../core/context/AuthContext';
import {
  AuthField,
  AuthScreen,
  LinkButton,
  PrimaryButton,
  SecondaryButton,
  authStyles,
} from '../components/AuthUi';
import { PrivacyPolicyLink } from '../components/PrivacyPolicyLink';
import { JoinInviteCard } from '../components/JoinInviteCard';
import type { AppMode } from '../appMode';

interface SignInScreenProps {
  onCreateAccount: () => void;
  onForgotPassword: () => void;
  /** Only passed while signed out, so the preview can be returned to without an account. */
  onBack?: () => void;
  tier?: AppMode | undefined;
}

const emailLooksValid = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export const SignInScreen: React.FC<SignInScreenProps> = ({ onCreateAccount, onForgotPassword, onBack, tier }) => {
  const { signIn, resendConfirmation, signInWithGoogle, googleAvailable, linkError, clearLinkError, startDemo } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'google' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [resendNote, setResendNote] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    if (busy) return;
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Enter your email and password.');
      return;
    }
    if (!emailLooksValid(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy('password');
    setError(null);
    clearLinkError();
    const failure = await signIn(cleanEmail, password);
    setError(failure);
    setUnconfirmed(Boolean(failure && /not been confirmed/i.test(failure)));
    setResendNote(null);
    setBusy(null);
  };

  const google = async (): Promise<void> => {
    if (busy) return;
    setBusy('google');
    setError(null);
    clearLinkError();
    const failure = await signInWithGoogle();
    setError(failure);
    setBusy(null);
  };

  const shownError = error ?? linkError;

  return (
    <AuthScreen tier={tier}>
      <Text style={authStyles.title}>Sign in</Text>
      <Text style={authStyles.subtitle}>Sync your squads, fixtures and attendance.</Text>

      <AuthField
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        autoCorrect={false}
        placeholder="you@club.com"
        returnKeyType="next"
      />
      <AuthField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        placeholder="Your password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Forgot password"
        onPress={onForgotPassword}
        style={authStyles.forgot}
      >
        <Text style={authStyles.forgotLabel}>Forgot password?</Text>
      </Pressable>

      {shownError ? <Text style={authStyles.error}>{shownError}</Text> : null}
      {unconfirmed ? (
        <LinkButton
          label="Didn't get it?"
          onPress={() => {
            void resendConfirmation(email.trim().toLowerCase()).then(failure => {
              setResendNote(failure ?? 'We sent another confirmation email. Open the newest link.');
            });
          }}
        />
      ) : null}
      {resendNote ? <Text style={authStyles.notice}>{resendNote}</Text> : null}

      <PrimaryButton
        label="Sign in"
        onPress={() => void submit()}
        busy={busy === 'password'}
        disabled={busy === 'google'}
      />

      {googleAvailable ? (
        <>
          <View style={authStyles.dividerRow}>
            <View style={authStyles.divider} />
            <Text style={authStyles.dividerText}>or</Text>
            <View style={authStyles.divider} />
          </View>

          <SecondaryButton
            label="Continue with Google"
            onPress={() => void google()}
            busy={busy === 'google'}
            disabled={busy === 'password'}
          />
        </>
      ) : null}

      <JoinInviteCard signedIn={false} />

      <View style={authStyles.linkRow}>
        <Text style={authStyles.muted}>New to Clubstride?</Text>
        <LinkButton label="Create an account" onPress={onCreateAccount} />
      </View>

      {onBack ? (
        <View style={authStyles.linkRow}>
          <LinkButton label="Back to preview" onPress={onBack} />
        </View>
      ) : null}

      <SecondaryButton
        label="Try the demo"
        onPress={() => startDemo('manager')}
      />
      <Text style={authStyles.muted}>
        Demo uses sample data for manager, coach, parent and player. Nothing is saved to a club. Real sign-in stays available when the club database is back.
      </Text>

      <PrivacyPolicyLink />
    </AuthScreen>
  );
};
