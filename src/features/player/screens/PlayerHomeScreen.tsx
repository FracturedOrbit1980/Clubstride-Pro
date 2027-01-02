import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { useAuth } from '../../../core/context/AuthContext';
import { supabase } from '../../../core/supabaseClient';
import { parseAssessmentRow } from '../../coach/player/assessmentSync';
import { PlayerCard } from '../../coach/player/PlayerCard';
import { seasonFromRows } from '../../coach/player/cardStats';
import { sharePlayerCard } from '../../coach/player/shareCard';
import { PlayerMediaPanel } from '../../coach/components/PlayerMediaPanel';
import { readPlayerPhoto, signedMediaUrl } from '../../coach/player/playerMedia';
import { useClubRoster } from '../../shared/ClubRosterProvider';
import { ci } from '../../shared/ci';
import { formatDay } from '../../coach/attendance/week';
import { parseTrainingSettings } from '../../coach/attendance/trainingDays';
import type { Scores } from '../../coach/player/assessment';
import { previewAssessment, previewTrainingSettings } from '../../shared/demo';
import { FamilyFeesCard } from '../../admin/club/FamilyFeesCard';

export const PlayerHomeScreen: React.FC = () => {
  const { user } = useAuth();
  const { membership, previewPlayers, preview, loading: rosterLoading } = useClubRoster();
  const player = previewPlayers[0] ?? null;
  const [scores, setScores] = useState<Scores>({});
  const [season, setSeason] = useState({ appearances: 0, minutes: 0, goals: 0, assists: 0 });
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [fixtures, setFixtures] = useState<{ id: string; label: string }[]>([]);
  const [days, setDays] = useState('No training days set');
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [loginState, setLoginState] = useState<string | null>(null);

  useEffect(() => {
    if (preview || !user) return;
    void supabase.rpc('player_login_state').then(result => {
      if (typeof result.data === 'string') setLoginState(result.data);
    });
  }, [preview, user]);

  useEffect(() => {
    let alive = true;
    const load = async (): Promise<void> => {
      if (rosterLoading) return;
      if (!player || !membership) {
        setLoading(false);
        return;
      }
      setLoading(true);
      if (preview) {
        setScores(previewAssessment(player.id).scores);
        setSeason({ appearances: 2, minutes: 48, goals: 1, assists: 1 });
        setFixtures([{ id: 'demo-fixture', label: 'Sat 3 Jan · Harbour FC' }]);
        const training = previewTrainingSettings().days;
        setDays(training.length ? `Training days: ${training.join(', ')}` : 'No training days set');
        setPending(false);
        setPhotoUrl(null);
        setLoading(false);
        return;
      }
      const [assessment, lineup, events, matches, settings, photo] = await Promise.all([
        supabase.from('player_assessments').select('id, player_id, scores, coach_notes, recorded_at').eq('player_id', player.id).is('deleted_at', null).order('recorded_at', { ascending: false }).limit(1),
        supabase.from('match_players').select('player_id, recorded_seconds').eq('player_id', player.id),
        supabase.from('match_events').select('kind, actor_player_id, deleted_at').eq('actor_player_id', player.id),
        supabase.from('matches').select('id, opponent_name, match_date, status, team_goals, opponent_goals').eq('team_id', membership.teamId).is('deleted_at', null).order('match_date', { ascending: false }),
        supabase.from('team_settings').select('training_days, recorded_at').eq('id', membership.teamId).maybeSingle(),
        readPlayerPhoto(player.id),
      ]);
      if (!alive) return;
      const assessmentRow = Array.isArray(assessment.data) ? assessment.data[0] : assessment.data;
      setScores(parseAssessmentRow(assessmentRow)?.scores ?? {});
      setSeason(seasonFromRows(player.id, lineup.data ?? [], events.data ?? []));
      setFixtures((matches.data ?? []).slice(0, 6).map(row => ({
        id: String(row.id),
        label: `${formatDay(String(row.match_date))} · ${row.opponent_name}${row.status === 'completed' ? ` · ${row.team_goals ?? 0}–${row.opponent_goals ?? 0}` : ''}`,
      })));
      const training = parseTrainingSettings(settings.data).days;
      setDays(training.length ? `Training days: ${training.join(', ')}` : 'No training days set');
      setPending(photo?.status === 'pending');
      setPhotoUrl(photo?.status === 'approved' ? await signedMediaUrl('player-photos', photo.path) : null);
      setLoading(false);
    };
    void load();
    return () => {
      alive = false;
    };
  }, [membership?.teamId, membership?.teamName, player?.id, preview, reloadKey, rosterLoading]);

  if (!user && !preview) {
    return <View style={styles.center}><Text style={styles.meta}>Sign in with your player invite to see your card.</Text></View>;
  }

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      {player ? <FamilyFeesCard squadPlayerIds={[player.id]} /> : null}
      <Text style={styles.title}>My card</Text>
      <Text style={styles.meta}>{membership?.teamName ?? 'Your squad'} · read-only, except your photo</Text>
      {loading || rosterLoading ? <ActivityIndicator color={ci.color.primary} /> : null}
      {loginState === 'waiting' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Waiting for your parent to approve</Text>
          <Text style={styles.meta}>Your parent needs to approve this login before the card opens. Ask them to open Clubstride and approve it.</Text>
        </View>
      ) : null}
      {loginState === 'disabled' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>This player login is off</Text>
          <Text style={styles.meta}>A parent withdrew approval. Ask them if the login should be opened again, or if the account should be deleted.</Text>
        </View>
      ) : null}
      {!loading && !rosterLoading && !player && loginState !== 'waiting' && loginState !== 'disabled' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>No player record is linked yet</Text>
          <Text style={styles.meta}>Ask your manager or parent for a player invite. The code is tied to one squad record.</Text>
        </View>
      ) : null}
      {player && !loading && !rosterLoading ? (
        <>
          <PlayerCard
            name={player.full_name}
            shirtNumber={player.shirt_number}
            position={player.position_tag}
            teamName={membership?.teamName ?? 'Clubstride'}
            scores={scores}
            season={season}
            photoUrl={photoUrl}
            photoPending={pending}
            onShare={() => void sharePlayerCard({
              name: player.full_name,
              shirtNumber: player.shirt_number,
              position: player.position_tag,
              teamName: membership?.teamName ?? 'Clubstride',
              scores,
              season,
              photoUrl,
            })}
          />
          {membership ? (
            <PlayerMediaPanel
              teamId={membership.teamId}
              playerId={player.id}
              playerName={player.full_name}
              canUploadPhoto
              canApprovePhoto={false}
              canRemovePhoto
              canEditOfficialCard={false}
              canViewOfficialCard
              onChanged={() => setReloadKey(key => key + 1)}
            />
          ) : null}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Fixtures</Text>
            {fixtures.length === 0 ? <Text style={styles.meta}>No fixture has been published yet.</Text> : fixtures.map(item => <Text key={item.id} style={styles.meta}>{item.label}</Text>)}
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Squad schedule</Text>
            <Text style={styles.meta}>{days}</Text>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
};

const styles = {
  screen: { padding: 16, gap: 12, backgroundColor: ci.color.background },
  center: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, padding: 24 },
  title: { color: ci.color.text, fontSize: 22, fontWeight: '800' as const },
  meta: { color: ci.color.muted, fontSize: 13, lineHeight: 19 },
  card: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 8 },
  cardTitle: { color: ci.color.text, fontSize: 16, fontWeight: '800' as const },
};
