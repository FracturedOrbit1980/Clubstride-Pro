export type SubInterval =
  | { kind: 'every'; minutes: 5 | 10 | 15 }
  | { kind: 'half' }
  | { kind: 'quarter' };

export interface PlannedSwap {
  id: string;
  atSeconds: number;
  outId: string;
  inId: string;
}

export interface SquadPlayer {
  id: string;
  position: string | null;
}

const roleOf = (value: string | null): string | null => {
  if (!value) return null;
  const key = value.trim().toLowerCase();
  if (key === 'gk' || key === 'goalkeeper' || key === 'keeper') return 'gk';
  if (key === 'def' || key === 'defender' || key === 'defence' || key === 'defense') return 'def';
  if (key === 'mid' || key === 'midfielder' || key === 'midfield') return 'mid';
  if (key === 'fwd' || key === 'forward' || key === 'striker' || key === 'attacker') return 'fwd';
  return key;
};

const samePosition = (left: string | null, right: string | null): boolean => {
  const a = roleOf(left);
  const b = roleOf(right);
  return Boolean(a && b && a === b);
};

/** Times a rotation wave is due, not counting kick-off or the final whistle. */
export function rotationMarks(interval: SubInterval, matchSeconds: number): number[] {
  const length = Math.max(60, Math.floor(matchSeconds));
  if (interval.kind === 'half') return [Math.floor(length / 2)];
  if (interval.kind === 'quarter') return [1, 2, 3].map(step => Math.floor((length * step) / 4));
  const step = interval.minutes * 60;
  const marks: number[] = [];
  for (let at = step; at < length; at += step) marks.push(at);
  return marks;
}

const project = (
  onPitch: readonly string[],
  minutes: Record<string, number>,
  from: number,
  to: number,
): void => {
  const span = Math.max(0, to - from);
  for (const id of onPitch) minutes[id] = (minutes[id] ?? 0) + span;
};

/**
 * Build a rotation so bench players come on and the minutes stay close.
 * Each wave swaps the on-pitch player with the most minutes for the bench player
 * with the fewest, preferring the same position.
 */
export function planRotation(input: {
  starters: readonly string[];
  bench: readonly string[];
  players: readonly SquadPlayer[];
  interval: SubInterval;
  matchSeconds: number;
  mintId: () => string;
}): PlannedSwap[] {
  const positionOf = (id: string): string | null => input.players.find(player => player.id === id)?.position ?? null;
  const squad = [...input.starters, ...input.bench];
  const minutes: Record<string, number> = {};
  for (const id of squad) minutes[id] = 0;
  let onPitch = [...input.starters];
  let bench = [...input.bench];
  const swaps: PlannedSwap[] = [];
  let mark = 0;
  const marks = [...rotationMarks(input.interval, input.matchSeconds), input.matchSeconds];

  for (const at of marks) {
    project(onPitch, minutes, mark, at);
    mark = at;
    if (at >= input.matchSeconds || bench.length === 0 || onPitch.length === 0) continue;

    const waves = Math.min(bench.length, onPitch.length);
    for (let index = 0; index < waves; index += 1) {
      const waiting = [...bench].sort((a, b) => (minutes[a] ?? 0) - (minutes[b] ?? 0) || a.localeCompare(b));
      const ranked = [...onPitch].sort((a, b) => (minutes[b] ?? 0) - (minutes[a] ?? 0) || a.localeCompare(b));
      const off = ranked.find(id => waiting.some(candidate => samePosition(positionOf(candidate), positionOf(id))));
      if (!off) break;
      const fit = waiting.find(id => samePosition(positionOf(id), positionOf(off)));
      if (!fit) break;
      if ((minutes[off] ?? 0) - (minutes[fit] ?? 0) < 60 && index > 0) break;
      swaps.push({ id: input.mintId(), atSeconds: at, outId: off, inId: fit });
      onPitch = onPitch.map(id => (id === off ? fit : id));
      bench = bench.map(id => (id === fit ? off : id));
    }
  }
  return swaps;
}

export interface SubSuggestion {
  outId: string;
  inId: string;
  reason: string;
}

/** Who to bring off and on, using minutes, position, and who has not played yet. */
export function suggestSubs(input: {
  onPitch: readonly string[];
  bench: readonly string[];
  minutes: Record<string, number>;
  players: readonly SquadPlayer[];
  appeared: ReadonlySet<string>;
}): SubSuggestion[] {
  const positionOf = (id: string): string | null => input.players.find(player => player.id === id)?.position ?? null;
  const takenOff = new Set<string>();
  const takenOn = new Set<string>();
  const suggestions: SubSuggestion[] = [];
  const benchOrder = [...input.bench].sort((a, b) => {
    const aNew = input.appeared.has(a) ? 1 : 0;
    const bNew = input.appeared.has(b) ? 1 : 0;
    if (aNew !== bNew) return aNew - bNew;
    return (input.minutes[a] ?? 0) - (input.minutes[b] ?? 0) || a.localeCompare(b);
  });

  for (const inId of benchOrder) {
    if (suggestions.length >= 3) break;
    const candidates = input.onPitch
      .filter(id => !takenOff.has(id))
      .sort((a, b) => (input.minutes[b] ?? 0) - (input.minutes[a] ?? 0) || a.localeCompare(b));
    const fit = candidates.find(id => samePosition(positionOf(id), positionOf(inId)));
    if (!fit || takenOn.has(inId)) continue;
    if ((input.minutes[fit] ?? 0) <= (input.minutes[inId] ?? 0) && input.appeared.has(inId)) continue;
    takenOff.add(fit);
    takenOn.add(inId);
    const why = !input.appeared.has(inId)
      ? 'has not come on yet'
      : samePosition(positionOf(fit), positionOf(inId))
        ? 'same position, fewer minutes'
        : 'fewer minutes';
    suggestions.push({ outId: fit, inId, reason: why });
  }
  return suggestions;
}

export function applySwap(onPitch: readonly string[], outId: string, inId: string): string[] {
  if (!onPitch.includes(outId) || onPitch.includes(inId)) return [...onPitch];
  return onPitch.map(id => (id === outId ? inId : id));
}

export function playersWhoAppeared(starters: readonly string[], events: readonly { kind: string; actorPlayerId: string }[]): Set<string> {
  const seen = new Set(starters);
  for (const event of events) {
    if (event.kind === 'substitution') seen.add(event.actorPlayerId);
  }
  return seen;
}

export function pitchFromEvents(
  starters: readonly string[],
  events: readonly { kind: string; actorPlayerId: string; secondPlayerId: string | null; matchTimeSeconds: number; recordedAt: string }[],
): string[] {
  let onPitch = [...starters];
  const ordered = [...events]
    .filter(event => event.kind === 'substitution')
    .sort((a, b) => a.matchTimeSeconds - b.matchTimeSeconds || a.recordedAt.localeCompare(b.recordedAt));
  for (const event of ordered) {
    if (event.secondPlayerId) onPitch = applySwap(onPitch, event.secondPlayerId, event.actorPlayerId);
  }
  return onPitch;
}
