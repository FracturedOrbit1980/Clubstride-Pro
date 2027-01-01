import {
  benchFromSquad,
  customFormation,
  defaultFormation,
  fitsSlot,
  placePlayer,
  presetsFor,
  remapToFormation,
  roleForPosition,
} from '../src/features/coach/match/formation';

async function main(): Promise<void> {
  const assert = (label: string, condition: boolean, extra?: unknown): void => {
    if (condition) console.log(`ok   ${label}`);
    else {
      console.error(`FAIL ${label}`, extra === undefined ? '' : JSON.stringify(extra));
      process.exitCode = 1;
    }
  };

  const seven = presetsFor(7);
  assert('7v7 offers 2-3-1, 3-2-1 and 2-1-2-1', seven.map(item => item.name).join(',') === '2-3-1,3-2-1,2-1-2-1');
  assert('every 7v7 preset has seven slots including a keeper', seven.every(item => item.slots.length === 7 && item.slots.some(slot => slot.role === 'GK')));
  assert('9v9 offers 3-3-2 and 3-2-3', presetsFor(9).some(item => item.name === '3-3-2') && presetsFor(9).some(item => item.name === '3-2-3'));
  assert('11v11 offers 4-3-3, 4-4-2, 4-2-3-1 and 3-5-2', ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2'].every(name => presetsFor(11).some(item => item.name === name)));
  assert('5v5 presets fill five slots', presetsFor(5).every(item => item.slots.length === 5));

  const custom = customFormation(7, 3, 2, 1);
  assert('a custom 7v7 layout is accepted when the rows add up', custom?.slots.length === 7 && custom.name === 'Custom 3-2-1');
  assert('a custom layout is refused when the rows do not add up', customFormation(7, 3, 3, 1) === null);

  assert('a goalkeeper fits the keeper slot', fitsSlot('Goalkeeper', 'GK'));
  assert('a forward does not fit a defender slot', !fitsSlot('Forward', 'DEF'));
  assert('an unknown position has no role', roleForPosition('Utility') === null);

  const placed = placePlayer(placePlayer({}, 'GK', 'mateo'), 'D1', 'mateo');
  assert('placing a player in a new slot moves them off the old one', placed.D1 === 'mateo' && placed.GK === undefined, placed);
  assert('players left off the pitch are the bench', benchFromSquad(['a', 'b', 'c'], { GK: 'a' }).join(',') === 'b,c');

  const formation = defaultFormation(7);
  const remapped = remapToFormation(
    ['gk', 'def', 'mid', 'fwd'],
    formation.slots,
    id => (id === 'gk' ? 'Goalkeeper' : id === 'def' ? 'Defender' : id === 'mid' ? 'Midfielder' : 'Forward'),
  );
  const slotOf = (playerId: string) => formation.slots.find(slot => remapped[slot.id] === playerId);
  assert('a formation change keeps the keeper in goal', slotOf('gk')?.role === 'GK', remapped);
  assert('a formation change keeps a defender in a defensive slot', slotOf('def')?.role === 'DEF', remapped);
  assert('a formation change keeps every on-pitch player', Object.values(remapped).sort().join(',') === 'def,fwd,gk,mid');
}

export const done = main();
