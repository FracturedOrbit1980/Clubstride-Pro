import { minutesFromEvents, type MatchEventRecord } from './matchDay';
import { applySwap, pitchFromEvents, suggestSubs, type SquadPlayer, type SubSuggestion } from './rotation';

export interface SubState {
  starters: string[];
  bench: string[];
  onPitch: string[];
  assignments: Record<string, string>;
  events: MatchEventRecord[];
  format: number;
}

export function swapPitchPlayers(assignments: Record<string, string>, firstId: string, secondId: string): Record<string, string> {
  const firstSlot = Object.entries(assignments).find(([, playerId]) => playerId === firstId)?.[0];
  const secondSlot = Object.entries(assignments).find(([, playerId]) => playerId === secondId)?.[0];
  if (!firstSlot || !secondSlot) return { ...assignments };
  return { ...assignments, [firstSlot]: secondId, [secondSlot]: firstId };
}

export function makeSub(state: SubState, outId: string, inId: string, atSeconds: number, recordedAt: string, id: string): SubState | null {
  if (!state.onPitch.includes(outId) || state.onPitch.includes(inId)) return null;
  if (state.onPitch.length > state.format) return null;
  const slotId = Object.entries(state.assignments).find(([, playerId]) => playerId === outId)?.[0];
  const assignments = { ...state.assignments };
  if (slotId) assignments[slotId] = inId;
  return {
    ...state,
    onPitch: applySwap(state.onPitch, outId, inId),
    assignments,
    events: [...state.events, {
      id,
      kind: 'substitution',
      actorPlayerId: inId,
      secondPlayerId: outId,
      linkEventId: null,
      periodLabel: '1st Half',
      matchTimeSeconds: atSeconds,
      recordedAt,
    }],
  };
}

export function undoLastSub(state: SubState): SubState {
  const last = [...state.events].reverse().find(event => event.kind === 'substitution');
  if (!last) return state;
  const events = state.events.filter(event => !(event.kind === 'substitution' && event.recordedAt === last.recordedAt && event.matchTimeSeconds === last.matchTimeSeconds));
  const onPitch = pitchFromEvents(state.starters, events);
  const assignments: Record<string, string> = {};
  const slots = Object.keys(state.assignments);
  onPitch.forEach((playerId, index) => {
    const slot = slots[index];
    if (slot) assignments[slot] = playerId;
  });
  return { ...state, events, onPitch, assignments };
}

export function availableSuggestions(input: {
  onPitch: readonly string[];
  bench: readonly string[];
  minutes: Record<string, number>;
  players: readonly (SquadPlayer & { available?: boolean })[];
  appeared: ReadonlySet<string>;
}): SubSuggestion[] {
  const unavailable = new Set(input.players.filter(player => player.available === false).map(player => player.id));
  return suggestSubs({
    ...input,
    onPitch: input.onPitch.filter(id => !unavailable.has(id)),
    bench: input.bench.filter(id => !unavailable.has(id) && !input.onPitch.includes(id)),
  });
}

export function plannedStillDue(
  plan: readonly { outId: string; inId: string; atSeconds: number }[],
  onPitch: readonly string[],
  clock: number,
): { outId: string; inId: string; atSeconds: number }[] {
  return plan.filter(swap => swap.atSeconds <= clock && onPitch.includes(swap.outId) && !onPitch.includes(swap.inId));
}

export function minutesBalance(state: SubState, durationSeconds: number): { total: number; expected: number } {
  const played = minutesFromEvents(state.starters, state.bench, state.events, durationSeconds);
  const total = Object.values(played).reduce((sum, seconds) => sum + seconds, 0);
  return { total, expected: durationSeconds * state.starters.length };
}

export function canComeOn(state: SubState, playerId: string, available: boolean): boolean {
  return available && !state.onPitch.includes(playerId) && state.onPitch.length <= state.format;
}
