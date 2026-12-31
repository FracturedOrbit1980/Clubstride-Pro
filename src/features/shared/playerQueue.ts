import type { OutboxEntry } from '../../core/sync/outbox';
import { parseSquadRows, type SquadPlayerRow } from '../coach/attendance/squad';

/**
 * Overlay queued player writes on a squad snapshot. A coach who adds a player with no signal
 * must still see that player after leaving the screen, even if the club copy has not caught up.
 */
export function applyPlayerQueue(
  players: readonly SquadPlayerRow[],
  entries: readonly OutboxEntry[],
  teamId: string,
): SquadPlayerRow[] {
  let next = [...players];
  for (const entry of entries) {
    if (entry.table !== 'players') continue;
    if (entry.op !== 'upsert') {
      next = next.filter(player => player.id !== entry.rowId);
      continue;
    }
    if (entry.payload.team_id !== teamId) continue;
    const parsed = parseSquadRows([{
      id: entry.rowId,
      full_name: entry.payload.full_name,
      shirt_number: entry.payload.shirt_number,
      position_tag: entry.payload.position_tag ?? null,
      available: entry.payload.available !== false,
    }]);
    const row = parsed.players[0];
    if (!row) continue;
    next = [...next.filter(player => player.id !== row.id), row];
  }
  return next.sort((a, b) => a.shirt_number - b.shirt_number);
}
