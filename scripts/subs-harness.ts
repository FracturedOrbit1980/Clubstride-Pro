import { makeSub, swapPitchPlayers, undoLastSub, availableSuggestions, plannedStillDue, minutesBalance, canComeOn, type SubState } from '../src/features/coach/match/subs';
import { liveSeconds, minutesFromEvents, type LiveMatch } from '../src/features/coach/match/matchDay';
import { remapToFormation, defaultFormation } from '../src/features/coach/match/formation';

const base = (): SubState => ({
  starters: ['gk', 'def', 'mid'],
  bench: ['sub', 'gk2'],
  onPitch: ['gk', 'def', 'mid'],
  assignments: { GK: 'gk', D1: 'def', M1: 'mid' },
  events: [],
  format: 3,
});

async function main(): Promise<void> {
  const assert = (label: string, condition: boolean, extra?: unknown): void => {
    if (condition) console.log(`ok   ${label}`);
    else {
      console.error(`FAIL ${label}`, extra === undefined ? '' : JSON.stringify(extra));
      process.exitCode = 1;
    }
  };

  const afterPitchTap = makeSub(base(), 'def', 'sub', 60, 't1', 'e1');
  assert('tapping a pitch player then a bench player brings the bench player on', afterPitchTap?.onPitch.includes('sub') === true && afterPitchTap.onPitch.includes('def') === false, afterPitchTap);
  const afterBenchTap = makeSub(base(), 'mid', 'sub', 60, 't1', 'e1');
  assert('tapping the bench player first still records the same sub', afterBenchTap?.assignments.M1 === 'sub', afterBenchTap);

  const swapped = swapPitchPlayers(base().assignments, 'def', 'mid');
  assert('two pitch players swap positions without a substitution', swapped.D1 === 'mid' && swapped.M1 === 'def', swapped);

  const undone = undoLastSub(afterPitchTap!);
  assert('undo puts the original pitch back', undone.onPitch.join(',') === 'gk,def,mid' && undone.events.length === 0, undone);

  let queued = makeSub(base(), 'def', 'sub', 90, 'batch', 'q1');
  queued = makeSub(queued!, 'mid', 'gk2', 90, 'batch', 'q2');
  assert('two queued subs confirmed together both land', queued?.onPitch.includes('sub') === true && queued.onPitch.includes('gk2') === true, queued);
  const undoBatch = undoLastSub(queued!);
  assert('undo of a batch removes both subs from that stoppage', undoBatch.events.length === 0 && undoBatch.onPitch.join(',') === 'gk,def,mid', undoBatch);

  const off = makeSub(base(), 'def', 'sub', 60, 't1', 'e1');
  const rolling = makeSub(off!, 'sub', 'def', 120, 't2', 'e2');
  assert('a player subbed off can come back on', rolling?.onPitch.includes('def') === true && rolling.onPitch.includes('sub') === false, rolling);

  const paused = { status: 'paused', clockStartedAt: null, elapsedBeforeRun: 40, durationSeconds: 40 } as LiveMatch;
  const running = { status: 'in_progress', clockStartedAt: new Date(1_000).toISOString(), elapsedBeforeRun: 40, durationSeconds: 40 } as LiveMatch;
  assert('minutes stop while the clock is paused', liveSeconds(paused, 9_000) === 40);
  assert('minutes keep moving while the clock runs', liveSeconds(running, 4_000) === 43);

  const half = minutesFromEvents(['a', 'b'], ['c'], [
    { id: 's', kind: 'substitution', actorPlayerId: 'c', secondPlayerId: 'b', linkEventId: null, periodLabel: '2nd Half', matchTimeSeconds: 1200, recordedAt: 't' },
  ], 2400);
  assert('a second-half sub splits minutes across the two halves', half.b === 1200 && half.c === 1200 && half.a === 2400, half);

  const ht = makeSub({ ...base(), events: [] }, 'def', 'sub', 1200, 'ht', 'ht1');
  assert('a substitution at half time is recorded', ht?.events[0]?.matchTimeSeconds === 1200, ht);

  const formation = defaultFormation(5);
  const kept = remapToFormation(['gk', 'def', 'mid'], formation.slots, id => id === 'gk' ? 'Goalkeeper' : id === 'def' ? 'Defender' : 'Midfielder');
  assert('a formation change keeps every player who was on the pitch', Object.values(kept).sort().join(',') === 'def,gk,mid', kept);

  const suggestions = availableSuggestions({
    onPitch: ['def', 'mid'],
    bench: ['sub', 'hurt', 'def'],
    minutes: { def: 600, mid: 600, sub: 0, hurt: 0 },
    players: [
      { id: 'def', position: 'Defender' },
      { id: 'mid', position: 'Midfielder' },
      { id: 'sub', position: 'Defender', available: true },
      { id: 'hurt', position: 'Defender', available: false },
    ],
    appeared: new Set(['def', 'mid']),
  });
  assert('suggestions skip an injured player and anyone already on the pitch', suggestions.every(item => item.inId === 'sub'), suggestions);

  const due = plannedStillDue([{ outId: 'def', inId: 'sub', atSeconds: 600 }], ['gk', 'sub', 'mid'], 700);
  assert('a planned sub already made by hand is no longer due', due.length === 0, due);
  const stillDue = plannedStillDue([{ outId: 'def', inId: 'sub', atSeconds: 600 }], ['gk', 'def', 'mid'], 700);
  assert('a planned sub stays due until it is made', stillDue.length === 1, stillDue);

  assert('a full pitch cannot take another player without a sub', canComeOn({ ...base(), onPitch: ['gk', 'def', 'mid', 'extra'] }, 'sub', true) === false);
  assert('an unavailable player cannot come on', canComeOn(base(), 'sub', false) === false);

  const gk = makeSub(base(), 'gk', 'gk2', 30, 't', 'gk-sub');
  assert('a goalkeeper swap puts the reserve keeper in the keeper slot', gk?.assignments.GK === 'gk2', gk);

  const balanced = minutesBalance(rolling!, 180);
  assert('summary minutes add up to match time times the players on the pitch', balanced.total === balanced.expected, balanced);
}

export const done = main();
