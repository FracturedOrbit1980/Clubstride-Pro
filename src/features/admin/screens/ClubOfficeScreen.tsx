import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../../core/context/AuthContext';
import { ci } from '../../shared/ci';
import { useAppLayout } from '../../shared/layout';
import { pressStyle } from '../../shared/press';
import { shareText } from '../../shared/shareText';
import { demoClubOffice } from '../club/demoOffice';
import {
  AGE_GROUPS,
  ageMismatch,
  balanceTeams,
  canSeeMedical,
  formatZar,
  ledgerTotals,
  memberBalance,
  parseMemberCsv,
  paymentsCsv,
  reminderMessage,
  suggestedAgeGroup,
  type ClubMember,
  type ClubOffice,
  type PaymentMethod,
} from '../club/office';

type Section = 'dashboard' | 'members' | 'ages' | 'teams' | 'coaches' | 'payments';
const SECTIONS: { key: Section; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'members', label: 'Members' },
  { key: 'ages', label: 'Age groups' },
  { key: 'teams', label: 'Teams' },
  { key: 'coaches', label: 'Coaches' },
  { key: 'payments', label: 'Payments' },
];

const storeKey = 'cs.club.office.v1';

export const ClubOfficeScreen: React.FC<{ role: 'manager' | 'coach' }> = ({ role }) => {
  const { demoRole } = useAuth();
  const layout = useAppLayout();
  const canEdit = role === 'manager';
  const [office, setOffice] = useState<ClubOffice | null>(null);
  const [section, setSection] = useState<Section>('dashboard');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ClubMember['status']>('all');
  const [csv, setCsv] = useState('');
  const [selectedMember, setSelectedMember] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('eft');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(storeKey).then(raw => {
      if (!alive) return;
      if (raw) {
        try { setOffice(JSON.parse(raw) as ClubOffice); return; } catch { /* fall through to the sample club */ }
      }
      setOffice(demoClubOffice());
    });
    return () => { alive = false; };
  }, []);

  const save = (next: ClubOffice) => {
    setOffice(next);
    void AsyncStorage.setItem(storeKey, JSON.stringify(next));
  };

  const coachTeamIds = useMemo(() => {
    if (!office || role !== 'coach') return office?.teams.map(team => team.id) ?? [];
    const coach = office.members.find(member => member.id === 'coach-3') ?? office.members.find(member => member.kind === 'coach');
    if (!coach) return [];
    return office.teams.filter(team => team.headCoachId === coach.id || team.assistantIds.includes(coach.id)).map(team => team.id);
  }, [office, role]);

  if (!office) return <Text style={styles.meta}>Loading the club office…</Text>;

  const players = office.members.filter(member => member.kind === 'player' && member.status !== 'archived');
  const visiblePlayers = players.filter(member => role === 'manager' || (member.teamId !== null && coachTeamIds.includes(member.teamId)));
  const totals = ledgerTotals(office.members, office.ledger, '2027-04-01', office.fees);
  const wide = layout.width >= 800;

  const members = office.members.filter(member => {
    if (member.status === 'archived' && statusFilter !== 'archived') return false;
    if (statusFilter !== 'all' && member.status !== statusFilter) return false;
    if (role === 'coach' && member.kind === 'player' && (!member.teamId || !coachTeamIds.includes(member.teamId))) return false;
    const hay = `${member.name} ${member.parentName} ${member.ageGroup ?? ''}`.toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.title}>Club office</Text>
      <Text style={styles.meta}>{office.season} season · {role === 'manager' ? 'Manager' : 'Coach, read only'}{demoRole ? ' · sample club' : ''}</Text>
      <View style={styles.row}>
        {SECTIONS.map(item => (
          <Pressable key={item.key} style={state => pressStyle([styles.chip, section === item.key && styles.chipOn], state)} onPress={() => setSection(item.key)} accessibilityRole="button" accessibilityLabel={item.label}>
            <Text style={[styles.chipLabel, section === item.key && styles.chipLabelOn]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      {notice ? <Text style={styles.meta}>{notice}</Text> : null}

      {section === 'dashboard' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Club dashboard</Text>
          <Text style={styles.stat}>{visiblePlayers.length} players · {office.teams.length} teams</Text>
          <Text style={styles.meta}>Collected {formatZar(totals.collected)} · Outstanding {formatZar(totals.outstanding)} · Overdue {formatZar(totals.overdue)}</Text>
          {AGE_GROUPS.filter(group => players.some(player => player.ageGroup === group)).map(group => (
            <Text key={group} style={styles.meta}>{group}: {players.filter(player => player.ageGroup === group).length} players</Text>
          ))}
          {office.teams.filter(team => !team.headCoachId).map(team => (
            <Text key={team.id} style={styles.warn}>{team.name} has no head coach.</Text>
          ))}
        </View>
      ) : null}

      {section === 'members' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Members register</Text>
          <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="Search members" placeholderTextColor={ci.color.disabledText} accessibilityLabel="Search members" />
          <View style={styles.row}>
            {(['all', 'pending', 'active', 'lapsed', 'archived'] as const).map(status => (
              <Pressable key={status} style={state => pressStyle([styles.chip, statusFilter === status && styles.chipOn], state)} onPress={() => setStatusFilter(status)} accessibilityRole="button" accessibilityLabel={`Filter ${status}`}>
                <Text style={[styles.chipLabel, statusFilter === status && styles.chipLabelOn]}>{status}</Text>
              </Pressable>
            ))}
          </View>
          {canEdit ? (
            <View style={styles.row}>
              <Pressable style={state => pressStyle(styles.primary, state)} onPress={() => {
                const id = `club-player-${Date.now()}`;
                save({ ...office, members: [...office.members, { id, kind: 'player', name: 'New player', dateOfBirth: '2016-06-12', gender: 'unspecified', parentName: '', parentContact: '', medicalNotes: '', status: 'pending', season: office.season, ageGroup: 'U11', ageOverrideReason: '', teamId: null, squadPlayerId: null }] });
              }} accessibilityRole="button" accessibilityLabel="Add member">
                <Text style={styles.primaryLabel}>Add member</Text>
              </Pressable>
            </View>
          ) : null}
          {canEdit ? (
            <View>
              <TextInput style={[styles.input, styles.csv]} value={csv} onChangeText={setCsv} placeholder="Paste CSV: name,date_of_birth,gender,parent_name,parent_contact,medical_notes,status,season" placeholderTextColor={ci.color.disabledText} accessibilityLabel="Member CSV" multiline />
              <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => {
                const imported = parseMemberCsv(csv, office.season).map(member => ({ ...member, ageGroup: suggestedAgeGroup(member.dateOfBirth, office.rule) }));
                save({ ...office, members: [...office.members, ...imported] });
                setNotice(`Imported ${imported.length} members.`);
              }} accessibilityRole="button" accessibilityLabel="Import members CSV">
                <Text style={styles.secondaryLabel}>Import CSV</Text>
              </Pressable>
            </View>
          ) : null}
          {members.map(member => (
            <View key={member.id} style={wide ? styles.tableRow : styles.cardRow}>
              <Text style={styles.name}>{member.name}</Text>
              <Text style={styles.meta}>{member.kind} · {member.status} · {member.ageGroup ?? 'Staff'} · {member.dateOfBirth ?? 'No date of birth'}</Text>
              <Text style={styles.meta}>Contact: {member.parentName || '—'} {member.parentContact}</Text>
              {canSeeMedical(role, member, coachTeamIds) && member.medicalNotes ? <Text style={styles.meta}>Medical: {member.medicalNotes}</Text> : null}
              {canEdit && member.kind === 'player' ? (
                <View style={styles.row}>
                  <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => save({ ...office, members: office.members.map(item => item.id === member.id ? { ...item, status: item.status === 'pending' ? 'active' : item.status } : item) })} accessibilityRole="button" accessibilityLabel={`Mark ${member.name} active`}>
                    <Text style={styles.chipLabel}>Make active</Text>
                  </Pressable>
                  <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => save({ ...office, members: office.members.map(item => item.id === member.id ? { ...item, status: 'archived' } : item) })} accessibilityRole="button" accessibilityLabel={`Archive ${member.name}`}>
                    <Text style={styles.chipLabel}>Archive</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {section === 'ages' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Age groups</Text>
          <Text style={styles.meta}>Playing age is the season year minus the birth year. A birthday after the cutoff counts as one year younger.</Text>
          {canEdit ? (
            <View style={styles.row}>
              <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => save({ ...office, rule: { ...office.rule, cutoffDay: office.rule.cutoffDay === 31 ? 1 : 31, cutoffMonth: office.rule.cutoffDay === 31 ? 1 : 12 } })} accessibilityRole="button" accessibilityLabel="Toggle cutoff date">
                <Text style={styles.chipLabel}>Cutoff {office.rule.cutoffDay}/{office.rule.cutoffMonth}</Text>
              </Pressable>
              <Pressable style={state => pressStyle(styles.primary, state)} onPress={() => save({ ...office, members: office.members.map(member => member.kind === 'player' && !member.ageOverrideReason ? { ...member, ageGroup: suggestedAgeGroup(member.dateOfBirth, office.rule) } : member) })} accessibilityRole="button" accessibilityLabel="Suggest age groups">
                <Text style={styles.primaryLabel}>Suggest age groups</Text>
              </Pressable>
            </View>
          ) : null}
          {visiblePlayers.map(member => {
            const suggested = suggestedAgeGroup(member.dateOfBirth, office.rule);
            const mismatch = ageMismatch(member, office.rule);
            return (
              <View key={member.id} style={wide ? styles.tableRow : styles.cardRow}>
                <Text style={styles.name}>{member.name}</Text>
                <Text style={styles.meta}>Suggested {suggested ?? '—'} · Placed {member.ageGroup ?? '—'}{mismatch ? ' · mismatch' : ''}</Text>
                {member.ageOverrideReason ? <Text style={styles.meta}>{member.ageOverrideReason}</Text> : null}
                {canEdit && suggested ? (
                  <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => save({ ...office, members: office.members.map(item => item.id === member.id ? { ...item, ageGroup: suggested, ageOverrideReason: '' } : item) })} accessibilityRole="button" accessibilityLabel={`Use suggested age group for ${member.name}`}>
                    <Text style={styles.chipLabel}>Use suggestion</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {section === 'teams' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Teams</Text>
          {office.teams.filter(team => role === 'manager' || coachTeamIds.includes(team.id)).map(team => {
            const squad = players.filter(player => player.teamId === team.id);
            return (
              <View key={team.id} style={styles.cardRow}>
                <Text style={styles.name}>{team.name}</Text>
                <Text style={styles.meta}>{squad.length} of {team.targetSize} · {team.ageGroup}</Text>
                {squad.map(player => <Text key={player.id} style={styles.meta}>{player.name}</Text>)}
              </View>
            );
          })}
          <Text style={styles.cardTitle}>Unallocated</Text>
          {players.filter(player => !player.teamId).map(player => (
            <View key={player.id} style={styles.cardRow}>
              <Text style={styles.name}>{player.name} · {player.ageGroup}</Text>
              {canEdit ? office.teams.filter(team => team.ageGroup === player.ageGroup).map(team => (
                <Pressable key={team.id} style={state => pressStyle(styles.chip, state)} onPress={() => save({ ...office, members: office.members.map(item => item.id === player.id ? { ...item, teamId: team.id } : item) })} accessibilityRole="button" accessibilityLabel={`Move ${player.name} to ${team.name}`}>
                  <Text style={styles.chipLabel}>Move to {team.name}</Text>
                </Pressable>
              )) : null}
            </View>
          ))}
          {canEdit ? (
            <Pressable style={state => pressStyle(styles.primary, state)} onPress={() => {
              const moves = balanceTeams(players, office.teams, 'U11');
              save({ ...office, members: office.members.map(member => moves[member.id] ? { ...member, teamId: moves[member.id] ?? null } : member) });
              setNotice('Unallocated U11 players were balanced across the U11 teams. Earlier team history stays on the member record.');
            }} accessibilityRole="button" accessibilityLabel="Auto-balance U11 teams">
              <Text style={styles.primaryLabel}>Auto-balance U11</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {section === 'coaches' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Coach allocation</Text>
          {office.teams.map(team => {
            const head = office.members.find(member => member.id === team.headCoachId);
            const licence = office.coaches.find(item => item.memberId === team.headCoachId);
            return (
              <View key={team.id} style={styles.cardRow}>
                <Text style={styles.name}>{team.name}</Text>
                <Text style={styles.meta}>{head ? `${head.name} · ${licence?.licence ?? 'No licence'} · expires ${licence?.licenceExpires ?? '—'}` : 'No head coach'}</Text>
                {!team.headCoachId ? <Text style={styles.warn}>This team needs a head coach.</Text> : null}
                {licence && licence.licenceExpires < '2027-01-01' ? <Text style={styles.warn}>Licence expired.</Text> : null}
                {canEdit ? office.members.filter(member => member.kind === 'coach').map(coach => (
                  <Pressable key={coach.id} style={state => pressStyle(styles.chip, state)} onPress={() => save({ ...office, teams: office.teams.map(item => item.id === team.id ? { ...item, headCoachId: coach.id } : item) })} accessibilityRole="button" accessibilityLabel={`Make ${coach.name} head coach of ${team.name}`}>
                    <Text style={styles.chipLabel}>{coach.name}</Text>
                  </Pressable>
                )) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {section === 'payments' && role === 'manager' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Payments</Text>
          <Text style={styles.meta}>Collected {formatZar(totals.collected)} · Outstanding {formatZar(totals.outstanding)} · Overdue {formatZar(totals.overdue)}</Text>
          <Text style={styles.meta}>Fees: {office.fees.map(fee => `${fee.label} ${formatZar(fee.amountCents)}`).join(' · ')}</Text>
          <Text style={styles.warn}>Online card payments are not connected. A PayFast or Yoco hook can be added later. This screen never stores card numbers.</Text>
          <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => { void shareText(paymentsCsv(office), 'Clubstride payments'); setNotice('Payment list ready to share or copy.'); }} accessibilityRole="button" accessibilityLabel="Export payments CSV">
            <Text style={styles.secondaryLabel}>Export CSV</Text>
          </Pressable>
          {totals.behind.map(row => {
            const member = office.members.find(item => item.id === row.memberId);
            if (!member) return null;
            return (
              <View key={row.memberId} style={styles.cardRow}>
                <Text style={styles.name}>{member.name}</Text>
                <Text style={styles.meta}>Outstanding {formatZar(row.outstanding)}</Text>
                <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => setSelectedMember(member.id)} accessibilityRole="button" accessibilityLabel={`Record payment for ${member.name}`}>
                  <Text style={styles.chipLabel}>Record payment</Text>
                </Pressable>
                <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => void shareText(reminderMessage(member, row.outstanding, office.season), 'Payment reminder')} accessibilityRole="button" accessibilityLabel={`Share payment reminder for ${member.name}`}>
                  <Text style={styles.chipLabel}>Share reminder</Text>
                </Pressable>
              </View>
            );
          })}
          {selectedMember ? (
            <View style={styles.cardRow}>
              <Text style={styles.name}>Record a payment</Text>
              <TextInput style={styles.input} value={payAmount} onChangeText={setPayAmount} placeholder="Amount in rand" placeholderTextColor={ci.color.disabledText} accessibilityLabel="Payment amount" keyboardType="decimal-pad" />
              <TextInput style={styles.input} value={payRef} onChangeText={setPayRef} placeholder="Reference" placeholderTextColor={ci.color.disabledText} accessibilityLabel="Payment reference" />
              <View style={styles.row}>
                {(['eft', 'cash', 'card_machine'] as PaymentMethod[]).map(method => (
                  <Pressable key={method} style={state => pressStyle([styles.chip, payMethod === method && styles.chipOn], state)} onPress={() => setPayMethod(method)} accessibilityRole="button" accessibilityLabel={method}>
                    <Text style={[styles.chipLabel, payMethod === method && styles.chipLabelOn]}>{method === 'eft' ? 'EFT' : method === 'cash' ? 'Cash' : 'Card machine'}</Text>
                  </Pressable>
                ))}
              </View>
              <Pressable style={state => pressStyle(styles.primary, state)} onPress={() => {
                const cents = Math.round(Number(payAmount) * 100);
                if (!Number.isFinite(cents) || cents <= 0) { setNotice('Enter an amount in rand.'); return; }
                save({ ...office, ledger: [...office.ledger, { id: `pay-${Date.now()}`, memberId: selectedMember, kind: 'payment', label: 'Payment', amountCents: cents, date: '2027-04-01', reference: payRef, method: payMethod }] });
                setSelectedMember(null);
                setPayAmount('');
                setPayRef('');
              }} accessibilityRole="button" accessibilityLabel="Save payment">
                <Text style={styles.primaryLabel}>Save payment</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}
      {section === 'payments' && role !== 'manager' ? <Text style={styles.meta}>Payment records are kept by the club manager.</Text> : null}
    </ScrollView>
  );
};

const styles = {
  screen: { padding: 16, gap: 12, backgroundColor: ci.color.background },
  title: { color: ci.color.text, fontSize: 22, fontWeight: '800' as const },
  meta: { color: ci.color.muted, fontSize: 13, lineHeight: 19 },
  warn: { color: ci.color.danger, fontSize: 13, lineHeight: 19 },
  stat: { color: ci.color.text, fontSize: 16, fontWeight: '800' as const },
  card: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 10 },
  cardTitle: { color: ci.color.text, fontSize: 16, fontWeight: '800' as const },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 12, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, justifyContent: 'center' as const },
  chipOn: { backgroundColor: ci.color.accent },
  chipLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '700' as const },
  chipLabelOn: { color: ci.color.onAccent },
  input: { minHeight: 46, borderRadius: ci.radius.control, borderWidth: 1, borderColor: ci.color.borderInput, backgroundColor: ci.color.raised, color: ci.color.text, paddingHorizontal: 12 },
  csv: { minHeight: 80, paddingVertical: 8 },
  primary: { minHeight: 48, paddingHorizontal: 14, borderRadius: ci.radius.control, backgroundColor: ci.color.primary, alignItems: 'center' as const, justifyContent: 'center' as const },
  primaryLabel: { color: ci.color.onPrimary, fontSize: 14, fontWeight: '800' as const },
  secondary: { minHeight: 48, paddingHorizontal: 14, borderRadius: ci.radius.control, backgroundColor: ci.color.raised, alignItems: 'center' as const, justifyContent: 'center' as const },
  secondaryLabel: { color: ci.color.text, fontSize: 14, fontWeight: '700' as const },
  tableRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8, paddingVertical: 8, borderTopWidth: 1, borderTopColor: ci.color.border, alignItems: 'center' as const },
  cardRow: { gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: ci.color.border },
  name: { color: ci.color.text, fontSize: 15, fontWeight: '700' as const },
};
