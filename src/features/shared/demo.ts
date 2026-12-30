import type { Membership } from '../../core/context/AuthContext';
import type { ClubAdult, GuardianLink } from '../admin/clubRecords';
import type { AttendanceMap, AttendanceRow, AttendanceStatus } from '../coach/attendance/attendance';
import { indexAttendance } from '../coach/attendance/attendance';
import type { SquadPlayerRow } from '../coach/attendance/squad';
import { sessionsInWeek, type TrainingSettings } from '../coach/attendance/trainingDays';
import { addDays, mondayOf, parseIso } from '../coach/attendance/week';
import type { Drill } from '../coach/drills/drills';
import { DRILL_LIBRARY } from '../coach/drills/drillLibrary';
import {
  METRICS,
  type PlayerAssessment,
  type Scores,
} from '../coach/player/assessment';
import {
  buildMatchLog,
  type LineupMinutesRow,
  type MatchMinutesRow,
  type PlayerMatchEntry,
} from '../coach/player/minutes';
import { normaliseShareCode } from '../coach/player/shareCode';

/**
 * The signed-out preview: the same screens, fed by a squad bundled with the app instead of the
 * club database. Ids are not UUIDs on purpose - nothing here can match a real team, so a preview
 * write can never reach the club even if something tried to sync it.
 */
export const DEMO_TEAM_ID = 'preview-team';
export const DEMO_USER_ID = 'preview-coach';

export const DEMO_MEMBERSHIP: Membership = {
  teamId: DEMO_TEAM_ID,
  teamName: 'Clubstride FC',
  role: 'coach',
};

const player = (index: number, shirt: number, name: string, position: string): SquadPlayerRow => ({
  id: `preview-player-${index}`,
  full_name: name,
  shirt_number: shirt,
  position_tag: position,
  available: true,
});

/** The ten players from Clubstride Lite, so the preview roster matches the squad people already know. */
export const DEMO_PLAYERS: SquadPlayerRow[] = [
  player(1, 1, 'Mateo Rossi', 'Goalkeeper'),
  player(2, 2, 'Axel Lindqvist', 'Defender'),
  player(3, 4, 'Julian Vance', 'Defender'),
  player(4, 5, 'Tariq Sterling', 'Defender'),
  player(5, 7, 'Kaelan Diaz', 'Forward'),
  player(6, 8, 'Leo De Jong', 'Midfielder'),
  player(7, 9, 'Noah Sinclair', 'Forward'),
  player(8, 10, 'Liam Vance', 'Midfielder'),
  player(9, 11, 'Sami Morales', 'Midfielder'),
  player(10, 14, 'Lucas Chen', 'Forward'),
];

export const DEMO_TRAINING: TrainingSettings = {
  days: [1, 3, 5],
  recordedAt: '2026-10-26T16:00:00.000Z',
};

/**
 * Tabs unmount on switch, so a day change saved in Settings has to outlive that screen or
 * Training and the register would disagree with it. Preview edits last for the session only.
 */
let previewTraining: TrainingSettings = DEMO_TRAINING;

export const previewTrainingSettings = (): TrainingSettings => previewTraining;

export const savePreviewTraining = (next: TrainingSettings): void => {
  previewTraining = next;
};

/**
 * The preview squad has three of its own drills, and they carry plans borrowed from the library.
 * A preview visit has to show what a diagram looks like, not an empty timer screen.
 */
export const DEMO_DRILLS: Drill[] = [
  {
    id: 'preview-drill-1',
    name: 'Rondo 4v2',
    focus: 'Passing',
    minutes: 15,
    notes: 'Two touches maximum.',
    plan: DRILL_LIBRARY[0]?.plan ?? null,
    level: DRILL_LIBRARY[0]?.level ?? null,
    library: DRILL_LIBRARY[0]?.library ?? null,
  },
  {
    id: 'preview-drill-2',
    name: 'First-touch gates',
    focus: 'First touch',
    minutes: 12,
    notes: null,
    plan: DRILL_LIBRARY[1]?.plan ?? null,
    level: DRILL_LIBRARY[1]?.level ?? null,
    library: DRILL_LIBRARY[1]?.library ?? null,
  },
  {
    id: 'preview-drill-3',
    name: 'Pressing 3v3',
    focus: 'Pressing',
    minutes: 10,
    notes: 'Trigger on the backward pass.',
    plan: DRILL_LIBRARY[4]?.plan ?? null,
    level: DRILL_LIBRARY[4]?.level ?? null,
    library: DRILL_LIBRARY[4]?.library ?? null,
  },
];

