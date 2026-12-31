import type { Scores } from './assessment';

/**
 * Card faces use the six Premier League / FUT labels. Each one is the mean of the
 * matching Clubstride ratings, then scaled from the 1-5 coaching scale onto 1-99.
 *
 * PAC  pace_speed
 * SHO  shooting_finishing
 * PAS  passing_accuracy, first_touch
 * DRI  dribbling_control, weak_foot, agility
 * DEF  positioning, scanning, spatial_awareness
 * PHY  stamina, strength, work_rate
 *
 * Mental ratings (decision making, resilience, communication, coachability) stay on
 * the full profile. They are not forced onto a six-stat card.
 */
export const CARD_STATS = [
  { key: 'PAC', label: 'Pace', metrics: ['pace_speed'] },
  { key: 'SHO', label: 'Shooting', metrics: ['shooting_finishing'] },
  { key: 'PAS', label: 'Passing', metrics: ['passing_accuracy', 'first_touch'] },
  { key: 'DRI', label: 'Dribbling', metrics: ['dribbling_control', 'weak_foot', 'agility'] },
  { key: 'DEF', label: 'Defending', metrics: ['positioning', 'scanning', 'spatial_awareness'] },
  { key: 'PHY', label: 'Physical', metrics: ['stamina', 'strength', 'work_rate'] },
] as const;

export type CardStatKey = (typeof CARD_STATS)[number]['key'];

export interface CardStat {
  key: CardStatKey;
  label: string;
  /** 1-99, or null when none of the source ratings exist. */
  value: number | null;
}

const scale = (rating: number): number =>
  Math.max(1, Math.min(99, Math.round(((rating - 1) / 4) * 98 + 1)));

export function cardStats(scores: Scores): CardStat[] {
  return CARD_STATS.map(stat => {
    const values = stat.metrics
      .map(metric => scores[metric])
      .filter((value): value is number => typeof value === 'number');
    if (values.length === 0) return { key: stat.key, label: stat.label, value: null };
    const mean = values.reduce((total, value) => total + value, 0) / values.length;
    return { key: stat.key, label: stat.label, value: scale(mean) };
  });
}

export function cardOverall(stats: readonly CardStat[]): number | null {
  const values = stats.map(stat => stat.value).filter((value): value is number => value !== null);
  if (values.length === 0) return null;
  return Math.round(values.reduce((total, value) => total + value, 0) / values.length);
}

export interface SeasonCardStats {
  appearances: number;
  minutes: number;
  goals: number;
  assists: number;
}

export function seasonFromRows(
  playerId: string,
  lineup: readonly { player_id: string; recorded_seconds?: number | null }[],
  events: readonly { kind: string; actor_player_id: string; deleted_at?: string | null }[],
): SeasonCardStats {
  const rows = lineup.filter(row => row.player_id === playerId);
  return {
    appearances: rows.filter(row => (row.recorded_seconds ?? 0) > 0).length,
    minutes: Math.floor(rows.reduce((total, row) => total + (row.recorded_seconds ?? 0), 0) / 60),
    goals: events.filter(event => !event.deleted_at && event.kind === 'goal' && event.actor_player_id === playerId).length,
    assists: events.filter(event => !event.deleted_at && event.kind === 'assist' && event.actor_player_id === playerId).length,
  };
}
