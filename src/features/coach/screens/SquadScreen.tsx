import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { mintRowId } from '../../../core/sync';
import { useAuth } from '../../../core/context/AuthContext';
import type { SquadPlayerRow } from '../attendance/squad';
import { ci } from '../../shared/ci';
import { useClubRoster } from '../../shared/ClubRosterProvider';
import { JoinInviteCard } from '../../shared/components/JoinInviteCard';
import { useAppLayout } from '../../shared/layout';

const POSITIONS = ['Goalkeeper', 'Defender', 'Midfielder', 'Forward'] as const;

const playerCount = (count: number): string => (count === 1 ? '1 player' : `${count} players`);

export const SquadScreen: React.FC<{
  onOpenPlayer: (player: SquadPlayerRow) => void;
  selectedId?: string | null;
}> = ({ onOpenPlayer, selectedId = null }) => {
  const layout = useAppLayout();
  const { preview: signedOut, createTeam } = useAuth();
  const { membership, local, previewPlayers: players, warning, loading, teams, selectedTeam, selectTeam, reload, savePlayer, deletePlayer } = useClubRoster();
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [position, setPosition] = useState('Midfielder');
  const [available, setAvailable] = useState(true);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [teamName, setTeamName] = useState('');
  const [founding, setFounding] = useState(false);
  const [foundError, setFoundError] = useState<string | null>(null);
  const canEdit = membership?.role !== 'parent' && !!membership && (!!local || selectedTeam.startsWith('club:'));
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return players;
    return players.filter(player =>
      player.full_name.toLowerCase().includes(needle) ||
      String(player.shirt_number).includes(needle) ||
      (player.position_tag ?? '').toLowerCase().includes(needle),
    );
  }, [players, query]);

  const edit = (player?: SquadPlayerRow): void => {
    setEditing(player?.id ?? 'new');
    setName(player?.full_name ?? '');
    setNumber(player ? String(player.shirt_number) : '');
    setPosition(player?.position_tag ?? 'Midfielder');
    setAvailable(player?.available ?? true);
    setError(null);
    setDeleting(null);
  };
  const save = (): void => {
    try {
      const previous = players.find(player => player.id === editing);
      savePlayer({ id: previous?.id ?? mintRowId(), full_name: name, shirt_number: Number(number), position_tag: position, available });
      setEditing(null);
      setError(null);
    } catch (caught) { setError(caught instanceof Error ? caught.message : String(caught)); }
  };

  const foundSquad = async (): Promise<void> => {
    if (founding) return;
    setFounding(true);
    setFoundError(null);
    const failure = await createTeam(teamName);
    setFounding(false);
    if (failure) setFoundError(failure);
    else setTeamName('');
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={[styles.screen, layout.phone && styles.screenPhone]} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Squad</Text>
        {warning ? (
          <View style={styles.card}>
            <Text style={styles.error}>{warning}</Text>
            <Pressable style={styles.action} onPress={reload} accessibilityRole="button" accessibilityLabel="Try loading the squad again">
              <Text style={styles.actionLabel}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        {membership ? (
          <View style={styles.card}>
            <Text style={styles.label}>Team</Text>
            <Text style={styles.teamName}>{membership.teamName}</Text>
            <Text style={styles.meta}>
              {membership.role === 'manager' ? 'Manager' : membership.role === 'coach' ? 'Coach' : 'Parent'}
              {' · '}
              {playerCount(players.length)}
            </Text>
            <Text style={styles.meta}>The same squad in Lite and Pro. Pro adds coaching tools.</Text>
            {teams.length > 1 ? teams.map(team => (
              <Pressable key={team.id} style={styles.action} onPress={() => selectTeam(team.id)} accessibilityRole="button"
                accessibilityLabel={`${selectedTeam === team.id ? 'Selected: ' : 'Use team: '}${team.name}`}>
                <Text style={styles.actionLabel}>{selectedTeam === team.id ? 'Selected: ' : 'Use team: '}{team.name}</Text>
              </Pressable>
            )) : null}
          </View>
        ) : warning ? null : signedOut ? (
          <Text style={styles.meta}>This account is not on a squad yet.</Text>
        ) : (
          <View style={styles.card}>
            <Text style={styles.teamName}>Found your squad</Text>
            <Text style={styles.meta}>
              This account is not on a team yet. A coach can name a squad and become its manager. A player joins with the invite from a manager or parent.
            </Text>
            <TextInput
              style={styles.input}
              value={teamName}
              onChangeText={setTeamName}
              placeholder="Team name"
              placeholderTextColor={ci.color.disabledText}
              accessibilityLabel="Team name"
              autoCapitalize="words"
              returnKeyType="done"
              onSubmitEditing={() => void foundSquad()}
            />
            {foundError ? <Text style={styles.error}>{foundError}</Text> : null}
            <JoinInviteCard
              signedIn
              title="Join with an invite"
              body="If a manager or parent sent you a coach, parent or player code, enter it here instead of founding a new squad."
            />
            <Pressable
              style={styles.primary}
              onPress={() => void foundSquad()}
              disabled={founding}
              accessibilityRole="button"
              accessibilityLabel="Create this squad"
            >
              {founding ? <ActivityIndicator color={ci.color.onPrimary} /> : <Text style={styles.primaryLabel}>Create squad</Text>}
            </Pressable>
          </View>
        )}
        {loading ? <ActivityIndicator color={ci.color.primary} accessibilityLabel="Loading squad" /> : null}
        {canEdit && editing === null ? (
          <Pressable style={styles.primary} onPress={() => edit()} accessibilityRole="button" accessibilityLabel="Add player">
            <Text style={styles.primaryLabel}>Add player</Text>
          </Pressable>
        ) : null}
        {canEdit && editing !== null ? (
          <View style={styles.card}>
            <Text style={styles.teamName}>{editing === 'new' ? 'Add player' : 'Edit player'}</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Player name"
              placeholderTextColor={ci.color.disabledText}
              accessibilityLabel="Player name"
              autoCapitalize="words"
              returnKeyType="next"
            />
            <TextInput
              style={styles.input}
              value={number}
              onChangeText={setNumber}
              keyboardType="number-pad"
              placeholder="Shirt number, 1 to 99"
              placeholderTextColor={ci.color.disabledText}
              accessibilityLabel="Shirt number"
            />
            <View style={styles.row}>
              {POSITIONS.map(value => (
                <Pressable
                  key={value}
                  style={[styles.chip, position === value && styles.chipOn]}
                  onPress={() => setPosition(value)}
                  accessibilityRole="button"
                  accessibilityLabel={`${value}${position === value ? ', selected' : ''}`}
                >
                  <Text style={[styles.chipLabel, position === value && styles.chipLabelOn]}>{value}</Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              style={[styles.chip, available && styles.chipOn]}
              onPress={() => setAvailable(current => !current)}
              accessibilityRole="button"
              accessibilityLabel={available ? 'Available for selection' : 'Unavailable for selection'}
            >
              <Text style={[styles.chipLabel, available && styles.chipLabelOn]}>{available ? 'Available' : 'Unavailable'}</Text>
            </Pressable>
            <View style={styles.row}>
              <Pressable style={styles.primaryCompact} onPress={save} accessibilityRole="button" accessibilityLabel="Save player">
                <Text style={styles.primaryLabel}>Save player</Text>
              </Pressable>
              <Pressable style={styles.action} onPress={() => setEditing(null)} accessibilityRole="button" accessibilityLabel="Cancel player edit">
                <Text style={styles.actionLabel}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {players.length > 12 ? (
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={setQuery}
            placeholder="Search players"
            placeholderTextColor={ci.color.disabledText}
            accessibilityLabel="Search players"
            autoCorrect={false}
          />
        ) : null}
        {!loading && membership && players.length === 0 && !warning ? (
          <View style={styles.card}>
            <Text style={styles.teamName}>No players yet</Text>
            <Text style={styles.meta}>
              {canEdit ? 'Add the first player to start the register and training week.' : 'This squad has no players you can see yet.'}
            </Text>
          </View>
        ) : null}
        {!loading && membership && players.length > 0 && visible.length === 0 ? (
          <Text style={styles.meta}>No players match that search.</Text>
        ) : null}
        {visible.map(player => (
          <View key={player.id} style={[styles.card, selectedId === player.id && styles.cardOn]}>
            <Pressable onPress={() => onOpenPlayer(player)} accessibilityRole="button" accessibilityLabel={`Open ${player.full_name}'s profile`} style={styles.playerRow}>
              <View style={styles.shirt}><Text style={styles.shirtLabel}>{player.shirt_number}</Text></View>
              <View style={styles.playerText}>
                <Text style={styles.playerName}>{player.full_name}</Text>
                <Text style={styles.meta}>{[player.position_tag, player.available ? null : 'Unavailable'].filter(Boolean).join(' · ') || 'No position set'}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
            {canEdit ? (
              <View style={styles.row}>
                <Pressable style={styles.action} onPress={() => edit(player)} accessibilityRole="button" accessibilityLabel={`Edit ${player.full_name}`}><Text style={styles.actionLabel}>Edit</Text></Pressable>
                <Pressable style={styles.action} onPress={() => setDeleting(player.id)} accessibilityRole="button" accessibilityLabel={`Delete ${player.full_name}`}><Text style={styles.actionLabel}>Delete</Text></Pressable>
                {deleting === player.id ? <>
                  <Pressable style={styles.danger} accessibilityRole="button" accessibilityLabel={`Confirm delete ${player.full_name}`} onPress={() => {
                    try { deletePlayer(player.id); setDeleting(null); setError(null); } catch (caught) { setError(caught instanceof Error ? caught.message : String(caught)); }
                  }}><Text style={styles.dangerLabel}>Confirm delete</Text></Pressable>
                  <Pressable style={styles.action} onPress={() => setDeleting(null)} accessibilityRole="button" accessibilityLabel={`Keep ${player.full_name}`}><Text style={styles.actionLabel}>Keep player</Text></Pressable>
                </> : null}
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = {
  flex: { flex: 1 },
  screen: { padding: 16, gap: 12, backgroundColor: ci.color.background },
  screenPhone: { paddingHorizontal: 12 },
  cardOn: { borderWidth: 1, borderColor: ci.color.accent },
  title: { color: ci.color.text, fontSize: 22, fontWeight: '800' },
  card: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 8 },
  label: { color: ci.color.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  teamName: { color: ci.color.text, fontSize: 17, fontWeight: '800' },
  meta: { color: ci.color.muted, fontSize: 13, lineHeight: 19 },
  error: { color: ci.color.danger, fontSize: 13, lineHeight: 19 },
  action: { marginTop: 4, paddingVertical: 8, paddingHorizontal: 12, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, alignSelf: 'flex-start', minHeight: 44, minWidth: 44, justifyContent: 'center' },
  actionLabel: { color: ci.color.primary, fontSize: 14, fontWeight: '700' },
  primary: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: ci.radius.control, backgroundColor: ci.color.primary, alignItems: 'center', justifyContent: 'center', minHeight: 46 },
  primaryCompact: { marginTop: 4, paddingVertical: 8, paddingHorizontal: 14, borderRadius: ci.radius.chip, backgroundColor: ci.color.primary, minHeight: 44, justifyContent: 'center' },
  primaryLabel: { color: ci.color.onPrimary, fontSize: 15, fontWeight: '800' },
  danger: { marginTop: 4, paddingVertical: 8, paddingHorizontal: 12, borderRadius: ci.radius.chip, backgroundColor: ci.color.danger, minHeight: 44, justifyContent: 'center' },
  dangerLabel: { color: ci.color.onDanger, fontSize: 14, fontWeight: '800' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { marginTop: 4, paddingVertical: 8, paddingHorizontal: 12, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, minHeight: 44, justifyContent: 'center' },
  chipOn: { backgroundColor: ci.color.accent },
  chipLabel: { color: ci.color.primary, fontSize: 14, fontWeight: '700' },
  chipLabelOn: { color: ci.color.onAccent },
  input: {
    borderWidth: 1,
    borderColor: ci.color.borderInput,
    borderRadius: ci.radius.control,
    color: ci.color.text,
    backgroundColor: ci.color.raised,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 46,
    fontSize: 15,
  },
  playerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4, minHeight: 44 },
  chevron: { color: ci.color.muted, fontSize: 20, fontWeight: '700' },
  shirt: { width: 38, height: 38, borderRadius: 19, backgroundColor: ci.color.accent, alignItems: 'center', justifyContent: 'center' },
  shirtLabel: { color: ci.color.onAccent, fontSize: 15, fontWeight: '800' },
  playerText: { flex: 1, gap: 2 },
  playerName: { color: ci.color.text, fontSize: 15, fontWeight: '700' },
} as const;