/** Seven present, one late, one excused and one absent: 8 of 10, the 80% the register shows. */
const DEMO_STATUSES: AttendanceStatus[] = [
  ...Array<AttendanceStatus>(7).fill('present'),
  'late',
  'excused',
  'absent',
];

/** Whole days since the epoch: any session turn will do, it only has to differ between sessions. */
const sessionTurn = (date: string): number => Math.floor(parseIso(date).getTime() / 86_400_000);

/**
 * Multiplied by three so that, for one session, the ten players still land on ten different
 * statuses - the week reads the same 80% - while a player's own run shifts from session to
 * session. Without it every preview player would finish the season on the same rate.
 */
const demoStatus = (playerIndex: number, date: string): AttendanceStatus =>
  DEMO_STATUSES[(playerIndex * 3 + sessionTurn(date)) % DEMO_STATUSES.length] ?? 'present';

/** Only sessions that have already happened get marks, so an open week is not pre-filled. */
export const demoAttendance = (weekStart: string, today: string): AttendanceRow[] => {
  const rows: AttendanceRow[] = [];
  for (const date of sessionsInWeek(weekStart, previewTraining.days)) {
    if (date > today) continue;
    DEMO_PLAYERS.forEach((entry, index) => {
      rows.push({
        id: `preview-attendance-${entry.id}-${date}`,
        player_id: entry.id,
        session_date: date,
        status: demoStatus(index, date),
        recorded_at: `${date}T16:00:00.000Z`,
      });
    });
  }
  return rows;
};

/**
 * The preview season a report reads. The register only ever holds one week, and a report needs a
 * run of sessions behind its rate, so the marks are walked back week by week from today.
 */
export const demoAttendanceSeason = (today: string, weeks = 8): AttendanceMap => {
  const thisWeek = mondayOf(today);
  const rows: AttendanceRow[] = [];
  for (let back = weeks - 1; back >= 0; back -= 1) rows.push(...demoAttendance(addDays(thisWeek, -7 * back), today));
  return indexAttendance(rows);
};

const DEMO_NOTES = [
  'Reads the game well. Next focus: receiving on the half-turn.',
  'Strong in the duels. Keep working on the first touch under pressure.',
  'Excellent attitude at training. Needs to scan earlier before the ball arrives.',
];

/**
 * Every preview player has a full assessment, so the radar is never empty. Half-step scores are
 * spread by player index rather than randomised: the same squad reads the same on every visit.
 */
export const demoAssessment = (playerId: string): PlayerAssessment => {
  const index = Math.max(
    0,
    DEMO_PLAYERS.findIndex(entry => entry.id === playerId),
  );
  const scores: Scores = {};
  METRICS.forEach((metric, metricIndex) => {
    scores[metric.key] = 1.5 + ((index + metricIndex * 2) % 8) * 0.5;
  });
  return {
    id: `preview-assessment-${playerId}`,
    playerId,
    scores,
    coachNotes: DEMO_NOTES[index % DEMO_NOTES.length] ?? null,
    recordedAt: '2026-10-20T17:00:00.000Z',
  };
};

/**
 * Preview ratings and notes. A signed-out coach has no account to save to, but a note typed on
 * the way to training still has to be there when the profile is opened again - and on the page
 * the share code opens - so the edits are held for the visit. Same deal as the preview days.
 */
const previewAssessments = new Map<string, PlayerAssessment>();

