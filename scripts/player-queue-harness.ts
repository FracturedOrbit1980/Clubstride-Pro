import assert from 'node:assert/strict';
import type { OutboxEntry } from '../src/core/sync/outbox';
import { applyPlayerQueue } from '../src/features/shared/playerQueue';
import type { SquadPlayerRow } from '../src/features/coach/attendance/squad';

const player = (id: string, shirt: number, name: string): SquadPlayerRow => ({
  id,
  full_name: name,
  shirt_number: shirt,
  position_tag: 'Midfielder',
  available: true,
});

const entry = (partial: Partial<OutboxEntry> & Pick<OutboxEntry, 'rowId' | 'op' | 'payload'>): OutboxEntry => ({
  seq: 1,
  table: 'players',
  recordedAt: '2026-12-30T12:00:00.000Z',
  requiresRowId: null,
  attempts: 0,
  nextRetryAtMs: 0,
  blocked: false,
  lastError: null,
  ...partial,
});

export const done = (() => {
  const squad = [player('a', 1, 'Alex'), player('b', 7, 'Sam')];
  const added = applyPlayerQueue(squad, [
    entry({
      rowId: 'c',
      op: 'upsert',
      payload: { team_id: 'team-a', full_name: 'Casey', shirt_number: 9, position_tag: 'Forward', available: true },
    }),
  ], 'team-a');
  assert.equal(added.length, 3);
  assert.equal(added[2]?.full_name, 'Casey');

  const renamed = applyPlayerQueue(squad, [
    entry({
      rowId: 'b',
      op: 'upsert',
      payload: { team_id: 'team-a', full_name: 'Samuel', shirt_number: 7, position_tag: 'Midfielder', available: true },
    }),
  ], 'team-a');
  assert.equal(renamed.find(row => row.id === 'b')?.full_name, 'Samuel');

  const removed = applyPlayerQueue(squad, [
    entry({ rowId: 'a', op: 'tombstone', payload: {} }),
  ], 'team-a');
  assert.deepEqual(removed.map(row => row.id), ['b']);

  const otherTeam = applyPlayerQueue(squad, [
    entry({
      rowId: 'z',
      op: 'upsert',
      payload: { team_id: 'team-b', full_name: 'Other', shirt_number: 4, position_tag: 'Defender', available: true },
    }),
  ], 'team-a');
  assert.equal(otherTeam.length, 2);

  console.log('all player queue checks passed');
})();
