import { layoutFromSize } from '../src/features/shared/layoutSize';
import { inviteCodeFromUrl, isInviteCode, parseInviteRows } from '../src/features/shared/inviteCodes';
import { formatClock, minutesFromEvents, validateFixture } from '../src/features/coach/match/matchDay';
import { cardOverall, cardStats } from '../src/features/coach/player/cardStats';
import { cardTier } from '../src/features/coach/player/cardTier';

async function main(): Promise<void> {
  const assert = (label: string, condition: boolean, extra?: unknown): void => {
    if (condition) console.log(`ok   ${label}`);
    else {
      console.error(`FAIL ${label}`, extra === undefined ? '' : JSON.stringify(extra));
      process.exitCode = 1;
    }
  };

  const phone = layoutFromSize(360, 640);
  const tablet = layoutFromSize(800, 1280);
  const landscape = layoutFromSize(1280, 800);
  const desktop = layoutFromSize(1440, 900);
  assert('a small phone stays a single column', phone.phone && !phone.split && !phone.sideNav);
  assert('an 800-wide tablet uses master-detail', tablet.split && !tablet.sideNav);
  assert('tablet landscape still splits', landscape.split && landscape.landscape);
  assert('desktop uses a side rail and a max content width', desktop.sideNav && desktop.contentMax === 1180);

  assert('an invite code ignores spaces and case', isInviteCode('ab cd 2345'));
  assert('an invite link is read from the query', inviteCodeFromUrl('https://example.test/?invite=ABCD2345') === 'ABCD2345');
  const invites = parseInviteRows(
    [{ id: 'i1', team_id: 't1', invite_role: 'parent', code: 'ABCD2345', expires_at: '2027-01-06T00:00:00.000Z', use_count: 0, max_uses: 1, revoked_at: null }],
    [{ invite_id: 'i1', player_id: 'p1' }],
  );
  assert('a parent invite keeps the child ids', invites[0]?.playerIds[0] === 'p1');

  assert('a fixture needs an opponent', validateFixture({ opponentName: '', matchDate: '2026-12-30', kickoffTime: '10:30', homeAway: 'home', venue: '' }) !== null);
  assert('a complete fixture is accepted', validateFixture({ opponentName: 'Rovers', matchDate: '2026-12-30', kickoffTime: '10:30', homeAway: 'away', venue: 'Park' }) === null);
  assert('the clock prints minutes and seconds', formatClock(75) === '1:15');

  const minutes = minutesFromEvents(
    ['a', 'b'],
    ['c'],
    [{ id: 'e1', kind: 'substitution', actorPlayerId: 'c', secondPlayerId: 'b', linkEventId: null, periodLabel: '1st Half', matchTimeSeconds: 600, recordedAt: '2026-12-30T10:10:00.000Z' }],
    1200,
  );
  assert('a starter who stays on plays the whole match', minutes.a === 1200, minutes);
  assert('a substituted player stops at the change', minutes.b === 600, minutes);
  assert('a substitute plays from the change to full time', minutes.c === 600, minutes);

  const stats = cardStats({ pace_speed: 5, shooting_finishing: 1 });
  assert('a top pace rating becomes 99 on the card', stats.find(stat => stat.key === 'PAC')?.value === 99);
  assert('a missing defending rating stays blank', stats.find(stat => stat.key === 'DEF')?.value === null);
  assert('the card overall ignores blank stats', cardOverall(stats) === 50, cardOverall(stats));
  assert('an unrated card is bronze', cardTier(null) === 'bronze');
  assert('64 is still bronze', cardTier(64) === 'bronze');
  assert('65 is silver', cardTier(65) === 'silver');
  assert('75 is gold', cardTier(75) === 'gold');
  assert('85 is the Clubstride special', cardTier(85) === 'special');
}

export const done = main();