export const previewAssessment = (playerId: string): PlayerAssessment => {
  const saved = previewAssessments.get(playerId);
  if (saved) return saved;
  const seeded = demoAssessment(playerId);
  previewAssessments.set(playerId, seeded);
  return seeded;
};

export const savePreviewAssessment = (assessment: PlayerAssessment): void => {
  previewAssessments.set(assessment.playerId, assessment);
};

/**
 * The staff-only note, held for the visit like every other preview edit. These three lines are
 * invented coaching chatter about invented children: nothing here is the kind of thing a real
 * private note would hold, and none of it can reach a family because the preview never leaves
 * the phone.
 */
const DEMO_PRIVATE_NOTES = [
  'Fades in the last fifteen. Try shorter shifts at the start of the week.',
  'Plays a different game with the armband. Worth trying it in a friendly first.',
  'Late on Wednesdays. Speak to the family before it becomes a thing.',
];

const previewPrivateNotes = new Map<string, string>();

export const previewPrivateNote = (playerId: string): string => {
  const saved = previewPrivateNotes.get(playerId);
  if (saved !== undefined) return saved;
  const index = Math.max(0, DEMO_PLAYERS.findIndex(entry => entry.id === playerId));
  return DEMO_PRIVATE_NOTES[index % DEMO_PRIVATE_NOTES.length] ?? '';
};

export const savePreviewPrivateNote = (playerId: string, note: string): void => {
  previewPrivateNotes.set(playerId, note);
};

/**
 * Four completed matches and one in progress. The unfinished one is deliberate: it proves the
 * percentage ignores a clock that is still running.
 */
export const DEMO_MATCHES: MatchMinutesRow[] = [
  {
    id: 'preview-match-1',
    title: 'League',
    opponent_name: 'Northside FC',
    match_date: '2026-09-27',
    status: 'completed',
    duration_seconds: 3600,
    recorded_at: '2026-09-27T10:30:00.000Z',
  },
  {
    id: 'preview-match-2',
    title: 'League',
    opponent_name: 'Riverside Athletic',
    match_date: '2026-10-04',
    status: 'completed',
    duration_seconds: 3600,
    recorded_at: '2026-10-04T10:30:00.000Z',
  },
  {
    id: 'preview-match-3',
    title: 'Cup',
    opponent_name: 'Hillside United',
    match_date: '2026-10-11',
    status: 'completed',
    duration_seconds: 3600,
    recorded_at: '2026-10-11T10:30:00.000Z',
  },
  {
    id: 'preview-match-4',
    title: 'League',
    opponent_name: 'Eastgate Rovers',
    match_date: '2026-10-18',
    status: 'completed',
    duration_seconds: 3600,
    recorded_at: '2026-10-18T10:30:00.000Z',
  },
  {
    id: 'preview-match-5',
    title: 'League',
    opponent_name: 'Park Rangers',
    match_date: '2026-10-25',
    status: 'in_progress',
    duration_seconds: 1800,
    recorded_at: '2026-10-25T10:00:00.000Z',
  },
];

export const DEMO_LINEUP: LineupMinutesRow[] = DEMO_MATCHES.filter(
  match => match.status === 'completed',
).flatMap((match, matchIndex) =>
  DEMO_PLAYERS.map((entry, playerIndex) => {
    const starter = (playerIndex + matchIndex) % 10 < 7;
    const minutes = starter
      ? 45 + ((playerIndex * 7 + matchIndex * 13) % 16)
      : (playerIndex * 11 + matchIndex * 5) % 25;
    return {
      match_id: match.id,
      player_id: entry.id,
      listed_as: starter ? 'starter' : 'bench',
      recorded_seconds: minutes * 60,
    };
  }),
);

export const demoMatchLog = (playerId: string): PlayerMatchEntry[] =>
  buildMatchLog(playerId, DEMO_MATCHES, DEMO_LINEUP);

/** Stable codes so the preview's share button and code entry can be tried without a backend. */
const PREVIEW_CODE_BASE = 24;

export const previewShareCode = (playerId: string): string => {
  const index = DEMO_PLAYERS.findIndex(entry => entry.id === playerId);
  return `PLAYER${PREVIEW_CODE_BASE + Math.max(0, index)}`;
};

