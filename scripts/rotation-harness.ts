import { applySwap, planRotation, rotationMarks, suggestSubs } from '../src/features/coach/match/rotation';

async function main(): Promise<void> {
  const assert = (label: string, condition: boolean, extra?: unknown): void => {
    if (condition) console.log(`ok   ${label}`);
    else {
      console.error(`FAIL ${label}`, extra === undefined ? '' : JSON.stringify(extra));
      process.exitCode = 1;
    }
  };

  assert('a 10 minute interval marks every 10 minutes before full time', rotationMarks({ kind: 'every', minutes: 10 }, 40 * 60).join(',') === '600,1200,1800');
  assert('half time is one mark', rotationMarks({ kind: 'half' }, 40 * 60).join(',') === '1200');
  assert('quarters are three marks', rotationMarks({ kind: 'quarter' }, 40 * 60).join(',') === '600,1200,1800');

  let next = 0;
  const plan = planRotation({
    starters: ['gk', 'def', 'mid', 'fwd'],
    bench: ['def2', 'mid2'],
    players: [
      { id: 'gk', position: 'Goalkeeper' },
      { id: 'def', position: 'Defender' },
      { id: 'mid', position: 'Midfielder' },
      { id: 'fwd', position: 'Forward' },
      { id: 'def2', position: 'Defender' },
      { id: 'mid2', position: 'Midfielder' },
    ],
    interval: { kind: 'every', minutes: 10 },
    matchSeconds: 40 * 60,
    mintId: () => `p${++next}`,
  });
  assert('a rotation plan creates swaps', plan.length > 0, plan);
  assert('every planned swap names two different players', plan.every(swap => swap.outId !== swap.inId));
  assert('the first wave prefers a like-for-like defender', plan.some(swap => swap.atSeconds === 600 && swap.inId === 'def2' && swap.outId === 'def'), plan);
  assert('the rotation never brings an outfield player on for the keeper', plan.every(swap => swap.outId !== 'gk' && swap.inId !== 'gk'), plan);

  const suggestions = suggestSubs({
    onPitch: ['def', 'mid'],
    bench: ['def2', 'fwd2'],
    minutes: { def: 900, mid: 400, def2: 0, fwd2: 0 },
    players: [
      { id: 'def', position: 'Defender' },
      { id: 'mid', position: 'Midfielder' },
      { id: 'def2', position: 'Defender' },
      { id: 'fwd2', position: 'Forward' },
    ],
    appeared: new Set(['def', 'mid']),
  });
  assert('a player who has not come on is suggested first', suggestions[0]?.inId === 'def2' || suggestions[0]?.inId === 'fwd2', suggestions);
  assert('the defender with more minutes is the like-for-like player to come off', suggestions.some(item => item.inId === 'def2' && item.outId === 'def'), suggestions);
  assert('a forward is not suggested on for a player in another position', !suggestions.some(item => item.inId === 'fwd2'), suggestions);
  const keeperSafe = suggestSubs({
    onPitch: ['gk', 'fwd'],
    bench: ['fwd2'],
    minutes: { gk: 600, fwd: 600, fwd2: 0 },
    players: [
      { id: 'gk', position: 'Goalkeeper' },
      { id: 'fwd', position: 'Forward' },
      { id: 'fwd2', position: 'Forward' },
    ],
    appeared: new Set(['gk', 'fwd']),
  });
  assert('a waiting forward comes on for the forward, not the keeper', keeperSafe.length === 1 && keeperSafe[0]?.outId === 'fwd' && keeperSafe[0]?.inId === 'fwd2', keeperSafe);

  assert('a swap puts the bench player on the pitch', applySwap(['def', 'mid'], 'def', 'def2').join(',') === 'def2,mid');
  assert('a swap ignores a player who is already on', applySwap(['def', 'mid'], 'def', 'mid').join(',') === 'def,mid');
}

export const done = main();
