import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useAuth } from '../../../core/context/AuthContext';
import { supabase } from '../../../core/supabaseClient';
import type { SquadPlayerRow } from '../../coach/attendance/squad';
import { formatDay } from '../../coach/attendance/week';
import type { PlayerAssessment } from '../../coach/player/assessment';
import { DEMO_ADULTS, DEMO_LINKS, previewAssessment } from '../../shared/demo';
import { useClubRoster } from '../../shared/ClubRosterProvider';
import { ci } from '../../shared/ci';
import { ratedText } from '../../parent/overview';
import { inviteWebLink } from '../../shared/invites';
import { shareText } from '../../shared/shareText';
import { inviteOpen, parseInviteRows, type InviteRole, type TeamInvite } from '../../shared/inviteCodes';
import { pressStyle } from '../../shared/press';
import {
  coachesOn, linksForPlayer, parseAssessmentRows, parseClubAdults, parseGuardianLinks, pendingText, playersWithoutLink,
  roleLabel, type ClubAdult, type GuardianLink,
} from '../clubRecords';

type Section = 'players' | 'families' | 'adults' | 'invites';
type Phase = 'loading' | 'ready';

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'players', label: 'Players' },
  { key: 'families', label: 'Families' },
  { key: 'adults', label: 'Adults' },
  { key: 'invites', label: 'Invites' },
];

const COLUMNS_AT = 800;