export const DEMO_SHARE_CODE = previewShareCode('preview-player-1');

/** The reverse of previewShareCode, for the shared profile screen while signed out. */
export const previewSharedPlayer = (code: string): SquadPlayerRow | null => {
  const match = /^PLAYER(2[4-9]|3[0-3])$/.exec(normaliseShareCode(code));
  if (!match) return null;
  const index = Number(match[1]) - PREVIEW_CODE_BASE;
  return DEMO_PLAYERS[index] ?? null;
};

/**
 * The club's own records for the preview: who holds a seat on the squad and which family account
 * reaches which child. Every name is invented and every address sits on example.com, the domain
 * reserved for documentation, so nothing here can point at a real family. Six of the ten children
 * are linked and one link has no visible account, because that is the state a real club's records
 * are usually in - the administrator's list has to show both.
 */
const EXAMPLE_DOMAIN = 'example.com';

export const DEMO_ADULTS: ClubAdult[] = [
  { userId: 'preview-adult-manager', role: 'manager', account: { name: 'Rhian Naidoo', email: `r••••@${EXAMPLE_DOMAIN}` } },
  { userId: 'preview-adult-coach-alegria', role: 'coach', account: { name: 'Alegria Santos', email: `a••••@${EXAMPLE_DOMAIN}` } },
  { userId: 'preview-adult-coach-berg', role: 'coach', account: { name: 'Tomas Berg', email: `t••••@${EXAMPLE_DOMAIN}` } },
  { userId: 'preview-adult-parent-rossi', role: 'parent', account: { name: 'Elena Rossi', email: `e••••@${EXAMPLE_DOMAIN}` } },
  { userId: 'preview-adult-parent-lindqvist', role: 'parent', account: { name: 'Jonas Lindqvist', email: `j••••@${EXAMPLE_DOMAIN}` } },
];

export const DEMO_LINKS: GuardianLink[] = [
  {
    id: 'preview-link-1',
    playerId: 'preview-player-1',
    userId: 'preview-adult-parent-rossi',
    relationship: 'Mother',
    createdAt: '2026-10-12T09:30:00.000Z',
    account: { name: 'Elena Rossi', email: `e••••@${EXAMPLE_DOMAIN}` },
  },
  {
    id: 'preview-link-2',
    playerId: 'preview-player-2',
    userId: 'preview-adult-parent-lindqvist',
    relationship: 'Father',
    createdAt: '2026-10-18T15:10:00.000Z',
    account: { name: 'Jonas Lindqvist', email: `j••••@${EXAMPLE_DOMAIN}` },
  },
  {
    id: 'preview-link-3',
    playerId: 'preview-player-3',
    userId: 'preview-adult-parent-vance',
    relationship: 'Guardian',
    createdAt: '2026-09-30T11:00:00.000Z',
    // No account to show: this adult holds no seat on the squad, so the club's read policy keeps
    // their name and address out of every list. The link exists; who it reaches cannot be seen.
    account: null,
  },
  {
    id: 'preview-link-4',
    playerId: 'preview-player-5',
    userId: 'preview-adult-parent-diaz',
    relationship: 'Mother',
    createdAt: '2026-10-21T08:45:00.000Z',
    account: { name: 'Priya Diaz', email: `p••••@${EXAMPLE_DOMAIN}` },
  },
  {
    id: 'preview-link-5',
    playerId: 'preview-player-7',
    userId: 'preview-adult-parent-sinclair',
    relationship: null,
    createdAt: '2026-10-02T17:20:00.000Z',
    account: { name: 'Marco Sinclair', email: `m••••@${EXAMPLE_DOMAIN}` },
  },
  {
    id: 'preview-link-6',
    playerId: 'preview-player-10',
    userId: 'preview-adult-parent-chen',
    relationship: 'Father',
    createdAt: '2026-10-25T07:55:00.000Z',
    account: { name: 'Wei Chen', email: `w••••@${EXAMPLE_DOMAIN}` },
  },
];
