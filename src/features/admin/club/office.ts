export type MemberKind = 'player' | 'coach' | 'staff';
export type RegistrationStatus = 'pending' | 'active' | 'lapsed' | 'archived';
export type Gender = 'girl' | 'boy' | 'unspecified';
export type PaymentMethod = 'eft' | 'cash' | 'card_machine';

export interface ClubMember {
  id: string;
  kind: MemberKind;
  name: string;
  dateOfBirth: string | null;
  gender: Gender;
  parentName: string;
  parentContact: string;
  medicalNotes: string;
  status: RegistrationStatus;
  season: string;
  ageGroup: string | null;
  ageOverrideReason: string;
  teamId: string | null;
  squadPlayerId: string | null;
}

export interface AgeGroupRule {
  season: string;
  cutoffMonth: number;
  cutoffDay: number;
}

export interface ClubTeam {
  id: string;
  name: string;
  ageGroup: string;
  targetSize: number;
  headCoachId: string | null;
  assistantIds: string[];
}

export interface CoachProfile {
  memberId: string;
  licence: string;
  licenceExpires: string;
}

export interface FeeItem {
  id: string;
  label: string;
  ageGroup: string | null;
  amountCents: number;
  dueDate: string;
}

export interface LedgerEntry {
  id: string;
  memberId: string;
  kind: 'invoice' | 'payment' | 'discount' | 'adjustment';
  label: string;
  amountCents: number;
  date: string;
  reference: string;
  method: PaymentMethod | null;
}

export interface ClubOffice {
  season: string;
  rule: AgeGroupRule;
  members: ClubMember[];
  teams: ClubTeam[];
  coaches: CoachProfile[];
  fees: FeeItem[];
  ledger: LedgerEntry[];
}

export const AGE_GROUPS = ['U6', 'U7', 'U8', 'U9', 'U10', 'U11', 'U12', 'U13', 'U14', 'U15', 'U16', 'U17', 'U18', 'U19', 'Seniors'] as const;

const iso = /^\d{4}-\d{2}-\d{2}$/;

/** Playing age on the cutoff date: season year minus birth year, minus one if the birthday is after the cutoff. */
export function playingAge(dateOfBirth: string, rule: AgeGroupRule): number | null {
  if (!iso.test(dateOfBirth)) return null;
  const seasonYear = Number(rule.season);
  const birthYear = Number(dateOfBirth.slice(0, 4));
  const month = Number(dateOfBirth.slice(5, 7));
  const day = Number(dateOfBirth.slice(8, 10));
  if (!seasonYear || !birthYear) return null;
  let age = seasonYear - birthYear;
  if (month > rule.cutoffMonth || (month === rule.cutoffMonth && day > rule.cutoffDay)) age -= 1;
  return age;
}

export function suggestedAgeGroup(dateOfBirth: string | null, rule: AgeGroupRule): string | null {
  if (!dateOfBirth) return null;
  const age = playingAge(dateOfBirth, rule);
  if (age === null) return null;
  if (age >= 20) return 'Seniors';
  if (age < 6) return 'U6';
  return `U${age}`;
}

export function ageMismatch(member: ClubMember, rule: AgeGroupRule): boolean {
  if (member.kind !== 'player' || !member.ageGroup) return false;
  const suggested = suggestedAgeGroup(member.dateOfBirth, rule);
  return Boolean(suggested && suggested !== member.ageGroup);
}

export function formatZar(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const value = Math.abs(cents) / 100;
  return `${sign}R${value.toFixed(2)}`;
}

export function memberBalance(memberId: string, ledger: readonly LedgerEntry[]): { invoiced: number; paid: number; outstanding: number } {
  let invoiced = 0;
  let paid = 0;
  for (const entry of ledger) {
    if (entry.memberId !== memberId) continue;
    if (entry.kind === 'payment' || entry.kind === 'discount') paid += entry.amountCents;
    else invoiced += entry.amountCents;
  }
  return { invoiced, paid, outstanding: invoiced - paid };
}

