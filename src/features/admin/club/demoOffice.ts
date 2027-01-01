import { suggestedAgeGroup, type ClubMember, type ClubOffice, type LedgerEntry } from './office';

const FIRST = ['Amina', 'Ben', 'Chloe', 'Diego', 'Elin', 'Farai', 'Gita', 'Hugo', 'Imani', 'Jonah', 'Kabelo', 'Lerato', 'Musa', 'Nia', 'Omar', 'Palesa', 'Quinn', 'Ravi', 'Sibusiso', 'Thandi'];
const LAST = ['Naidoo', 'Botha', 'Dlamini', 'Pillay', 'Nkosi', 'van Wyk', 'Mokoena', 'Adams', 'Khumalo', 'Jacobs'];

const rule = { season: '2027', cutoffMonth: 12, cutoffDay: 31 };

function player(index: number): ClubMember {
  const birthYear = index < 18 ? 2018 : index < 40 ? 2016 : 2014;
  const month = String((index % 12) + 1).padStart(2, '0');
  const name = `${FIRST[index % FIRST.length]} ${LAST[index % LAST.length]}`;
  const squad = index < 10 ? `preview-player-${index + 1}` : null;
  const member: ClubMember = {
    id: `club-player-${index + 1}`,
    kind: 'player',
    name: squad ? (['Mateo Rossi', 'Axel Lindqvist', 'Julian Vance', 'Tariq Sterling', 'Kaelan Diaz', 'Leo De Jong', 'Noah Sinclair', 'Liam Vance', 'Sami Morales', 'Lucas Chen'][index] ?? name) : name,
    dateOfBirth: `${birthYear}-${month}-12`,
    gender: index % 2 === 0 ? 'boy' : 'girl',
    parentName: `Parent of ${name.split(' ')[0]}`,
    parentContact: `parent${index + 1}@example.test`,
    medicalNotes: index % 11 === 0 ? 'Asthma inhaler in the kit bag.' : '',
    status: index % 17 === 0 ? 'pending' : index % 19 === 0 ? 'lapsed' : 'active',
    season: '2027',
    ageGroup: null,
    ageOverrideReason: '',
    teamId: null,
    squadPlayerId: squad,
  };
  member.ageGroup = suggestedAgeGroup(member.dateOfBirth, rule);
  if (index === 3) {
    member.ageGroup = 'U11';
    member.ageOverrideReason = 'Playing up with the older group.';
  }
  return member;
}

export function demoClubOffice(): ClubOffice {
  const players = Array.from({ length: 60 }, (_, index) => player(index));
  const coaches: ClubMember[] = [
    ['coach-1', 'Naledi Mahlangu'],
    ['coach-2', 'Pieter Coetzee'],
    ['coach-3', 'Ayesha Patel'],
    ['coach-4', 'Sipho Ndlovu'],
    ['coach-5', 'Megan Fourie'],
    ['coach-6', 'Lebo Molefe'],
  ].map(([id, name]) => ({
    id: id ?? 'coach', kind: 'coach' as const, name: name ?? 'Coach', dateOfBirth: null, gender: 'unspecified' as const, parentName: '', parentContact: `${id}@example.test`,
    medicalNotes: '', status: 'active', season: '2027', ageGroup: null, ageOverrideReason: '', teamId: null, squadPlayerId: null,
  }));

  const teams = [
    { id: 'team-u9', name: 'U9', ageGroup: 'U9', targetSize: 12, headCoachId: 'coach-1', assistantIds: ['coach-2'] },
    { id: 'team-u11a', name: 'U11 A', ageGroup: 'U11', targetSize: 14, headCoachId: 'coach-3', assistantIds: ['coach-4'] },
    { id: 'team-u11b', name: 'U11 B', ageGroup: 'U11', targetSize: 14, headCoachId: 'coach-5', assistantIds: [] },
    { id: 'team-u13', name: 'U13', ageGroup: 'U13', targetSize: 16, headCoachId: null, assistantIds: ['coach-6'] },
  ];

  for (const member of players) {
    if (member.ageGroup === 'U9') member.teamId = 'team-u9';
    else if (member.ageGroup === 'U11') member.teamId = member.id.endsWith('1') || Number(member.id.split('-').pop()) % 2 === 0 ? 'team-u11a' : 'team-u11b';
    else if (member.ageGroup === 'U13') member.teamId = 'team-u13';
  }
  if (players[58]) players[58].teamId = null;
  if (players[59]) players[59].teamId = null;

  const fees = [
    { id: 'fee-reg', label: 'Registration', ageGroup: null, amountCents: 45000, dueDate: '2027-02-15' },
    { id: 'fee-term', label: 'Term subs', ageGroup: null, amountCents: 60000, dueDate: '2027-03-01' },
    { id: 'fee-kit', label: 'Kit', ageGroup: 'U11', amountCents: 35000, dueDate: '2027-02-28' },
  ];

  const ledger: LedgerEntry[] = [];
  players.forEach((member, index) => {
    ledger.push({ id: `inv-${member.id}`, memberId: member.id, kind: 'invoice', label: 'Registration and term subs', amountCents: 105000, date: '2027-01-10', reference: '', method: null });
    if (index % 3 === 0) {
      ledger.push({ id: `pay-${member.id}`, memberId: member.id, kind: 'payment', label: 'Payment', amountCents: 105000, date: '2027-01-20', reference: `EFT-${1000 + index}`, method: 'eft' });
    } else if (index % 3 === 1) {
      ledger.push({ id: `pay-${member.id}`, memberId: member.id, kind: 'payment', label: 'Part payment', amountCents: 45000, date: '2027-01-22', reference: `CASH-${index}`, method: 'cash' });
    }
    if (index % 10 === 0) {
      ledger.push({ id: `sib-${member.id}`, memberId: member.id, kind: 'discount', label: 'Sibling discount', amountCents: 10000, date: '2027-01-10', reference: '', method: null });
    }
  });

  return {
    season: '2027',
    rule,
    members: [...players, ...coaches],
    teams,
    coaches: [
      { memberId: 'coach-1', licence: 'SAFA C', licenceExpires: '2027-11-30' },
      { memberId: 'coach-2', licence: 'SAFA D', licenceExpires: '2026-12-15' },
      { memberId: 'coach-3', licence: 'SAFA B', licenceExpires: '2028-06-01' },
      { memberId: 'coach-4', licence: 'SAFA D', licenceExpires: '2027-08-20' },
      { memberId: 'coach-5', licence: 'SAFA C', licenceExpires: '2027-04-12' },
      { memberId: 'coach-6', licence: 'First aid', licenceExpires: '2027-09-01' },
    ],
    fees,
    ledger,
  };
}
