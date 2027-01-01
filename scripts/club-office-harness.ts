import { demoClubOffice } from '../src/features/admin/club/demoOffice';
import { ageMismatch, balanceTeams, ledgerTotals, memberBalance, parseMemberCsv, playingAge, suggestedAgeGroup } from '../src/features/admin/club/office';

async function main(): Promise<void> {
  const assert = (label: string, condition: boolean, extra?: unknown): void => {
    if (condition) console.log(`ok   ${label}`);
    else {
      console.error(`FAIL ${label}`, extra === undefined ? '' : JSON.stringify(extra));
      process.exitCode = 1;
    }
  };

  const rule = { season: '2027', cutoffMonth: 12, cutoffDay: 31 };
  assert('a December cutoff keeps season year minus birth year', playingAge('2018-06-12', rule) === 9);
  assert('a birthday after the cutoff drops one year', playingAge('2018-06-12', { season: '2027', cutoffMonth: 1, cutoffDay: 1 }) === 8);
  assert('a 2018 birthday suggests U9 for the 2027 season', suggestedAgeGroup('2018-06-12', rule) === 'U9');
  assert('an adult birthday suggests Seniors', suggestedAgeGroup('2000-01-01', rule) === 'Seniors');

  const office = demoClubOffice();
  const players = office.members.filter(member => member.kind === 'player');
  assert('the demo club has about 60 players', players.length === 60, players.length);
  assert('the demo club has 6 coaches', office.members.filter(member => member.kind === 'coach').length === 6);
  assert('a playing-up override is flagged as a mismatch', office.members.some(member => ageMismatch(member, office.rule)));

  const balanced = balanceTeams(players, office.teams, 'U11');
  assert('auto-balance only places unallocated players', Object.keys(balanced).every(id => players.find(player => player.id === id)?.teamId === null), balanced);

  const sample = players[1];
  const balance = memberBalance(sample.id, office.ledger);
  assert('a part payment leaves an outstanding balance', balance.outstanding === balance.invoiced - balance.paid && balance.outstanding > 0, balance);
  const totals = ledgerTotals(office.members, office.ledger, '2027-04-01', office.fees);
  assert('the dashboard counts collected and outstanding fees', totals.collected > 0 && totals.outstanding > 0, totals);
  assert('overdue follows the fee due date', totals.overdue === totals.outstanding, totals);

  const imported = parseMemberCsv('name,date_of_birth,gender,parent_name,parent_contact,medical_notes,status,season\nLebo M,2017-03-02,girl,Pat M,pat@example.test,,pending,2027', '2027');
  assert('a CSV row becomes a pending player', imported[0]?.name === 'Lebo M' && imported[0]?.status === 'pending', imported);
}

export const done = main();