export function ledgerTotals(members: readonly ClubMember[], ledger: readonly LedgerEntry[], today: string, fees: readonly FeeItem[]): {
  collected: number;
  outstanding: number;
  overdue: number;
  behind: { memberId: string; outstanding: number }[];
} {
  let collected = 0;
  let outstanding = 0;
  let overdue = 0;
  const behind: { memberId: string; outstanding: number }[] = [];
  const due = fees.reduce((latest, fee) => (fee.dueDate > latest ? fee.dueDate : latest), '');
  for (const member of members) {
    if (member.kind !== 'player' || member.status === 'archived') continue;
    const balance = memberBalance(member.id, ledger);
    collected += balance.paid;
    if (balance.outstanding > 0) {
      outstanding += balance.outstanding;
      behind.push({ memberId: member.id, outstanding: balance.outstanding });
      if (due && due < today) overdue += balance.outstanding;
    }
  }
  behind.sort((a, b) => b.outstanding - a.outstanding);
  return { collected, outstanding, overdue, behind };
}

/** Split unallocated players across the teams in their age group, smallest squad first. */
export function balanceTeams(players: readonly ClubMember[], teams: readonly ClubTeam[], ageGroup: string): Record<string, string> {
  const groupTeams = teams.filter(team => team.ageGroup === ageGroup);
  const assignment: Record<string, string> = {};
  if (groupTeams.length === 0) return assignment;
  const sizes = new Map(groupTeams.map(team => [team.id, players.filter(player => player.teamId === team.id).length]));
  const waiting = players.filter(player => player.kind === 'player' && player.ageGroup === ageGroup && !player.teamId && player.status !== 'archived');
  for (const player of waiting) {
    const next = [...groupTeams].sort((a, b) => (sizes.get(a.id) ?? 0) - (sizes.get(b.id) ?? 0) || a.name.localeCompare(b.name))[0];
    if (!next) break;
    assignment[player.id] = next.id;
    sizes.set(next.id, (sizes.get(next.id) ?? 0) + 1);
  }
  return assignment;
}

export function parseMemberCsv(text: string, season: string): ClubMember[] {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const header = (lines[0] ?? '').toLowerCase().split(',').map(cell => cell.trim());
  const index = (name: string) => header.indexOf(name);
  return lines.slice(1).flatMap((line, row) => {
    const cells = line.split(',').map(cell => cell.trim());
    const name = cells[index('name')] ?? '';
    if (!name) return [];
    const status = cells[index('status')];
    return [{
      id: `import-${season}-${row}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      kind: 'player' as const,
      name,
      dateOfBirth: cells[index('date_of_birth')] || null,
      gender: cells[index('gender')] === 'girl' || cells[index('gender')] === 'boy' ? cells[index('gender')] as Gender : 'unspecified',
      parentName: cells[index('parent_name')] ?? '',
      parentContact: cells[index('parent_contact')] ?? '',
      medicalNotes: cells[index('medical_notes')] ?? '',
      status: status === 'pending' || status === 'lapsed' ? status : 'active',
      season: cells[index('season')] || season,
      ageGroup: null,
      ageOverrideReason: '',
      teamId: null,
      squadPlayerId: null,
    }];
  });
}

export function paymentsCsv(office: ClubOffice): string {
  const rows = ['member,invoiced,paid,outstanding'];
  for (const member of office.members.filter(item => item.kind === 'player' && item.status !== 'archived')) {
    const balance = memberBalance(member.id, office.ledger);
    rows.push(`${member.name},${formatZar(balance.invoiced)},${formatZar(balance.paid)},${formatZar(balance.outstanding)}`);
  }
  return rows.join('\n');
}

export function reminderMessage(member: ClubMember, outstanding: number, season: string): string {
  return `Clubstride reminder for ${season}: ${member.parentName || member.name}, ${member.name} has ${formatZar(outstanding)} outstanding. Please contact the club manager to arrange payment.`;
}

export function canSeeMedical(role: 'manager' | 'coach' | 'parent' | 'player', member: ClubMember, coachTeamIds: readonly string[]): boolean {
  if (role === 'manager') return true;
  if (role === 'coach') return Boolean(member.teamId && coachTeamIds.includes(member.teamId));
  return false;
}
