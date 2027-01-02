import React, { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { supabase } from '../../core/supabaseClient';
import { ci } from '../shared/ci';

export const CONSENT_VERSION = 'popia-child-2027-01';

export const PlayerConsentCard: React.FC<{ playerId: string; playerName: string }> = ({ playerId, playerName }) => {
  const [status, setStatus] = useState<'loading' | 'needed' | 'given' | 'clear'>('loading');
  const [birth, setBirth] = useState('');
  const [note, setNote] = useState<string | null>(null);

  const load = async (): Promise<void> => {
    const [player, consent] = await Promise.all([
      supabase.from('players').select('date_of_birth').eq('id', playerId).maybeSingle(),
      supabase.from('player_consents').select('id').eq('player_id', playerId).is('withdrawn_at', null).maybeSingle(),
    ]);
    const dob = player.data && typeof player.data === 'object' && 'date_of_birth' in player.data
      ? String((player.data as { date_of_birth: string | null }).date_of_birth ?? '')
      : '';
    if (dob) setBirth(dob);
    const under13 = !dob || dob > new Date(Date.now() - 13 * 365.25 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    if (consent.data) setStatus('given');
    else if (under13) setStatus('needed');
    else setStatus('clear');
  };

  useEffect(() => {
    void load();
  }, [playerId]);

  if (status === 'loading' || status === 'clear') return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Parent approval for {playerName}</Text>
      {status === 'given' ? (
        <>
          <Text style={styles.body}>You approved this player login. You can withdraw that approval. The login then stops, and you can ask for the account to be deleted.</Text>
          <Pressable
            style={styles.button}
            onPress={() => {
              void supabase.rpc('withdraw_player_consent', { p_player: playerId }).then(result => {
                setNote(result.error ? result.error.message : 'Approval withdrawn. The player login is off. You can delete the account from Settings if you want the data removed.');
                void load();
              });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Withdraw approval for ${playerName}`}
          >
            <Text style={styles.buttonLabel}>Withdraw approval</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.body}>
            {playerName} is under 13, or the date of birth is not on file. A player login can store the child's name, squad, photo, ratings and match time. The manager, coaches, you, and the child can see that record. You can withdraw approval later, and you can ask for the data to be deleted.
          </Text>
          <TextInput
            style={styles.input}
            value={birth}
            onChangeText={setBirth}
            placeholder="Date of birth, YYYY-MM-DD"
            placeholderTextColor={ci.color.disabledText}
            accessibilityLabel={`Date of birth for ${playerName}`}
          />
          <Pressable
            style={styles.button}
            onPress={() => {
              if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) {
                setNote('Enter the date of birth as year, month and day.');
                return;
              }
              void supabase.rpc('give_player_consent', { p_player: playerId, p_version: CONSENT_VERSION, p_date_of_birth: birth }).then(result => {
                setNote(result.error ? result.error.message : 'Approval saved. The player login can be used.');
                void load();
              });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Approve player login for ${playerName}`}
          >
            <Text style={styles.buttonLabel}>I approve this player login</Text>
          </Pressable>
        </>
      )}
      {note ? <Text style={styles.body}>{note}</Text> : null}
    </View>
  );
};

const styles = {
  card: { backgroundColor: ci.color.surface, borderRadius: ci.radius.card, padding: 14, gap: 8 },
  title: { color: ci.color.text, fontSize: 16, fontWeight: '800' as const },
  body: { color: ci.color.muted, fontSize: 14, lineHeight: 20 },
  input: { minHeight: 44, borderRadius: ci.radius.control, borderWidth: 1, borderColor: ci.color.borderInput, color: ci.color.text, paddingHorizontal: 12 },
  button: { minHeight: 44, borderRadius: ci.radius.control, backgroundColor: ci.color.primary, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 12 },
  buttonLabel: { color: ci.color.onPrimary, fontSize: 15, fontWeight: '800' as const },
};
