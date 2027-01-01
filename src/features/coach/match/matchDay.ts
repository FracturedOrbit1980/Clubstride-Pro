import type { PeriodLabel } from '../../../core/sync/contracts';
import type { MatchStatus } from '../../../core/sync/matchSync';
import type { FormationSlot } from './formation';
import type { MatchPhase, PeriodShape } from './clock';
import type { PlannedSwap, SubInterval } from './rotation';

export type HomeAway = 'home' | 'away';
export type ListedAs = 'starter' | 'bench';

export type TeamFormat = 5 | 7 | 9 | 11;

export const TEAM_FORMATS: readonly TeamFormat[] = [5, 7, 9, 11];

export const isTeamFormat = (value: unknown): value is TeamFormat =>
  value === 5 || value === 7 || value === 9 || value === 11;

export interface FixtureDraft {
  opponentName: string;
  matchDate: string;
  kickoffTime: string;
  homeAway: HomeAway;
  venue: string;
  teamFormat: TeamFormat;
}

export interface MatchEventRecord {
  id: string;
  kind: 'goal' | 'assist' | 'substitution' | 'card_yellow' | 'card_red';
  actorPlayerId: string;
  secondPlayerId: string | null;
  linkEventId: string | null;
  periodLabel: PeriodLabel;
  matchTimeSeconds: number;
  recordedAt: string;
}

export interface LiveMatch {
  id: string;
  teamId: string;
  opponentName: string;
  matchDate: string;
  kickoffAt: string | null;
  venue: string;
  homeAway: HomeAway;
  teamFormat: TeamFormat;
  status: MatchStatus;
  periodLabel: PeriodLabel;
  durationSeconds: number;
  teamGoals: number;
  opponentGoals: number;
  endedAt: string | null;
  recordedAt: string;
  clockStartedAt: string | null;
  elapsedBeforeRun: number;
  starters: string[];
  bench: string[];
  lineupIds: Record<string, string>;
  onPitch: string[];
  events: MatchEventRecord[];
  subInterval: SubInterval;
  planMinutes: number;
  rotation: PlannedSwap[];
  snoozeUntil: number;
  formationName: string;
  slots: FormationSlot[];
  assignments: Record<string, string>;
  halfMinutes: number;
  periodShape: PeriodShape;
  phase: MatchPhase;
  periodIndex: number;
  periodStartElapsed: number;
  captainId: string | null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

export const validateFixture = (draft: FixtureDraft): string | null => {
  if (!draft.opponentName.trim()) return 'Enter the opponent.';
  if (!ISO_DATE.test(draft.matchDate)) return 'Use a date like 2026-12-30.';
  if (draft.kickoffTime && !TIME.test(draft.kickoffTime)) return 'Use a kick-off time like 10:30.';
  if (draft.homeAway !== 'home' && draft.homeAway !== 'away') return 'Pick home or away.';
  if (draft.venue.trim().length > 120) return 'Use a shorter venue name.';
  return null;
};

export const kickoffIso = (date: string, time: string): string | null => {
  if (!ISO_DATE.test(date) || !TIME.test(time)) return null;
  const stamp = new Date(`${date}T${time}:00`);
  return Number.isNaN(stamp.getTime()) ? null : stamp.toISOString();
};

export const formatClock = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${rest.toString().padStart(2, '0')}`;
};

export const liveSeconds = (match: LiveMatch, now = Date.now()): number => {
  if (match.status === 'completed') return match.durationSeconds;
  if (match.status !== 'in_progress' || !match.clockStartedAt) return match.elapsedBeforeRun;
  const started = Date.parse(match.clockStartedAt);
  if (Number.isNaN(started)) return match.elapsedBeforeRun;
  return match.elapsedBeforeRun + Math.max(0, Math.floor((now - started) / 1000));
};

/** Playing seconds from the line-up, the substitution log and the final whistle. */
export const minutesFromEvents = (
  starters: readonly string[],
  bench: readonly string[],
  events: readonly MatchEventRecord[],
  durationSeconds: number,
): Record<string, number> => {
  const played: Record<string, number> = {};
  for (const id of [...starters, ...bench]) played[id] = 0;
  const onPitch = new Set(starters);
  let mark = 0;
  const ordered = [...events]
    .filter(event => event.kind === 'substitution')
    .sort((a, b) => a.matchTimeSeconds - b.matchTimeSeconds || a.recordedAt.localeCompare(b.recordedAt));
  for (const event of ordered) {
    const at = Math.max(mark, Math.min(durationSeconds, event.matchTimeSeconds));
    for (const id of onPitch) played[id] = (played[id] ?? 0) + (at - mark);
    mark = at;
    if (event.secondPlayerId) onPitch.delete(event.secondPlayerId);
    onPitch.add(event.actorPlayerId);
  }
  for (const id of onPitch) played[id] = (played[id] ?? 0) + Math.max(0, durationSeconds - mark);
  return played;
};

export const withMatchDefaults = (match: LiveMatch): LiveMatch => ({
  ...match,
  teamFormat: isTeamFormat(match.teamFormat) ? match.teamFormat : 7,
  subInterval: match.subInterval ?? { kind: 'every', minutes: 10 },
  planMinutes: typeof match.planMinutes === 'number' && match.planMinutes > 0 ? match.planMinutes : 40,
  rotation: Array.isArray(match.rotation) ? match.rotation : [],
  snoozeUntil: typeof match.snoozeUntil === 'number' ? match.snoozeUntil : 0,
  formationName: typeof match.formationName === 'string' && match.formationName ? match.formationName : '2-3-1',
  slots: Array.isArray(match.slots) ? match.slots : [],
  assignments: match.assignments && typeof match.assignments === 'object' ? match.assignments : {},
  halfMinutes: typeof match.halfMinutes === 'number' && match.halfMinutes > 0 ? match.halfMinutes : 20,
  periodShape: match.periodShape === 'quarters' ? 'quarters' : 'halves',
  phase: match.phase ?? (match.status === 'completed' ? 'full' : match.status === 'scheduled' ? 'scheduled' : 'first'),
  periodIndex: typeof match.periodIndex === 'number' && match.periodIndex > 0 ? match.periodIndex : 1,
  periodStartElapsed: typeof match.periodStartElapsed === 'number' ? match.periodStartElapsed : 0,
  captainId: typeof match.captainId === 'string' ? match.captainId : null,
});

export const emptyLiveMatch = (input: {
  id: string;
  teamId: string;
  opponentName: string;
  matchDate: string;
  kickoffAt: string | null;
  venue: string;
  homeAway: HomeAway;
  teamFormat?: TeamFormat;
  recordedAt: string;
}): LiveMatch => ({
  ...input,
  teamFormat: input.teamFormat ?? 7,
  status: 'scheduled',
  periodLabel: '1st Half',
  durationSeconds: 0,
  teamGoals: 0,
  opponentGoals: 0,
  endedAt: null,
  clockStartedAt: null,
  elapsedBeforeRun: 0,
  starters: [],
  bench: [],
  lineupIds: {},
  onPitch: [],
  events: [],
  subInterval: { kind: 'every', minutes: 10 },
  planMinutes: 40,
  rotation: [],
  snoozeUntil: 0,
  formationName: '2-3-1',
  slots: [],
  assignments: {},
  halfMinutes: 20,
  periodShape: 'halves',
  phase: 'scheduled',
  periodIndex: 1,
  periodStartElapsed: 0,
  captainId: null,
});
