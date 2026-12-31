import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../../core/context/AuthContext';
import { useClubRoster } from '../ClubRosterProvider';
import { ci } from '../ci';
import { isInviteCode } from '../inviteCodes';
import { normaliseShareCode, redeemInvite, savePendingInvite } from '../invites';

export const JoinInviteCard: React.FC<{
  title?: string;
  body?: string;
  signedIn?: boolean;
  onJoined?: () => void;
}> = ({
  title = 'Join with an invite',
  body = 'A manager or linked parent sends an eight-character code. Redeem it here to join as a coach, a parent, or a player.',
  signedIn = false,
  onJoined,
}) => {
  const { refreshProfile } = useAuth();
  const { selectTeam, reload } = useClubRoster();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    if (busy) return;
    const clean = normaliseShareCode(code);
    if (!isInviteCode(clean)) {
      setError('An invite code is eight characters, without I, O, 0 or 1.');
      return;
    }
    setBusy(true);
    setError(null);
    setDone(null);
    if (!signedIn) {
      await savePendingInvite(clean);
      setBusy(false);
      setDone('Code saved. Sign in or create an account and this invite will be applied.');
      return;
    }
    const result = await redeemInvite(clean);
    if (result.error) {
      setBusy(false);
      setError(result.error);
      return;
    }
    await refreshProfile();
    reload();
    if (result.teamId) selectTeam(`club:${result.teamId}`);
    setBusy(false);
    setCode('');
    setDone(result.teamName ? `You joined ${result.teamName}.` : 'Invite accepted.');
    onJoined?.();
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.meta}>{body}</Text>
      <TextInput
        value={code}
        onChangeText={value => {
          setCode(value);
          setError(null);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        placeholder="ABCD2345"
        placeholderTextColor={ci.color.disabledText}
        maxLength={16}
        style={styles.input}
        accessibilityLabel="Invite code"
        onSubmitEditing={() => void submit()}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {done ? <Text style={styles.done}>{done}</Text> : null}
      <Pressable
        onPress={() => void submit()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={signedIn ? 'Redeem this invite code' : 'Save this invite code'}
        style={styles.button}
      >
        <Text style={styles.buttonLabel}>{busy ? 'Checking…' : signedIn ? 'Join with this code' : 'Use this code'}</Text>
      </Pressable>
    </View>
  );
};

const styles = {
  card: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 10 },
  title: { color: ci.color.text, fontSize: 16, fontWeight: '800' as const },
  meta: { color: ci.color.muted, fontSize: 13, lineHeight: 19 },
  input: {
    minHeight: 44,
    borderRadius: ci.radius.control,
    borderWidth: 1,
    borderColor: ci.color.borderInput,
    backgroundColor: ci.color.background,
    color: ci.color.text,
    paddingHorizontal: 12,
    fontSize: 16,
    letterSpacing: 1,
  },
  button: {
    minHeight: 44,
    borderRadius: ci.radius.control,
    backgroundColor: ci.color.primary,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  buttonLabel: { color: ci.color.onPrimary, fontSize: 14, fontWeight: '800' as const },
  error: { color: ci.color.danger, fontSize: 13, lineHeight: 19 },
  done: { color: ci.color.go, fontSize: 13, lineHeight: 19 },
};
