import { CLUB_LIBRARY_JSON } from './clubLibraryData';
import {
  DRILL_AREA_BOUNDS,
  DRILL_AREAS,
  DRILL_MARK_KINDS,
  DRILL_PLAN_ROUTE_POINTS_MAX,
  DRILL_PLAN_ROUTES_MAX,
  DRILL_ROUTE_KINDS,
  type DrillArea,
  type DrillMark,
  type DrillMarkKind,
  type DrillPlan,
  type DrillPoint,
  type DrillRoute,
  type DrillRouteKind,
  type DrillSide,
} from './drillPlan';
import {
  DEFAULT_DRILL_MINUTES,
  DRILL_FOCUS_MAX,
  DRILL_MINUTES_MAX,
  DRILL_MINUTES_MIN,
  isDrillLevel,
  type Drill,
  type DrillLevel,
  type DrillLibraryInfo,
} from './drills';

interface ClubDiagram {
  area?: unknown;
  marks?: unknown;
  routes?: unknown;
}

interface ClubRecord {
  id: number;
  name: string;
  level: number;
  cat: string;
  focus: string;
  moment: string;
  type: string;
  age: string;
  stage: string;
  players: string;
  area: string;
  equipment: string;
  duration: string;
  workrest: string;
  purpose: string;
  setup: string;
  steps: string[];
  points: string[];
  progression: string;
  regression: string;
  mistakes: string;
  source: string;
  url: string;
  diagram: ClubDiagram | null;
}

const RECORDS = CLUB_LIBRARY_JSON as unknown as ClubRecord[];

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  typeof value === 'string' && (options as readonly string[]).includes(value) ? (value as T) : fallback;

const clampPoint = (area: DrillArea, x: number, y: number): DrillPoint => {
  const bounds = DRILL_AREA_BOUNDS[area];
  return {
    x: Math.min(bounds.right, Math.max(bounds.left, x)),
    y: Math.min(bounds.bottom, Math.max(bounds.top, y)),
  };
};

const fraction = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : null;

/** Turns the library's compact diagram tuples into the plan the existing diagram already draws. */
export function planFromClubDiagram(diagram: ClubDiagram | null, setup: string, adjust: string, steps: string[], points: string[]): DrillPlan | null {
  if (!diagram) return null;
  const area = oneOf(diagram.area, DRILL_AREAS, 'grid');
  const marks: DrillMark[] = [];
  if (Array.isArray(diagram.marks)) {
    for (const entry of diagram.marks) {
      if (!Array.isArray(entry) || entry.length < 3) continue;
      const kind = oneOf(entry[0], DRILL_MARK_KINDS, 'cone') as DrillMarkKind;
      const x = fraction(entry[1]);
      const y = fraction(entry[2]);
      if (x === null || y === null) continue;
      const mark: DrillMark = { at: clampPoint(area, x, y), kind };
      if (typeof entry[3] === 'string' && entry[3].trim()) mark.label = entry[3].trim().slice(0, 4);
      if (entry[4] === 'att' || entry[4] === 'def' || entry[4] === 'keeper') mark.side = entry[4] as DrillSide;
      marks.push(mark);
    }
  }
  const routes: DrillRoute[] = [];
  if (Array.isArray(diagram.routes)) {
    for (const entry of diagram.routes) {
      if (!Array.isArray(entry) || entry.length < 2 || !Array.isArray(entry[1])) continue;
      const kind = oneOf(entry[0], DRILL_ROUTE_KINDS, 'pass') as DrillRouteKind;
      const path: DrillPoint[] = [];
      for (const point of entry[1]) {
        if (!Array.isArray(point) || point.length < 2) continue;
        const x = fraction(point[0]);
        const y = fraction(point[1]);
        if (x === null || y === null) continue;
        path.push(clampPoint(area, x, y));
        if (path.length >= DRILL_PLAN_ROUTE_POINTS_MAX) break;
      }
      if (path.length < 2) continue;
      routes.push({ kind, path });
      if (routes.length >= DRILL_PLAN_ROUTES_MAX) break;
    }
  }
  if (marks.length === 0 && routes.length === 0) return null;
  return {
    area,
    setup: setup.trim().slice(0, 240),
    marks,
    routes,
    steps: steps.map(step => step.trim()).filter(Boolean).slice(0, 8),
    points: points.map(point => point.trim()).filter(Boolean).slice(0, 6),
    adjust: adjust.trim().slice(0, 320),
  };
}

const minutesFromDuration = (duration: string): number => {
  const match = duration.match(/\d+/);
  const value = match ? Number(match[0]) : DEFAULT_DRILL_MINUTES;
  if (!Number.isFinite(value)) return DEFAULT_DRILL_MINUTES;
  return Math.min(DRILL_MINUTES_MAX, Math.max(DRILL_MINUTES_MIN, Math.round(value)));
};

const shortFocus = (focus: string): string => focus.trim().slice(0, DRILL_FOCUS_MAX);

export const libraryInfoFromClub = (record: ClubRecord): DrillLibraryInfo | null => {
  if (!isDrillLevel(record.level)) return null;
  return {
    level: record.level,
    category: record.cat,
    focus: record.focus,
    moment: record.moment,
    type: record.type,
    age: record.age,
    stage: record.stage,
    players: record.players,
    area: record.area,
    equipment: record.equipment,
    duration: record.duration,
    workrest: record.workrest,
    purpose: record.purpose,
    setup: record.setup,
    steps: record.steps,
    points: record.points,
    progression: record.progression,
    regression: record.regression,
    mistakes: record.mistakes,
    source: record.source,
    url: record.url,
  };
};

export const clubRecordByName = (name: string): ClubRecord | undefined =>
  RECORDS.find(record => record.name.trim().toLowerCase() === name.trim().toLowerCase());

export function drillFromClubRecord(record: ClubRecord): Drill | null {
  const library = libraryInfoFromClub(record);
  if (!library) return null;
  const adjust = `Easier: ${record.regression} Harder: ${record.progression}`;
  return {
    id: `lib-club-${record.id}`,
    name: record.name,
    focus: shortFocus(record.focus),
    minutes: minutesFromDuration(record.duration),
    notes: null,
    plan: planFromClubDiagram(record.diagram, record.setup, adjust, record.steps, record.points),
    level: library.level,
    library,
  };
}

export const CLUB_LIBRARY_RECORDS: readonly ClubRecord[] = RECORDS;

export const CLUB_LIBRARY_DRILLS: Drill[] = RECORDS
  .map(drillFromClubRecord)
  .filter((drill): drill is Drill => drill !== null);
