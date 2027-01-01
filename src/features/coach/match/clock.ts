import type { TeamFormat } from './matchDay';

export type PeriodShape = 'halves' | 'quarters';
export type MatchPhase = 'scheduled' | 'first' | 'break' | 'second' | 'full';

export const defaultHalfMinutes = (format: TeamFormat): number => (format <= 7 ? 20 : 25);

export const periodLengthSeconds = (halfMinutes: number, shape: PeriodShape): number =>
  Math.max(60, Math.round((shape === 'quarters' ? halfMinutes / 2 : halfMinutes) * 60));

export const phaseLabel = (phase: MatchPhase, shape: PeriodShape, periodIndex: number): string => {
  if (phase === 'scheduled') return 'Not started';
  if (phase === 'full') return 'FT';
  if (phase === 'break') {
    if (shape === 'halves') return 'HT';
    return periodIndex === 2 ? 'HT' : 'Break';
  }
  if (shape === 'quarters') return `Q${periodIndex}`;
  return phase === 'second' ? '2nd half' : '1st half';
};

/** Database period labels stay on the two halves the match table already stores. */
export const syncPeriodLabel = (phase: MatchPhase, periodIndex: number, shape: PeriodShape): '1st Half' | '2nd Half' => {
  if (shape === 'quarters') return periodIndex >= 3 || (phase === 'break' && periodIndex >= 2) ? '2nd Half' : '1st Half';
  return phase === 'second' || periodIndex >= 2 ? '2nd Half' : '1st Half';
};

export function displaySeconds(input: {
  phase: MatchPhase;
  shape: PeriodShape;
  halfMinutes: number;
  periodIndex: number;
  elapsedSeconds: number;
  periodStartElapsed: number;
}): number {
  const length = periodLengthSeconds(input.halfMinutes, input.shape);
  if (input.phase === 'scheduled') return 0;
  if (input.phase === 'full') return input.shape === 'quarters' ? length * 4 : input.halfMinutes * 120;
  if (input.phase === 'break') return length * input.periodIndex;
  const base = length * Math.max(0, input.periodIndex - 1);
  return base + Math.max(0, input.elapsedSeconds - input.periodStartElapsed);
}

export function addedSeconds(display: number, phase: MatchPhase, shape: PeriodShape, halfMinutes: number, periodIndex: number): number {
  if (phase !== 'first' && phase !== 'second' && !(shape === 'quarters' && phase !== 'break' && phase !== 'full' && phase !== 'scheduled')) return 0;
  const length = periodLengthSeconds(halfMinutes, shape);
  const periodStart = shape === 'quarters' ? length * Math.max(0, periodIndex - 1) : phase === 'second' ? halfMinutes * 60 : 0;
  return Math.max(0, display - periodStart - length);
}

export function nextPhaseAfterBreak(shape: PeriodShape, periodIndex: number): { phase: MatchPhase; periodIndex: number } {
  if (shape === 'halves') return { phase: 'second', periodIndex: 2 };
  const next = periodIndex + 1;
  if (next > 4) return { phase: 'full', periodIndex: 4 };
  return { phase: next <= 2 ? 'first' : 'second', periodIndex: next };
}