export const ClubAdminScreen: React.FC<{
  onOpenPlayer: (player: SquadPlayerRow) => void;
  initialSection?: Section;
}> = ({ onOpenPlayer, initialSection = 'players' }) => {
  const { user, memberships, refreshProfile } = useAuth();
  const { membership, previewPlayers, preview, warning, revision } = useClubRoster();
  const teamId = membership?.teamId ?? null;
  const teamName = membership?.teamName ?? 'Your Club';
  const players = previewPlayers;
  const playersKey = players.map(player => player.id).join(',');
  const otherTeams = memberships.filter(item => item.role === 'manager' && item.teamId !== teamId);

  const [links, setLinks] = useState<GuardianLink[]>([]);
  const [adults, setAdults] = useState<ClubAdult[]>([]);
  const [invites, setInvites] = useState<TeamInvite[]>([]);
  const [ratings, setRatings] = useState<Record<string, PlayerAssessment>>({});
  const [section, setSection] = useState<Section>(initialSection);
  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [inviteRole, setInviteRole] = useState<InviteRole>('coach');
  const [invitePlayers, setInvitePlayers] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<string | null>(null);

  const { width } = useWindowDimensions();
  const columns = width >= COLUMNS_AT;
  const selected = players.find(player => player.id === selectedId) ?? null;

  useEffect(() => {
    let alive = true;
    setLoadError(null);

    if (preview) {
      const seeded: Record<string, PlayerAssessment> = {};
      for (const player of players) seeded[player.id] = previewAssessment(player.id);
      if (!alive) return undefined;
      setLinks(DEMO_LINKS);
      setAdults(DEMO_ADULTS);
      setInvites([{
        id: 'demo-invite-parent',
        teamId: teamId ?? 'preview-team',
        role: 'parent',
        code: 'DEMO2345',
        expiresAt: '2027-01-08T00:00:00.000Z',
        useCount: 0,
        maxUses: 1,
        revokedAt: null,
        playerIds: ['preview-player-1'],
      }]);
      setRatings(seeded);
      setPhase('ready');
      return undefined;
    }

    if (!teamId) {
      setLinks([]);
      setAdults([]);
      setInvites([]);
      setRatings({});
      setPhase('ready');
      return undefined;
    }

    const playerIds = players.map(player => player.id);
    setPhase('loading');
    void (async () => {
      const [membersResult, guardiansResult, assessmentsResult, invitesResult, invitePlayersResult] = await Promise.all([
        supabase.from('team_members').select('user_id, member_role, users(first_name, last_name, email)').eq('team_id', teamId),
        playerIds.length === 0
          ? Promise.resolve({ data: [], error: null })
          : supabase.from('player_guardians').select('id, player_id, user_id, relationship, created_at, users(first_name, last_name, email)').in('player_id', playerIds),
        supabase.from('player_assessments').select('id, player_id, scores, coach_notes, recorded_at').eq('team_id', teamId).is('deleted_at', null),
        supabase.from('team_invites').select('id, team_id, invite_role, code, expires_at, use_count, max_uses, revoked_at').eq('team_id', teamId).order('created_at', { ascending: false }),
        supabase.from('team_invite_players').select('invite_id, player_id'),
      ]);
      if (!alive) return;

      const failures: string[] = [];
      if (membersResult.error) failures.push(`Seats: ${membersResult.error.message}`);
      else {
        const parsed = parseClubAdults(membersResult.data);
        if (parsed.dropped > 0) failures.push(`${parsed.dropped} seat row(s) came back unreadable.`);
        setAdults(parsed.adults);
      }
      if (guardiansResult.error) failures.push(`Family links: ${guardiansResult.error.message}`);
      else {
        const parsed = parseGuardianLinks(guardiansResult.data);
        if (parsed.dropped > 0) failures.push(`${parsed.dropped} link row(s) came back unreadable.`);
        setLinks(parsed.links);
      }
      if (assessmentsResult.error) failures.push(`Ratings: ${assessmentsResult.error.message}`);
      else {
        const parsed = parseAssessmentRows(assessmentsResult.data);
        if (parsed.dropped > 0) failures.push(`${parsed.dropped} rating row(s) came back unreadable.`);
        setRatings(parsed.byPlayer);
      }
      if (invitesResult.error) failures.push(`Invites: ${invitesResult.error.message}`);
      else setInvites(parseInviteRows(invitesResult.data, invitePlayersResult.data));

      setLoadError(failures.length > 0 ? `${failures.join(' ')} Nothing here has been saved on this device.` : null);
      setPhase('ready');
    })();

    return () => {
      alive = false;
    };
  }, [playersKey, preview, revision, reloadKey, teamId]);

  const unlinked = useMemo(() => playersWithoutLink(players, links), [players, links]);
  const coaches = useMemo(() => coachesOn(adults), [adults]);
  const selectedLinks = selected ? linksForPlayer(links, selected.id) : [];
  const scores = selected ? ratings[selected.id]?.scores ?? {} : {};

  const run = async (label: string, work: () => Promise<string | null>): Promise<void> => {
    setActionError(null);
    setNotice(null);
    const failure = await work();
    if (failure) setActionError(failure);
    else {
      setNotice(label);
      setConfirm(null);
      setReloadKey(key => key + 1);
      await refreshProfile();
    }
  };

  const createInvite = (): void => {
    if (!teamId) return;
    if (inviteRole === 'parent' && invitePlayers.length === 0) {
      setActionError('Pick the child or children this parent can see.');
      return;
    }
    void run('Invite created.', async () => {
      const { data, error } = await supabase.rpc('create_team_invite', {
        p_team: teamId,
        p_role: inviteRole,
        p_player_ids: inviteRole === 'parent' ? invitePlayers : [],
        p_expires_hours: 168,
      });
      if (error) return error.message;
      const row = Array.isArray(data) ? data[0] : data;
      const code = row && typeof row === 'object' && 'code' in row ? String((row as { code: unknown }).code) : '';
      return code ? null : 'The invite was created but no code came back.';
    });
  };

  if (!user && !preview) {
    return (
      <View style={styles.center}>
        <Text style={styles.meta}>Sign in with the account the club made a manager to see these records.</Text>
      </View>
    );
  }

  const profile = selected ? (
    <View style={styles.card}>
      <View style={styles.childRow}>
        <View style={styles.shirt}><Text style={styles.shirtLabel}>{selected.shirt_number}</Text></View>
        <View style={styles.childText}>
          <Text style={styles.childName}>{selected.full_name}</Text>
          <Text style={styles.meta}>{selected.position_tag ?? 'No position set'}</Text>
        </View>
      </View>
      <Text style={styles.cardTitle}>Family accounts</Text>
      {selectedLinks.length === 0 ? (
        <Text style={styles.hint}>No family account reaches {selected.full_name}.</Text>
      ) : selectedLinks.map(link => (
        <View key={link.id} style={styles.metaBlock}>
          <Text style={styles.strong}>{link.account?.name ?? 'An account outside this squad'}</Text>
          <Text style={styles.meta}>{link.account ? link.account.email : 'Name stays in the club records'} · {link.relationship ?? 'No relationship noted'}</Text>
          {!preview ? (
            confirm === `unlink:${link.id}` ? (
              <View style={styles.row}>
                <Pressable style={state => pressStyle(styles.danger, state)} onPress={() => void run('Family unlinked.', async () => {
                  const { error } = await supabase.rpc('unlink_player_guardian', { p_link: link.id });
                  return error?.message ?? null;
                })} accessibilityRole="button" accessibilityLabel="Confirm unlink family">
                  <Text style={styles.dangerLabel}>Confirm unlink</Text>
                </Pressable>
                <Pressable style={state => pressStyle(styles.outlineButton, state)} onPress={() => setConfirm(null)}><Text style={styles.outlineLabel}>Keep link</Text></Pressable>
              </View>
            ) : (
              <Pressable style={state => pressStyle(styles.outlineButton, state)} onPress={() => setConfirm(`unlink:${link.id}`)} accessibilityRole="button" accessibilityLabel={`Unlink ${link.account?.name ?? 'family'}`}>
                <Text style={styles.outlineLabel}>Unlink family</Text>
              </Pressable>
            )
          ) : null}
        </View>
      ))}
      {!preview ? (
        <>
          <Text style={styles.cardTitle}>Link a family already on this squad</Text>
          {adults.filter(adult => adult.role === 'parent' && !selectedLinks.some(link => link.userId === adult.userId)).map(adult => (
            <Pressable key={adult.userId} style={state => pressStyle(styles.outlineButton, state)} onPress={() => void run('Family linked.', async () => {
              const { error } = await supabase.rpc('link_player_guardian', { p_player: selected.id, p_user: adult.userId, p_relationship: 'Parent' });
              return error?.message ?? null;
            })} accessibilityRole="button" accessibilityLabel={`Link ${adult.account.name} to ${selected.full_name}`}>
              <Text style={styles.outlineLabel}>Link {adult.account.name}</Text>
            </Pressable>
          ))}
          {otherTeams.length > 0 ? (
            <>
              <Text style={styles.cardTitle}>Move to another squad you manage</Text>
              {otherTeams.map(team => (
                confirm === `move:${team.teamId}` ? (
                  <View key={team.teamId} style={styles.row}>
                    <Pressable style={state => pressStyle(styles.danger, state)} onPress={() => void run(`Moved to ${team.teamName}.`, async () => {
                      const { error } = await supabase.rpc('move_player_to_team', { p_player: selected.id, p_to_team: team.teamId });
                      return error?.message ?? null;
                    })} accessibilityRole="button" accessibilityLabel={`Confirm move to ${team.teamName}`}>
                      <Text style={styles.dangerLabel}>Confirm move</Text>
                    </Pressable>
                    <Pressable style={state => pressStyle(styles.outlineButton, state)} onPress={() => setConfirm(null)}><Text style={styles.outlineLabel}>Cancel</Text></Pressable>
                  </View>
                ) : (
                  <Pressable key={team.teamId} style={state => pressStyle(styles.outlineButton, state)} onPress={() => setConfirm(`move:${team.teamId}`)} accessibilityRole="button" accessibilityLabel={`Move ${selected.full_name} to ${team.teamName}`}>
                    <Text style={styles.outlineLabel}>Move to {team.teamName}</Text>
                  </Pressable>
                )
              ))}
            </>
          ) : (
            <Text style={styles.hint}>Moving a child needs a second squad that you manage.</Text>
          )}
        </>
      ) : null}
      <Text style={styles.meta}>{ratedText(scores)}</Text>
      {!preview ? (
        <Pressable onPress={() => void (async () => {
          setActionError(null);
          const { data, error } = await supabase.rpc('create_player_invite', { p_player: selected.id, p_expires_hours: 168 });
          if (error) {
            setActionError(error.message);
            return;
          }
          const row = Array.isArray(data) ? data[0] : data;
          const code = row && typeof row === 'object' && 'code' in row ? String((row as { code: unknown }).code) : '';
          if (code) {
            setNotice(`Player invite: ${code}`);
            void shareText(`Player login for ${selected.full_name} on Clubstride: ${code}. ${inviteWebLink(code)}`, 'Clubstride player invite').catch(() => undefined);
          } else {
            setNotice('The player invite was created but no code came back.');
          }
        })()} accessibilityRole="button" accessibilityLabel={`Invite ${selected.full_name} to a player login`} style={state => pressStyle(styles.outlineButton, state)}>
          <Text style={styles.outlineLabel}>Invite player login</Text>
        </Pressable>
      ) : null}
      <Pressable onPress={() => onOpenPlayer(selected)} accessibilityRole="button" accessibilityLabel={`Open ${selected.full_name}'s full profile`} style={state => pressStyle(styles.outlineButton, state)}>
        <Text style={styles.outlineLabel}>Open full profile</Text>
      </Pressable>
    </View>
  ) : (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>No child selected</Text>
      <Text style={styles.meta}>Select a child to link a family or move them to another squad.</Text>
    </View>
  );

  const body = (
    <>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Club</Text>
          <Text style={styles.headerMeta}>{teamName} - manager</Text>
        </View>
        <Pressable onPress={() => setReloadKey(key => key + 1)} accessibilityRole="button" accessibilityLabel="Reload these club records" style={state => pressStyle(styles.reload, state)}>
          <Text style={styles.reloadLabel}>Reload</Text>
        </Pressable>
      </View>
      {warning ? <Text style={styles.error}>{warning}</Text> : null}
      {actionError ? <Text style={styles.error}>{actionError}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <View style={styles.sections}>
        {SECTIONS.map(option => {
          const on = option.key === section;
          return (
            <Pressable key={option.key} onPress={() => setSection(option.key)} accessibilityRole="tab" aria-selected={on} accessibilityLabel={option.label} style={state => pressStyle([styles.sectionChip, on && styles.sectionChipOn], state)}>
              <Text style={[styles.sectionLabel, on && styles.sectionLabelOn]}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {phase === 'loading' ? <ActivityIndicator color={ci.color.primary} accessibilityLabel="Loading club records" /> : null}
      {phase === 'ready' && players.length > 0 && !columns && selected ? <View style={styles.stackedProfile}>{profile}</View> : null}

      {phase === 'ready' && section === 'players' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Players</Text>
          {players.length === 0 ? <Text style={styles.meta}>Children are added on the Squad tab.</Text> : players.map(player => {
            const count = linksForPlayer(links, player.id).length;
            const on = player.id === selected?.id;
            return (
              <Pressable key={player.id} onPress={() => setSelectedId(player.id)} accessibilityRole="button" accessibilityLabel={`${player.full_name}, number ${player.shirt_number}`} style={state => pressStyle([styles.listRow, on && styles.listRowOn], state)}>
                <Text style={styles.listShirt}>{player.shirt_number}</Text>
                <View style={styles.listText}>
                  <Text style={styles.listName}>{player.full_name}</Text>
                  <Text style={styles.meta}>{player.position_tag ?? 'No position set'}</Text>
                </View>
                <Text style={[styles.listAside, { color: count === 0 ? ci.color.warning : ci.color.muted }]}>{count === 0 ? 'no family' : `${count} famil${count === 1 ? 'y' : 'ies'}`}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {phase === 'ready' && section === 'families' ? (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Links on file</Text>
            {links.length === 0 ? <Text style={styles.hint}>No family account is linked to this squad yet.</Text> : links.map(link => {
              const child = players.find(player => player.id === link.playerId);
              return (
                <Pressable key={link.id} onPress={() => child && setSelectedId(child.id)} accessibilityRole="button" style={state => pressStyle(styles.listRow, state)}>
                  <View style={styles.listText}>
                    <Text style={styles.listName}>{link.account?.name ?? 'An account outside this squad'}</Text>
                    <Text style={styles.meta}>{link.relationship ?? 'Parent'}{link.createdAt ? ` · linked ${formatDay(link.createdAt.slice(0, 10))}` : ''}</Text>
                  </View>
                  <Text style={styles.listAside}>{child?.full_name ?? 'Child not on this squad'}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Children no family can reach</Text>
            <Text style={styles.meta}>{pendingText(unlinked.length, coaches.length)}</Text>
            {unlinked.map(player => (
              <Pressable key={player.id} onPress={() => { setSelectedId(player.id); setSection('invites'); setInviteRole('parent'); setInvitePlayers([player.id]); }} accessibilityRole="button" style={state => pressStyle(styles.listRow, state)}>
                <Text style={styles.listShirt}>{player.shirt_number}</Text>
                <Text style={styles.listName}>{player.full_name}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      {phase === 'ready' && section === 'adults' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Seats on this squad</Text>
          {adults.map(adult => (
            <View key={`${adult.role}-${adult.userId}`} style={styles.adultBlock}>
              <View style={styles.listRow}>
                <View style={styles.listText}>
                  <Text style={styles.listName}>{adult.account.name}</Text>
                  <Text style={styles.meta}>{adult.account.email}</Text>
                </View>
                <Text style={styles.listAside}>{roleLabel(adult.role)}</Text>
              </View>
              {!preview ? (
                <View style={styles.row}>
                  {(['coach', 'parent', 'manager'] as const).filter(role => role !== adult.role).map(role => (
                    confirm === `role:${adult.userId}:${role}` ? (
                      <Pressable key={role} style={state => pressStyle(styles.danger, state)} onPress={() => void run('Seat updated.', async () => {
                        const { error } = await supabase.rpc('set_team_member_role', { p_team: teamId, p_user: adult.userId, p_role: role });
                        return error?.message ?? null;
                      })} accessibilityRole="button" accessibilityLabel={`Confirm make ${adult.account.name} ${role}`}>
                        <Text style={styles.dangerLabel}>Confirm {role}</Text>
                      </Pressable>
                    ) : (
                      <Pressable key={role} style={state => pressStyle(styles.outlineButton, state)} onPress={() => setConfirm(`role:${adult.userId}:${role}`)} accessibilityRole="button" accessibilityLabel={`Make ${adult.account.name} ${role}`}>
                        <Text style={styles.outlineLabel}>Make {role}</Text>
                      </Pressable>
                    )
                  ))}
                  {confirm === `remove:${adult.userId}` ? (
                    <Pressable style={state => pressStyle(styles.danger, state)} onPress={() => void run('Seat removed.', async () => {
                      const { error } = await supabase.rpc('remove_team_member', { p_team: teamId, p_user: adult.userId });
                      return error?.message ?? null;
                    })} accessibilityRole="button" accessibilityLabel={`Confirm remove ${adult.account.name}`}>
                      <Text style={styles.dangerLabel}>Confirm remove</Text>
                    </Pressable>
                  ) : (
                    <Pressable style={state => pressStyle(styles.outlineButton, state)} onPress={() => setConfirm(`remove:${adult.userId}`)} accessibilityRole="button" accessibilityLabel={`Remove ${adult.account.name}`}>
                      <Text style={styles.outlineLabel}>Remove</Text>
                    </Pressable>
                  )}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {phase === 'ready' && section === 'invites' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Invite a coach or parent</Text>
          <Text style={styles.meta}>Codes last 7 days, work once, and can be revoked. A parent invite names the child or children they can see.</Text>
          <View style={styles.row}>
            {(['coach', 'parent'] as InviteRole[]).map(role => (
              <Pressable key={role} style={state => pressStyle([styles.sectionChip, inviteRole === role && styles.sectionChipOn], state)} onPress={() => setInviteRole(role)} accessibilityRole="button" accessibilityLabel={`Invite a ${role}`}>
                <Text style={[styles.sectionLabel, inviteRole === role && styles.sectionLabelOn]}>{role === 'coach' ? 'Coach' : 'Parent'}</Text>
              </Pressable>
            ))}
          </View>
          {inviteRole === 'parent' ? players.map(player => {
            const on = invitePlayers.includes(player.id);
            return (
              <Pressable key={player.id} style={state => pressStyle([styles.listRow, on && styles.listRowOn], state)} onPress={() => setInvitePlayers(current => on ? current.filter(id => id !== player.id) : [...current, player.id])} accessibilityRole="button" accessibilityLabel={`${on ? 'Unpick' : 'Pick'} ${player.full_name}`}>
                <Text style={styles.listName}>{player.full_name}</Text>
                <Text style={styles.listAside}>{on ? 'selected' : 'pick'}</Text>
              </Pressable>
            );
          }) : null}
          {!preview ? (
            <Pressable style={state => pressStyle(styles.reload, state)} onPress={createInvite} accessibilityRole="button" accessibilityLabel="Create invite">
              <Text style={styles.reloadLabel}>Create invite</Text>
            </Pressable>
          ) : <Text style={styles.hint}>Demo invite DEMO2345 is sample data. Sign in as a manager to create a real invite.</Text>}
          {invites.map(invite => (
            <View key={invite.id} style={styles.adultBlock}>
              <Text style={styles.listName}>{invite.code}</Text>
              <Text style={styles.meta}>{invite.role} · {inviteOpen(invite) ? `expires ${formatDay(invite.expiresAt.slice(0, 10))}` : invite.revokedAt ? 'revoked' : 'used or expired'}</Text>
              <Text style={styles.meta}>{inviteWebLink(invite.code)}</Text>
              {inviteOpen(invite) ? (
                <Pressable
                  style={state => pressStyle(styles.outlineButton, state)}
                  onPress={() => void shareText(`Join ${teamName} on Clubstride with code ${invite.code}. ${inviteWebLink(invite.code)}`, 'Clubstride invite').then(
                    result => setNotice(result === 'copied' ? 'Invite copied. Send it on WhatsApp or any chat.' : 'Invite ready to send.'),
                    error => setActionError(error instanceof Error ? error.message : String(error)),
                  )}
                  accessibilityRole="button"
                  accessibilityLabel={`Share invite ${invite.code}`}
                >
                  <Text style={styles.outlineLabel}>Share invite</Text>
                </Pressable>
              ) : null}
              {inviteOpen(invite) && !preview ? (
                confirm === `revoke:${invite.id}` ? (
                  <Pressable style={state => pressStyle(styles.danger, state)} onPress={() => void run('Invite revoked.', async () => {
                    const { error } = await supabase.rpc('revoke_team_invite', { p_invite: invite.id });
                    return error?.message ?? null;
                  })} accessibilityRole="button" accessibilityLabel={`Confirm revoke ${invite.code}`}>
                    <Text style={styles.dangerLabel}>Confirm revoke</Text>
                  </Pressable>
                ) : (
                  <Pressable style={state => pressStyle(styles.outlineButton, state)} onPress={() => setConfirm(`revoke:${invite.id}`)} accessibilityRole="button" accessibilityLabel={`Revoke ${invite.code}`}>
                    <Text style={styles.outlineLabel}>Revoke</Text>
                  </Pressable>
                )
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {loadError ? (
        <View style={styles.card}>
          <Text style={styles.error}>{loadError}</Text>
          <Pressable onPress={() => setReloadKey(key => key + 1)} accessibilityRole="button" style={state => pressStyle(styles.retry, state)}>
            <Text style={styles.retryLabel}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );

  return (
    <View style={styles.root}>
      <ScrollView style={styles.mainScroll} contentContainerStyle={styles.mainContent}>{body}</ScrollView>
      {columns ? <ScrollView style={styles.columnScroll} contentContainerStyle={styles.columnContent}>{profile}</ScrollView> : null}
    </View>
  );
};

const styles = {
  root: { flex: 1, flexDirection: 'row' as const, backgroundColor: ci.color.background },
  mainScroll: { flex: 1, minWidth: 0 },
  mainContent: { padding: 16, gap: 12 },
  columnScroll: { width: 340, flexGrow: 0, flexShrink: 0, borderLeftWidth: 1, borderLeftColor: ci.color.border },
  columnContent: { padding: 16, gap: 12 },
  stackedProfile: { marginBottom: 12 },
  center: { flex: 1, alignItems: 'center' as const, justifyContent: 'center' as const, padding: 24, backgroundColor: ci.color.background },
  header: { flexDirection: 'row' as const, alignItems: 'flex-start' as const, gap: 12 },
  headerText: { flex: 1, gap: 2 },
  title: { color: ci.color.text, fontSize: 22, fontWeight: '800' as const },
  headerMeta: { color: ci.color.muted, fontSize: 13 },
  reload: { minHeight: 48, minWidth: 72, paddingVertical: 8, paddingHorizontal: 12, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, alignItems: 'center' as const, justifyContent: 'center' as const },
  reloadLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '700' as const },
  sections: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  sectionChip: { flexGrow: 1, minHeight: 48, minWidth: 72, borderRadius: ci.radius.control, borderWidth: 1, borderColor: ci.color.border, backgroundColor: ci.color.surface, alignItems: 'center' as const, justifyContent: 'center' as const, paddingHorizontal: 8 },
  sectionChipOn: { backgroundColor: ci.color.accent, borderColor: ci.color.accent },
  sectionLabel: { color: ci.color.muted, fontSize: 13, fontWeight: '700' as const },
  sectionLabelOn: { color: ci.color.onAccent },
  card: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 10 },
  cardTitle: { color: ci.color.text, fontSize: 16, fontWeight: '800' as const },
  listRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: 48, paddingVertical: 8, borderTopWidth: 1, borderTopColor: ci.color.border },
  listRowOn: { backgroundColor: ci.color.raised, borderRadius: ci.radius.control },
  listShirt: { width: 34, height: 34, borderRadius: 17, backgroundColor: ci.color.background, borderWidth: 1, borderColor: ci.color.borderInput, color: ci.color.text, fontSize: 14, fontWeight: '800' as const, textAlign: 'center' as const, lineHeight: 32 },
  listText: { flex: 1, gap: 2 },
  listName: { color: ci.color.text, fontSize: 15, fontWeight: '700' as const },
  listAside: { color: ci.color.muted, fontSize: 12, fontWeight: '700' as const, maxWidth: 120, textAlign: 'right' as const },
  childRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  shirt: { width: 46, height: 46, borderRadius: 23, backgroundColor: ci.color.accent, alignItems: 'center' as const, justifyContent: 'center' as const },
  shirtLabel: { color: ci.color.onAccent, fontSize: 17, fontWeight: '800' as const },
  childText: { flex: 1, gap: 2 },
  childName: { color: ci.color.text, fontSize: 20, fontWeight: '800' as const },
  metaBlock: { gap: 6 },
  strong: { color: ci.color.text, fontSize: 14, fontWeight: '800' as const },
  outlineButton: { minHeight: 48, paddingVertical: 11, paddingHorizontal: 12, borderRadius: ci.radius.control, borderWidth: 1, borderColor: ci.color.primary, backgroundColor: ci.color.background, alignItems: 'center' as const, justifyContent: 'center' as const },
  outlineLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '800' as const },
  danger: { minHeight: 48, paddingHorizontal: 12, borderRadius: ci.radius.chip, backgroundColor: ci.color.danger, alignItems: 'center' as const, justifyContent: 'center' as const },
  dangerLabel: { color: ci.color.onDanger, fontSize: 13, fontWeight: '800' as const },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  adultBlock: { gap: 8, paddingBottom: 8 },
  meta: { color: ci.color.muted, fontSize: 13, lineHeight: 19 },
  hint: { color: ci.color.muted, fontSize: 12, lineHeight: 17 },
  error: { color: ci.color.danger, fontSize: 13, lineHeight: 19 },
  notice: { color: ci.color.go, fontSize: 13, lineHeight: 19 },
  retry: { minHeight: 48, paddingVertical: 8, paddingHorizontal: 14, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, alignSelf: 'flex-start' as const, justifyContent: 'center' as const },
  retryLabel: { color: ci.color.primary, fontSize: 14, fontWeight: '700' as const },
};
