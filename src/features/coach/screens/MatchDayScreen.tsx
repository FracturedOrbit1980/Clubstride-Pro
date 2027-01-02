import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../../core/context/AuthContext';
import { mintRowId, nowIso, queueEvent, queueEventUndo, queueLineup, queueMatch, useSyncQueue } from '../../../core/sync';
import { supabase } from '../../../core/supabaseClient';
import { ci } from '../../shared/ci';
import { useAppLayout } from '../../shared/layout';
import { pressStyle } from '../../shared/press';
import { useClubRoster } from '../../shared/ClubRosterProvider';
import {
  emptyLiveMatch,
  formatClock,
  kickoffIso,
  liveSeconds,
  minutesFromEvents,
  validateFixture,
  withMatchDefaults,
  TEAM_FORMATS,
  isTeamFormat,
  type FixtureDraft,
  type HomeAway,
  type LiveMatch,
  type MatchEventRecord,
  type TeamFormat,
} from '../match/matchDay';
import { FormationPitch } from '../match/FormationPitch';
import { PitchShell } from '../match/PitchShell';
import { swapPitchPlayers } from '../match/subs';
import { DEFAULT_KIT, KIT_STORE_KEY, readKit, type KitColors } from '../match/kit';
import {
  assignedPlayers,
  benchFromSquad,
  clearSlot,
  customFormation,
  defaultFormation,
  fitsSlot,
  placePlayer,
  presetsFor,
  remapToFormation,
  slotLabelFor,
  type FormationSlot,
  type LineupTemplate,
} from '../match/formation';
import {
  addedSeconds,
  defaultHalfMinutes,
  displaySeconds,
  nextPhaseAfterBreak,
  phaseLabel,
  syncPeriodLabel,
  type PeriodShape,
} from '../match/clock';
import {
  pitchFromEvents,
  planRotation,
  playersWhoAppeared,
  suggestSubs,
  type SubInterval,
} from '../match/rotation';

const storeKey = (userId: string, teamId: string) => `cs.pro.matches.v1.${userId}.${teamId}`;
const templateKey = (userId: string, teamId: string) => `cs.pro.lineup.v1.${userId}.${teamId}`;

const withFormation = (match: LiveMatch): LiveMatch => {
  if (match.slots.length > 0) return match;
  const formation = presetsFor(match.teamFormat).find(item => item.name === match.formationName) ?? defaultFormation(match.teamFormat);
  return { ...match, formationName: formation.name, slots: formation.slots };
};

const placeExistingStarters = (match: LiveMatch, squad: readonly { id: string; position_tag: string | null }[]): LiveMatch => {
  if (Object.keys(match.assignments).length > 0 || match.starters.length === 0) return match;
  const assignments = remapToFormation(match.starters, match.slots, id => squad.find(player => player.id === id)?.position_tag ?? null);
  return { ...match, assignments };
};

const seedDemoLineup = (match: LiveMatch, squad: readonly { id: string; position_tag: string | null }[]): LiveMatch => {
  const formation = defaultFormation(7);
  const order = ['Goalkeeper', 'Defender', 'Defender', 'Midfielder', 'Midfielder', 'Midfielder', 'Forward'];
  const used = new Set<string>();
  const starters: string[] = [];
  for (const role of order) {
    const pick = squad.find(player => player.position_tag === role && !used.has(player.id));
    if (pick) {
      used.add(pick.id);
      starters.push(pick.id);
    }
  }
  for (const player of squad) {
    if (starters.length >= 7) break;
    if (!used.has(player.id)) {
      used.add(player.id);
      starters.push(player.id);
    }
  }
  const assignments = remapToFormation(starters, formation.slots, id => squad.find(player => player.id === id)?.position_tag ?? null);
  const lineupIds = { ...match.lineupIds };
  for (const player of squad) lineupIds[player.id] = lineupIds[player.id] ?? `demo-lineup-${player.id}`;
  return {
    ...match,
    teamFormat: 7,
    formationName: formation.name,
    slots: formation.slots,
    assignments,
    starters,
    bench: benchFromSquad(squad.map(player => player.id), assignments),
    onPitch: [...starters],
    lineupIds,
  };
};
const formatPlayed = (seconds: number): string => formatClock(seconds);

const today = (): string => new Date().toISOString().slice(0, 10);

export const MatchDayScreen: React.FC = () => {
  const { user, isStaff, preview: signedOut } = useAuth();
  const { queue } = useSyncQueue();
  const { membership, preview, previewPlayers, warning } = useClubRoster();
  const layout = useAppLayout();
  const teamId = membership?.teamId ?? null;
  const userId = signedOut ? 'preview' : user?.id ?? null;
  const canEdit = preview || (teamId !== null && isStaff(teamId));
  const players = previewPlayers;

  const [matches, setMatches] = useState<LiveMatch[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<FixtureDraft>({
    opponentName: '',
    matchDate: today(),
    kickoffTime: '10:30',
    homeAway: 'home',
    venue: '',
    teamFormat: 7,
  });
  const [cardFor, setCardFor] = useState<'card_yellow' | 'card_red' | null>(null);
  const [now, setNow] = useState(Date.now());
  const [goalFor, setGoalFor] = useState<string | null>(null);
  const [assistFor, setAssistFor] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [queueMode, setQueueMode] = useState(false);
  const [pending, setPending] = useState<{ outId: string; inId: string }[]>([]);
  const [editSwap, setEditSwap] = useState<{ id: string; side: 'out' | 'in' } | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [customRows, setCustomRows] = useState({ defenders: 2, midfielders: 3, forwards: 1 });
  const [savedTemplate, setSavedTemplate] = useState<LineupTemplate | null>(null);
  const [previewLineup, setPreviewLineup] = useState(false);
  const [htReady, setHtReady] = useState(false);
  const [kit, setKit] = useState<KitColors>(DEFAULT_KIT);
  const [dragPlayer, setDragPlayer] = useState<string | null>(null);
  const [undoNote, setUndoNote] = useState<string | null>(null);
  const [smartOpen, setSmartOpen] = useState(false);
  const [pitchEdit, setPitchEdit] = useState(false);
  const [pitchCollapsed, setPitchCollapsed] = useState<Record<string, boolean>>({});
  const scrollY = useRef(0);
  const collapsedRef = useRef<Record<string, boolean>>({});
  collapsedRef.current = pitchCollapsed;
  useEffect(() => {
    void AsyncStorage.getItem(KIT_STORE_KEY).then(raw => setKit(readKit(raw)));
    void AsyncStorage.getItem('cs.pitch.collapsed.v1').then(raw => {
      if (!raw) return;
      try { setPitchCollapsed(JSON.parse(raw) as Record<string, boolean>); } catch { /* keep the pitch open */ }
    });
  }, []);
  useEffect(() => {
    if (!pitchEdit || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('[aria-label="Formation pitch"]')) return;
      if (target?.closest?.('[aria-label="Done moving players"]')) return;
      if (target?.closest?.('[aria-label="Move players"]')) return;
      if (target?.closest?.('[aria-label="Minimise pitch"]')) return;
      const pitch = document.querySelector('[aria-label="Formation pitch"]');
      if (pitch) {
        const box = pitch.getBoundingClientRect();
        if (event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom) return;
      }
      setPitchEdit(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [pitchEdit]);
  const setCollapsed = (key: string, value: boolean) => {
    setPitchCollapsed(current => {
      const next = { ...current, [key]: value };
      void AsyncStorage.setItem('cs.pitch.collapsed.v1', JSON.stringify(next));
      return next;
    });
  };

  const matchesRef = useRef<LiveMatch[]>([]);
  matchesRef.current = matches;
  const active = matches.find(match => match.id === activeId) ?? null;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async (): Promise<void> => {
      if (!userId || !teamId) {
        setMatches([]);
        setPhase('ready');
        return;
      }
      setPhase('loading');
      let local: LiveMatch[] = [];
      try {
        const raw = await AsyncStorage.getItem(storeKey(userId, teamId));
        if (raw) {
          local = (JSON.parse(raw) as LiveMatch[]).map(match => withFormation(withMatchDefaults(match)));
        }
        const templateRaw = await AsyncStorage.getItem(templateKey(userId, teamId));
        if (templateRaw) setSavedTemplate(JSON.parse(templateRaw) as LineupTemplate);
      } catch {
        local = [];
      }
      if (!preview) {
        const read = await supabase
          .from('matches')
          .select('id, team_id, opponent_name, match_date, kickoff_at, venue, home_away, team_format, formation, status, period_label, duration_seconds, team_goals, opponent_goals, ended_at, recorded_at, match_players(id, player_id, listed_as), match_events(id, kind, actor_player_id, second_player_id, link_event_id, period_label, match_time_seconds, recorded_at, deleted_at)')
          .eq('team_id', teamId)
          .is('deleted_at', null)
          .order('match_date', { ascending: false });
        if (read.error && local.length === 0) {
          if (alive) setError(`Fixtures: ${read.error.message}`);
        } else if (!read.error && Array.isArray(read.data)) {
          const remote = read.data.map(row => fromServer(row, teamId)).filter((row): row is LiveMatch => row !== null);
          const byId = new Map(remote.map(row => [row.id, row]));
          for (const row of local) {
            const known = byId.get(row.id);
            if (!known || row.recordedAt >= known.recordedAt) byId.set(row.id, row);
          }
          local = [...byId.values()].map(match => withFormation(match));
        }
      }
      if (preview && local.length === 0) {
        const demo = emptyLiveMatch({
          id: 'demo-match',
          teamId: teamId ?? 'preview-team',
          opponentName: 'Harbour FC',
          matchDate: '2027-01-03',
          kickoffAt: null,
          venue: 'Club pitch',
          homeAway: 'home',
          teamFormat: 7,
          recordedAt: '2026-12-31T10:00:00.000Z',
        });
        local = [seedDemoLineup(demo, previewPlayers)];
      } else if (preview) {
        local = local.map(match => {
          if (match.id !== 'demo-match' || match.starters.length > 0) return match;
          const ids = previewPlayers.map(player => player.id);
          const lineupIds = { ...match.lineupIds };
          for (const id of ids) lineupIds[id] = lineupIds[id] ?? `demo-lineup-${id}`;
          return seedDemoLineup({ ...match, teamFormat: 7, lineupIds }, previewPlayers);
        });
      }
      local = local.map(match => placeExistingStarters(withFormation(match), previewPlayers));
      if (!alive) return;
      setMatches(local.sort((a, b) => b.matchDate.localeCompare(a.matchDate)));
      setPhase('ready');
    };
    void load();
    return () => {
      alive = false;
    };
  }, [preview, teamId, userId]);

  const persist = async (next: LiveMatch[]): Promise<void> => {
    setMatches(next);
    if (!userId || !teamId) return;
    await AsyncStorage.setItem(storeKey(userId, teamId), JSON.stringify(next));
  };

  const saveMatch = async (next: LiveMatch, queueIt: boolean): Promise<void> => {
    const stamped = { ...next, recordedAt: nowIso() };
    await persist([stamped, ...matchesRef.current.filter(match => match.id !== stamped.id)]);
    if (!queueIt || preview || !teamId) return;
    queueMatch(queue, {
      rowId: stamped.id,
      recordedAt: stamped.recordedAt,
      teamId,
      title: `${stamped.homeAway === 'home' ? 'Home' : 'Away'} v ${stamped.opponentName}`,
      opponentName: stamped.opponentName,
      matchDate: stamped.matchDate,
      teamFormat: stamped.teamFormat,
      formation: stamped.formationName,
      status: stamped.status,
      periodLabel: stamped.periodLabel,
      durationSeconds: stamped.durationSeconds,
      teamGoals: stamped.teamGoals,
      opponentGoals: stamped.opponentGoals,
      endedAt: stamped.endedAt,
      kickoffAt: stamped.kickoffAt,
      venue: stamped.venue,
      homeAway: stamped.homeAway,
    });
    const played = minutesFromEvents(stamped.starters, stamped.bench, stamped.events, stamped.durationSeconds);
    queueLineup(
      queue,
      stamped.id,
      [...stamped.starters, ...stamped.bench].map(playerId => ({
        rowId: stamped.lineupIds[playerId] ?? mintRowId(),
        playerId,
        listedAs: stamped.starters.includes(playerId) ? 'starter' : 'bench',
        recordedSeconds: stamped.status === 'completed' ? played[playerId] ?? 0 : null,
      })),
      stamped.recordedAt,
    );
  };

  const createFixture = async (): Promise<void> => {
    const problem = validateFixture(draft);
    if (problem) {
      setError(problem);
      return;
    }
    if (!teamId) return;
    const match = emptyLiveMatch({
      id: mintRowId(),
      teamId,
      opponentName: draft.opponentName.trim(),
      matchDate: draft.matchDate,
      kickoffAt: kickoffIso(draft.matchDate, draft.kickoffTime),
      venue: draft.venue.trim(),
      homeAway: draft.homeAway,
      teamFormat: draft.teamFormat,
      recordedAt: nowIso(),
    });
    setError(null);
    setCreating(false);
    setActiveId(match.id);
    await saveMatch(withFormation(match), true);
  };

  const updateActive = async (patch: (current: LiveMatch) => LiveMatch): Promise<void> => {
    const current = matchesRef.current.find(match => match.id === activeId);
    if (!current) return;
    await saveMatch(patch(current), true);
  };

  const applyAssignments = (current: LiveMatch, assignments: Record<string, string>): LiveMatch => {
    const starters = assignedPlayers(assignments);
    const squadIds = players.map(player => player.id);
    const bench = benchFromSquad(squadIds, assignments);
    const lineupIds = { ...current.lineupIds };
    for (const id of [...starters, ...bench]) if (!lineupIds[id]) lineupIds[id] = mintRowId();
    if (current.phase === 'break') {
      const onPitch = assignedPlayers(assignments);
      return { ...current, assignments, lineupIds, onPitch, bench: benchFromSquad(players.map(player => player.id), assignments) };
    }
    if (current.status !== 'scheduled') return { ...current, assignments, lineupIds };
    return { ...current, assignments, starters, bench, lineupIds, onPitch: starters };
  };

  const chooseFormat = (format: TeamFormat): void => {
    const formation = defaultFormation(format);
    setCustomRows(format === 5 ? { defenders: 1, midfielders: 2, forwards: 1 } : format === 9 ? { defenders: 3, midfielders: 3, forwards: 2 } : format === 11 ? { defenders: 4, midfielders: 3, forwards: 3 } : { defenders: 2, midfielders: 3, forwards: 1 });
    setSelectedSlot(null);
    setPreviewLineup(false);
    void updateActive(current => applyAssignments({
      ...current,
      teamFormat: format,
      formationName: formation.name,
      slots: formation.slots,
      halfMinutes: defaultHalfMinutes(format),
      planMinutes: defaultHalfMinutes(format) * 2,
    }, remapToFormation(current.starters, formation.slots, id => players.find(player => player.id === id)?.position_tag ?? null)));
  };

  const moveSlot = (slotId: string, x: number, y: number): void => {
    void updateActive(current => ({
      ...current,
      formationName: current.formationName.startsWith('Custom') ? current.formationName : `Custom (based on ${current.formationName})`,
      slots: current.slots.map(slot => slot.id === slotId ? { ...slot, x, y } : slot),
    }));
  };

  const swapSlots = (fromId: string, toId: string): void => {
    void updateActive(current => {
      const fromPlayer = current.assignments[fromId];
      const toPlayer = current.assignments[toId];
      const assignments = { ...current.assignments };
      if (toPlayer) assignments[fromId] = toPlayer; else delete assignments[fromId];
      if (fromPlayer) assignments[toId] = fromPlayer; else delete assignments[toId];
      return applyAssignments(current, assignments);
    });
  };

  const resetFormation = (): void => {
    if (!active) return;
    const base = active.formationName.match(/based on (.+)\)$/)?.[1] ?? active.formationName;
    const preset = presetsFor(active.teamFormat).find(item => item.name === base) ?? defaultFormation(active.teamFormat);
    chooseFormation(preset.name, preset.slots);
  };

  const chooseFormation = (name: string, slots: FormationSlot[]): void => {
    setSelectedSlot(null);
    void updateActive(current => {
      const onPitch = current.status === 'scheduled' ? current.starters : current.onPitch;
      const assignments = remapToFormation(onPitch, slots, id => players.find(player => player.id === id)?.position_tag ?? null);
      const next = applyAssignments({ ...current, formationName: name, slots }, assignments);
      return current.status === 'scheduled' ? next : { ...next, onPitch: current.onPitch, starters: current.starters, bench: current.bench };
    });
  };

  const placeOnSlot = (playerId: string): void => {
    if (!active || !selectedSlot || (active.status !== 'scheduled' && active.phase !== 'break')) return;
    void updateActive(current => applyAssignments(current, placePlayer(current.assignments, selectedSlot, playerId)));
    setSelectedSlot(null);
  };

  const saveTemplate = (): void => {
    if (!active || !userId || !teamId) return;
    const template: LineupTemplate = {
      format: active.teamFormat,
      formationName: active.formationName,
      slots: active.slots,
      assignments: active.assignments,
    };
    setSavedTemplate(template);
    void AsyncStorage.setItem(templateKey(userId, teamId), JSON.stringify(template));
  };

  const loadTemplate = (template: LineupTemplate): void => {
    const known = new Set(players.map(player => player.id));
    const assignments: Record<string, string> = {};
    for (const [slot, playerId] of Object.entries(template.assignments)) {
      if (known.has(playerId)) assignments[slot] = playerId;
    }
    void updateActive(current => applyAssignments({
      ...current,
      teamFormat: template.format,
      formationName: template.formationName,
      slots: template.slots.length > 0 ? template.slots : defaultFormation(template.format).slots,
    }, assignments));
  };

  const loadLastLineup = (): void => {
    if (!active) return;
    const previous = matches
      .filter(match => match.id !== active.id && match.starters.length > 0)
      .sort((a, b) => b.matchDate.localeCompare(a.matchDate) || b.recordedAt.localeCompare(a.recordedAt))[0];
    if (!previous) {
      setError('No earlier match has a lineup to load.');
      return;
    }
    setError(null);
    loadTemplate({
      format: previous.teamFormat,
      formationName: previous.formationName,
      slots: previous.slots,
      assignments: Object.keys(previous.assignments).length > 0
        ? previous.assignments
        : remapToFormation(previous.starters, previous.slots.length > 0 ? previous.slots : defaultFormation(previous.teamFormat).slots, id => players.find(player => player.id === id)?.position_tag ?? null),
    });
  };

  const startMatch = (): void => {
    if (!active || active.starters.length === 0) {
      setError('Place the starting lineup on the pitch before kick-off.');
      return;
    }
    if (players.length >= active.teamFormat && active.starters.length < active.teamFormat) {
      setError(`Fill all ${active.teamFormat} positions before kick-off.`);
      return;
    }
    setError(null);
    void updateActive(current => ({
      ...current,
      status: 'in_progress',
      periodLabel: '1st Half',
      phase: 'first',
      periodIndex: 1,
      periodStartElapsed: 0,
      clockStartedAt: new Date().toISOString(),
      elapsedBeforeRun: 0,
      durationSeconds: 0,
      onPitch: [...current.starters],
    }));
    setPreviewLineup(false);
  };

  const resumeClock = (): void => {
    void updateActive(current => ({ ...current, status: 'in_progress', clockStartedAt: new Date().toISOString() }));
  };

  const endPeriod = (): void => {
    if (!active) return;
    const last = active.periodShape === 'quarters' ? active.periodIndex >= 4 : active.periodIndex >= 2;
    if (last) {
      finishMatch();
      return;
    }
    const seconds = liveSeconds(active, Date.now());
    void updateActive(current => ({
      ...current,
      status: 'paused',
      phase: 'break',
      durationSeconds: seconds,
      elapsedBeforeRun: seconds,
      clockStartedAt: null,
    }));
    setHtReady(false);
  };

  const startNextPeriod = (): void => {
    if (!active) return;
    const next = nextPhaseAfterBreak(active.periodShape, active.periodIndex);
    if (next.phase === 'full') {
      finishMatch();
      return;
    }
    void updateActive(current => ({
      ...current,
      status: 'in_progress',
      phase: next.phase,
      periodIndex: next.periodIndex,
      periodLabel: syncPeriodLabel(next.phase, next.periodIndex, current.periodShape),
      periodStartElapsed: current.elapsedBeforeRun,
      clockStartedAt: new Date().toISOString(),
    }));
    setHtReady(false);
  };

  const pauseClock = (next: Partial<LiveMatch>): void => {
    if (!active) return;
    const seconds = liveSeconds(active, Date.now());
    void updateActive(current => ({
      ...current,
      ...next,
      durationSeconds: seconds,
      elapsedBeforeRun: seconds,
      clockStartedAt: null,
    }));
  };

  const recordGoal = (scorer: string, assist: string | null): void => {
    if (!active) return;
    const seconds = liveSeconds(active, Date.now());
    const recordedAt = nowIso();
    const goalId = mintRowId();
    const events = [
      ...active.events,
      {
        id: goalId,
        kind: 'goal' as const,
        actorPlayerId: scorer,
        secondPlayerId: null,
        linkEventId: null,
        periodLabel: syncPeriodLabel(active.phase, active.periodIndex, active.periodShape),
        matchTimeSeconds: seconds,
        recordedAt,
      },
    ];
    if (assist) {
      events.push({
        id: mintRowId(),
        kind: 'assist',
        actorPlayerId: assist,
        secondPlayerId: null,
        linkEventId: goalId,
        periodLabel: syncPeriodLabel(active.phase, active.periodIndex, active.periodShape),
        matchTimeSeconds: seconds,
        recordedAt,
      });
    }
    if (!preview) {
      queueEvent(queue, {
        kind: 'goal',
        matchId: active.id,
        scorerPlayerId: scorer,
        assisterPlayerId: assist,
        periodLabel: syncPeriodLabel(active.phase, active.periodIndex, active.periodShape),
        matchTimeSeconds: seconds,
        recordedAt,
      });
    }
    setGoalFor(null);
    setAssistFor(null);
    void updateActive(current => ({ ...current, teamGoals: current.teamGoals + 1, events, durationSeconds: seconds }));
  };

  const recordSubs = (swaps: readonly { outId: string; inId: string }[]): void => {
    if (!active || swaps.length === 0) return;
    const seconds = liveSeconds(active, Date.now());
    const recordedAt = nowIso();
    const events: MatchEventRecord[] = [];
    let onPitch = [...active.onPitch];
    for (const swap of swaps) {
      if (!onPitch.includes(swap.outId) || onPitch.includes(swap.inId)) continue;
      if (players.find(player => player.id === swap.inId)?.available === false) continue;
      const queued = preview
        ? []
        : queueEvent(queue, {
            kind: 'substitution',
            matchId: active.id,
            inPlayerId: swap.inId,
            outPlayerId: swap.outId,
            periodLabel: syncPeriodLabel(active.phase, active.periodIndex, active.periodShape),
            matchTimeSeconds: seconds,
            recordedAt,
          });
      events.push({
        id: queued[0] ?? mintRowId(),
        kind: 'substitution',
        actorPlayerId: swap.inId,
        secondPlayerId: swap.outId,
        linkEventId: null,
        periodLabel: syncPeriodLabel(active.phase, active.periodIndex, active.periodShape),
        matchTimeSeconds: seconds,
        recordedAt,
      });
      onPitch = onPitch.map(playerId => (playerId === swap.outId ? swap.inId : playerId));
    }
    const assignments = { ...active.assignments };
    for (const swap of swaps) {
      const slotId = Object.entries(assignments).find(([, playerId]) => playerId === swap.outId)?.[0];
      if (slotId) assignments[slotId] = swap.inId;
    }
    if (events.length === 0) return;
    setPicked(null);
    setPending([]);
    void updateActive(current => ({
      ...current,
      events: [...current.events, ...events],
      onPitch,
      assignments,
      durationSeconds: seconds,
      snoozeUntil: 0,
    }));
  };

  const undoLastSub = (): void => {
    if (!active) return;
    const last = [...active.events].reverse().find(event => event.kind === 'substitution');
    if (!last) return;
    const batch = active.events.filter(event => event.kind === 'substitution' && event.recordedAt === last.recordedAt && event.matchTimeSeconds === last.matchTimeSeconds);
    const ids = new Set(batch.map(event => event.id));
    if (!preview) queueEventUndo(queue, [...ids]);
    void updateActive(current => {
      const events = current.events.filter(event => !ids.has(event.id));
      const onPitch = pitchFromEvents(current.starters, events);
      return {
        ...current,
        events,
        onPitch,
        assignments: remapToFormation(onPitch, current.slots, id => players.find(player => player.id === id)?.position_tag ?? null),
      };
    });
  };

  const choosePlayer = (playerId: string): void => {
    if (!active || (active.status !== 'in_progress' && active.status !== 'paused') || !canEdit) return;
    const onPitch = active.onPitch.includes(playerId);
    const waiting = !onPitch && (active.bench.includes(playerId) || active.starters.includes(playerId));
    if (!onPitch && !waiting) return;
    if (!onPitch && players.find(player => player.id === playerId)?.available === false) return;
    if (!picked) {
      setPicked(playerId);
      return;
    }
    if (picked === playerId) {
      setPicked(null);
      return;
    }
    const pickedOn = active.onPitch.includes(picked);
    if (pickedOn && onPitch) {
      void updateActive(current => ({ ...current, assignments: swapPitchPlayers(current.assignments, picked, playerId) }));
      setPicked(null);
      setUndoNote('Positions swapped');
      return;
    }
    if (pickedOn === onPitch) {
      setPicked(playerId);
      return;
    }
    const outId = pickedOn ? picked : playerId;
    const inId = pickedOn ? playerId : picked;
    if (queueMode) {
      setPending(current => [...current.filter(swap => swap.outId !== outId && swap.inId !== inId), { outId, inId }]);
      setPicked(null);
      return;
    }
    recordSubs([{ outId, inId }]);
    setUndoNote(`${nameOf(inId)} on for ${nameOf(outId)}`);
  };

  const recordCard = (playerId: string, kind: 'card_yellow' | 'card_red'): void => {
    if (!active) return;
    const seconds = liveSeconds(active, Date.now());
    const recordedAt = nowIso();
    const event = {
      id: mintRowId(),
      kind,
      actorPlayerId: playerId,
      secondPlayerId: null,
      linkEventId: null,
      periodLabel: syncPeriodLabel(active.phase, active.periodIndex, active.periodShape),
      matchTimeSeconds: seconds,
      recordedAt,
    };
    if (!preview) {
      queueEvent(queue, {
        kind,
        matchId: active.id,
        playerId,
        periodLabel: syncPeriodLabel(active.phase, active.periodIndex, active.periodShape),
        matchTimeSeconds: seconds,
        recordedAt,
      });
    }
    setCardFor(null);
    void updateActive(current => ({ ...current, events: [...current.events, event], durationSeconds: seconds }));
  };

  const finishMatch = (): void => {
    if (!active) return;
    const seconds = liveSeconds(active, Date.now());
    const played = Math.max(seconds, 1);
    void updateActive(current => ({
      ...current,
      status: 'completed',
      phase: 'full',
      durationSeconds: played,
      elapsedBeforeRun: played,
      clockStartedAt: null,
      endedAt: nowIso(),
    }));
  };

  const elapsed = active ? liveSeconds(active, now) : 0;
  const clock = active ? displaySeconds({
    phase: active.phase,
    shape: active.periodShape,
    halfMinutes: active.halfMinutes,
    periodIndex: active.periodIndex,
    elapsedSeconds: elapsed,
    periodStartElapsed: active.periodStartElapsed,
  }) : 0;
  const added = active ? addedSeconds(clock, active.phase, active.periodShape, active.halfMinutes, active.periodIndex) : 0;
  const periodText = active ? phaseLabel(active.phase, active.periodShape, active.periodIndex) : '';
  const nameOf = (id: string): string => players.find(player => player.id === id)?.full_name ?? 'Player';
  const played = active ? minutesFromEvents(active.starters, active.bench, active.events, Math.max(elapsed, active.durationSeconds)) : {};
  const suggestions = active && (active.status === 'in_progress' || active.status === 'paused')
    ? suggestSubs({
        onPitch: active.onPitch,
        bench: [...active.bench, ...active.starters].filter(id => !active.onPitch.includes(id) && players.find(player => player.id === id)?.available !== false),
        minutes: played,
        players: players.filter(player => player.available !== false).map(player => {
          const slot = active.slots.find(item => active.assignments[item.id] === player.id);
          return { id: player.id, position: slot?.role ?? player.position_tag };
        }),
        appeared: playersWhoAppeared(active.starters, active.events),
      })
    : [];
  const overdue = active && active.status === 'in_progress' && clock >= active.snoozeUntil
    ? active.rotation.filter(swap => swap.atSeconds <= clock && active.onPitch.includes(swap.outId) && !active.onPitch.includes(swap.inId))
    : [];
  const dueAt = overdue.reduce((soonest, swap) => Math.min(soonest, swap.atSeconds), Number.POSITIVE_INFINITY);
  const due = overdue.filter(swap => swap.atSeconds === dueAt);

  const list = (
    <View style={styles.column}>
      <View style={styles.header}>
        <Text style={styles.title}>Match</Text>
        <Text style={styles.meta}>{membership?.teamName ?? 'No squad yet'}</Text>
        {preview ? <Text style={styles.meta}>Sample squad: fixtures on this screen are not saved to a club.</Text> : null}
      </View>
      {warning ? <Text style={styles.error}>{warning}</Text> : null}
      {canEdit ? (
        <Pressable style={state => pressStyle(styles.primary, state)} onPress={() => setCreating(true)} accessibilityRole="button" accessibilityLabel="Create a fixture">
          <Text style={styles.primaryLabel}>Create fixture</Text>
        </Pressable>
      ) : (
        <Text style={styles.meta}>Only a coach or manager records a match.</Text>
      )}
      {creating ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>New fixture</Text>
          <TextInput style={styles.input} value={draft.opponentName} onChangeText={opponentName => setDraft(current => ({ ...current, opponentName }))} placeholder="Opponent" placeholderTextColor={ci.color.disabledText} accessibilityLabel="Opponent" />
          <TextInput style={styles.input} value={draft.matchDate} onChangeText={matchDate => setDraft(current => ({ ...current, matchDate }))} placeholder="YYYY-MM-DD" placeholderTextColor={ci.color.disabledText} accessibilityLabel="Match date" />
          <TextInput style={styles.input} value={draft.kickoffTime} onChangeText={kickoffTime => setDraft(current => ({ ...current, kickoffTime }))} placeholder="HH:MM" placeholderTextColor={ci.color.disabledText} accessibilityLabel="Kick-off time" />
          <TextInput style={styles.input} value={draft.venue} onChangeText={venue => setDraft(current => ({ ...current, venue }))} placeholder="Venue" placeholderTextColor={ci.color.disabledText} accessibilityLabel="Venue" />
          <Text style={styles.meta}>Format</Text>
          <View style={styles.row}>
            {TEAM_FORMATS.map(format => (
              <Pressable key={format} style={state => pressStyle([styles.chip, draft.teamFormat === format && styles.chipOn], state)} onPress={() => setDraft(current => ({ ...current, teamFormat: format }))} accessibilityRole="button" accessibilityLabel={`${format}-a-side${draft.teamFormat === format ? ', selected' : ''}`}>
                <Text style={[styles.chipLabel, draft.teamFormat === format && styles.chipLabelOn]} maxFontSizeMultiplier={1.3}>{format}v{format}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            {(['home', 'away'] as HomeAway[]).map(side => (
              <Pressable key={side} style={state => pressStyle([styles.chip, draft.homeAway === side && styles.chipOn], state)} onPress={() => setDraft(current => ({ ...current, homeAway: side }))} accessibilityRole="button" accessibilityLabel={side}>
                <Text style={[styles.chipLabel, draft.homeAway === side && styles.chipLabelOn]}>{side === 'home' ? 'Home' : 'Away'}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <Pressable style={state => pressStyle(styles.primary, state)} onPress={() => void createFixture()} accessibilityRole="button" accessibilityLabel="Save fixture">
              <Text style={styles.primaryLabel}>Save fixture</Text>
            </Pressable>
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => setCreating(false)} accessibilityRole="button" accessibilityLabel="Cancel fixture">
              <Text style={styles.secondaryLabel}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {phase === 'loading' ? <ActivityIndicator color={ci.color.primary} /> : null}
      {matches.length === 0 && phase === 'ready' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>No fixtures yet</Text>
          <Text style={styles.meta}>Create the next match, pick the squad, then record goals and substitutions on the pitch.</Text>
        </View>
      ) : null}
      {matches.map(match => (
        <Pressable key={match.id} style={state => pressStyle([styles.card, match.id === activeId && styles.cardOn], state)} onPress={() => setActiveId(match.id)} accessibilityRole="button" accessibilityLabel={`${match.opponentName}, ${match.status}`}>
          <Text style={styles.cardTitle}>{match.homeAway === 'home' ? 'Home' : 'Away'} v {match.opponentName}</Text>
          <Text style={styles.meta}>{match.matchDate}{match.venue ? ` · ${match.venue}` : ''} · {match.status.replace('_', ' ')}</Text>
          {match.status === 'completed' ? <Text style={styles.score}>{match.teamGoals} – {match.opponentGoals}</Text> : null}
        </Pressable>
      ))}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );

  const recorder = active ? (
    <View style={styles.column}>
      <Text style={styles.title}>{active.homeAway === 'home' ? 'Home' : 'Away'} v {active.opponentName}</Text>
      <Text style={styles.meta} maxFontSizeMultiplier={1.3}>{active.matchDate}{active.venue ? ` · ${active.venue}` : ''} · {active.teamFormat ?? 7}v{active.teamFormat ?? 7}</Text>
      <View style={styles.card}>
        <Text style={styles.period}>{periodText}</Text>
        <Text style={styles.clock}>{formatClock(clock)}</Text>
        {added > 0 ? <Text style={styles.meta}>Added time +{formatClock(added)}</Text> : null}
        {active.status === 'paused' && active.phase !== 'break' ? <Text style={styles.paused}>Clock paused</Text> : null}
        <Text style={styles.score}>{active.teamGoals} – {active.opponentGoals}</Text>
        {canEdit && active.status === 'scheduled' ? (
          <Pressable style={state => pressStyle(styles.go, state)} onPress={() => setPreviewLineup(true)} accessibilityRole="button" accessibilityLabel="Review starting lineup">
            <Text style={styles.goLabel}>Review lineup</Text>
          </Pressable>
        ) : null}
        {canEdit && (active.status === 'in_progress' || (active.status === 'paused' && active.phase !== 'break')) ? (
          <View style={styles.row}>
            {active.status === 'in_progress' ? (
              <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => pauseClock({ status: 'paused' })} accessibilityRole="button" accessibilityLabel="Pause clock">
                <Text style={styles.secondaryLabel}>Pause</Text>
              </Pressable>
            ) : null}
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={endPeriod} accessibilityRole="button" accessibilityLabel={active.periodShape === 'quarters' && active.periodIndex !== 2 ? 'End quarter' : 'Half time'}>
              <Text style={styles.secondaryLabel}>{active.periodShape === 'quarters' && active.periodIndex !== 2 && active.periodIndex !== 4 ? 'End quarter' : active.periodIndex >= (active.periodShape === 'quarters' ? 4 : 2) ? 'Full time' : 'Half time'}</Text>
            </Pressable>
            <Pressable style={state => pressStyle(styles.primary, state)} onPress={() => setGoalFor('pick')} accessibilityRole="button" accessibilityLabel="Record a goal">
              <Text style={styles.primaryLabel}>Goal</Text>
            </Pressable>
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => void updateActive(current => ({ ...current, opponentGoals: current.opponentGoals + 1 }))} accessibilityRole="button" accessibilityLabel="Opponent goal">
              <Text style={styles.secondaryLabel}>They scored</Text>
            </Pressable>
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => setSmartOpen(current => !current)} accessibilityRole="button" accessibilityLabel="Smart subs">
              <Text style={styles.secondaryLabel}>Smart subs</Text>
            </Pressable>
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => setCardFor('card_yellow')} accessibilityRole="button" accessibilityLabel="Record a yellow card">
              <Text style={styles.secondaryLabel}>Yellow</Text>
            </Pressable>
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => setCardFor('card_red')} accessibilityRole="button" accessibilityLabel="Record a red card">
              <Text style={styles.secondaryLabel}>Red</Text>
            </Pressable>
          </View>
        ) : null}
        {canEdit && active.status === 'paused' && active.phase !== 'break' ? (
          <Pressable style={state => pressStyle(styles.go, state)} onPress={resumeClock} accessibilityRole="button" accessibilityLabel="Resume clock">
            <Text style={styles.goLabel}>Resume</Text>
          </Pressable>
        ) : null}
        {canEdit && active.phase === 'break' && htReady ? (
          <Pressable style={state => pressStyle(styles.go, state)} onPress={startNextPeriod} accessibilityRole="button" accessibilityLabel={active.periodShape === 'halves' || active.periodIndex === 2 ? 'Start second half' : 'Start next quarter'}>
            <Text style={styles.goLabel}>{active.periodShape === 'halves' || active.periodIndex === 2 ? 'Start second half' : 'Start next quarter'}</Text>
          </Pressable>
        ) : null}
      </View>

      {goalFor ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{assistFor === null && goalFor !== 'pick' ? 'Assist, or skip' : 'Who scored?'}</Text>
          {players.filter(player => (active.onPitch.includes(player.id) || active.starters.includes(player.id) || active.bench.includes(player.id)) && (goalFor === 'pick' || player.id !== goalFor)).map(player => (
            <Pressable
              key={player.id}
              style={state => pressStyle(styles.playerPick, state)}
              onPress={() => {
                if (goalFor === 'pick') setGoalFor(player.id);
                else recordGoal(goalFor, player.id === goalFor ? null : player.id);
              }}
              accessibilityRole="button"
              accessibilityLabel={player.full_name}
            >
              <Text style={styles.playerName}>{player.shirt_number} {player.full_name}</Text>
            </Pressable>
          ))}
          {goalFor !== 'pick' ? (
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => recordGoal(goalFor, null)} accessibilityRole="button" accessibilityLabel="No assist">
              <Text style={styles.secondaryLabel}>No assist</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {cardFor ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{cardFor === 'card_yellow' ? 'Who got the yellow card?' : 'Who got the red card?'}</Text>
          {players.filter(player => active.onPitch.includes(player.id) || active.starters.includes(player.id) || active.bench.includes(player.id)).map(player => (
            <Pressable key={player.id} style={state => pressStyle(styles.playerPick, state)} onPress={() => recordCard(player.id, cardFor)} accessibilityRole="button" accessibilityLabel={`${cardFor === 'card_yellow' ? 'Yellow' : 'Red'} card for ${player.full_name}`}>
              <Text style={styles.playerName}>{player.shirt_number} {player.full_name}</Text>
            </Pressable>
          ))}
          <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => setCardFor(null)} accessibilityRole="button" accessibilityLabel="Cancel card">
            <Text style={styles.secondaryLabel}>Cancel</Text>
          </Pressable>
        </View>
      ) : null}

      {previewLineup && active.status === 'scheduled' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Here's your starting lineup</Text>
          <Text style={styles.meta}>{active.formationName} · {active.halfMinutes} min {active.periodShape === 'quarters' ? 'quarters' : 'halves'}</Text>
          <PitchShell title="Pitch" summary={`${active.formationName} · ${Object.keys(active.assignments).length} on the pitch`} editing={pitchEdit} collapsed={Boolean(pitchCollapsed.preview)} canEdit={false} onToggleEdit={() => setPitchEdit(current => !current)} onToggleCollapse={() => { setPitchEdit(false); setCollapsed('preview', !pitchCollapsed.preview); }}>
          <FormationPitch
            slots={active.slots}
            assignments={active.assignments}
            selectedSlot={null}
            nameOf={nameOf}
            shirtOf={id => String(players.find(player => player.id === id)?.shirt_number ?? '')}
            fitOf={(slot, playerId) => fitsSlot(players.find(player => player.id === playerId)?.position_tag, slot.role)}
            onSelectSlot={() => undefined}
            kit={kit}
            editMode={pitchEdit}
            badgeOf={id => active.captainId === id ? 'C' : players.find(player => player.id === id)?.available === false ? '!' : null}
            detailOf={(_id, slot) => slot.label}
            height={layout.phone ? 460 : 500}
          />
          </PitchShell>
          <Text style={styles.meta}>Bench: {active.bench.length === 0 ? 'none' : active.bench.map(id => nameOf(id)).join(', ')}</Text>
          <View style={styles.row}>
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => setPreviewLineup(false)} accessibilityRole="button" accessibilityLabel="Edit lineup">
              <Text style={styles.secondaryLabel}>Edit</Text>
            </Pressable>
            <Pressable style={state => pressStyle(styles.go, state)} onPress={startMatch} accessibilityRole="button" accessibilityLabel="Kick off">
              <Text style={styles.goLabel}>Kick off</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {active.phase === 'break' && canEdit ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{periodText === 'HT' ? 'Half time' : 'Break'}</Text>
          <Text style={styles.meta}>Change the formation, lineup and rotation plan, then confirm the preview before the next period.</Text>
          <View style={styles.row}>
            {presetsFor(active.teamFormat).map(formation => (
              <Pressable key={formation.name} style={state => pressStyle([styles.chip, active.formationName === formation.name && styles.chipOn], state)} onPress={() => { setHtReady(false); chooseFormation(formation.name, formation.slots); }} accessibilityRole="button" accessibilityLabel={`Preview formation ${formation.name}`}>
                <Text style={[styles.chipLabel, active.formationName === formation.name && styles.chipLabelOn]}>{formation.name}</Text>
              </Pressable>
            ))}
          </View>
          <PitchShell title="Half-time pitch" summary={`${active.formationName} · ${formatClock(clock)} · ${active.teamGoals}–${active.opponentGoals}`} editing={pitchEdit} collapsed={Boolean(pitchCollapsed.break)} canEdit={canEdit} onToggleEdit={() => { setCollapsed('break', false); setPitchEdit(current => !current); }} onToggleCollapse={() => { setPitchEdit(false); setCollapsed('break', !pitchCollapsed.break); }}>
          <FormationPitch
            slots={active.slots}
            assignments={active.assignments}
            selectedSlot={selectedSlot}
            nameOf={nameOf}
            shirtOf={id => String(players.find(player => player.id === id)?.shirt_number ?? '')}
            fitOf={(slot, playerId) => fitsSlot(players.find(player => player.id === playerId)?.position_tag, slot.role)}
            onSelectSlot={slotId => {
              if (pitchEdit && selectedSlot && selectedSlot !== slotId) {
                swapSlots(selectedSlot, slotId);
                setSelectedSlot(slotId);
                return;
              }
              setSelectedSlot(current => current === slotId ? null : slotId);
            }}
            onMoveSlot={moveSlot}
            onSwapSlots={swapSlots}
            kit={kit}
            editMode={pitchEdit}
            editable={canEdit}
            badgeOf={id => active.captainId === id ? 'C' : players.find(player => player.id === id)?.available === false ? '!' : null}
            detailOf={(_id, slot) => slot.label}
            height={layout.phone ? 460 : 500}
          />
          </PitchShell>
          <Text style={styles.meta}>{pitchEdit ? 'Tap a shirt, then drag it or tap another shirt to swap.' : selectedSlot ? 'Tap a player to place them.' : 'Tap Move to rearrange shirts. Tap a slot, then a player, to change the lineup.'}</Text>
          {players.map(player => (
            <Pressable key={player.id} style={state => pressStyle(styles.boardRow, state)} onPress={() => placeOnSlot(player.id)} accessibilityRole="button" accessibilityLabel={`Place ${player.full_name}`}>
              <Text style={styles.playerName}>{player.shirt_number} {player.full_name}</Text>
            </Pressable>
          ))}
          <Pressable style={state => pressStyle(styles.primary, state)} onPress={() => void updateActive(current => ({
            ...current,
            rotation: planRotation({
              starters: current.onPitch,
              bench: [...current.bench, ...current.starters].filter(id => !current.onPitch.includes(id)),
              players: players.map(player => ({ id: player.id, position: current.slots.find(slot => current.assignments[slot.id] === player.id)?.role ?? player.position_tag })),
              interval: current.subInterval,
              matchSeconds: current.planMinutes * 60,
              mintId: mintRowId,
            }),
          }))} accessibilityRole="button" accessibilityLabel="Regenerate rotation plan">
            <Text style={styles.primaryLabel}>Update rotation plan</Text>
          </Pressable>
          <Pressable style={state => pressStyle(styles.go, state)} onPress={() => setHtReady(true)} accessibilityRole="button" accessibilityLabel="Confirm half time lineup">
            <Text style={styles.goLabel}>Confirm preview</Text>
          </Pressable>
        </View>
      ) : null}

      {active.status === 'scheduled' && canEdit && !previewLineup ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>1. Match format</Text>
          <Text style={styles.meta}>Pick the format, then the shape. The same format chips are used when the fixture is created.</Text>
          <View style={styles.row}>
            {TEAM_FORMATS.map(format => (
              <Pressable key={format} style={state => pressStyle([styles.chip, active.teamFormat === format && styles.chipOn], state)} onPress={() => chooseFormat(format)} accessibilityRole="button" accessibilityLabel={`${format}-a-side${active.teamFormat === format ? ', selected' : ''}`}>
                <Text style={[styles.chipLabel, active.teamFormat === format && styles.chipLabelOn]}>{format}v{format}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {active.status === 'scheduled' && canEdit && !previewLineup ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>2. Formation</Text>
          <View style={styles.row}>
            {presetsFor(active.teamFormat).map(formation => (
              <Pressable key={formation.name} style={state => pressStyle([styles.chip, active.formationName === formation.name && styles.chipOn], state)} onPress={() => chooseFormation(formation.name, formation.slots)} accessibilityRole="button" accessibilityLabel={`Formation ${formation.name}`}>
                <Text style={[styles.chipLabel, active.formationName === formation.name && styles.chipLabelOn]}>{formation.name}</Text>
              </Pressable>
            ))}
            <Pressable style={state => pressStyle([styles.chip, active.formationName.startsWith('Custom') && styles.chipOn], state)} onPress={() => {
              const built = customFormation(active.teamFormat, customRows.defenders, customRows.midfielders, customRows.forwards);
              if (built) chooseFormation(built.name, built.slots);
            }} accessibilityRole="button" accessibilityLabel="Custom formation">
              <Text style={[styles.chipLabel, active.formationName.startsWith('Custom') && styles.chipLabelOn]}>Custom</Text>
            </Pressable>
          </View>
          <Text style={styles.meta}>Custom rows must add up to {active.teamFormat - 1} outfield players.</Text>
          <View style={styles.row}>
            {(['defenders', 'midfielders', 'forwards'] as const).map(row => (
              <View key={row} style={styles.row}>
                <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => setCustomRows(current => ({ ...current, [row]: Math.max(0, current[row] - 1) }))} accessibilityRole="button" accessibilityLabel={`Fewer ${row}`}>
                  <Text style={styles.chipLabel}>−</Text>
                </Pressable>
                <Text style={styles.playerName}>{customRows[row]} {row}</Text>
                <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => setCustomRows(current => ({ ...current, [row]: current[row] + 1 }))} accessibilityRole="button" accessibilityLabel={`More ${row}`}>
                  <Text style={styles.chipLabel}>+</Text>
                </Pressable>
              </View>
            ))}
          </View>
          {active.formationName.startsWith('Custom') ? (
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={resetFormation} accessibilityRole="button" accessibilityLabel="Reset to preset">
              <Text style={styles.secondaryLabel}>Reset to preset</Text>
            </Pressable>
          ) : null}
          <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => {
            const built = customFormation(active.teamFormat, customRows.defenders, customRows.midfielders, customRows.forwards);
            if (!built) setError(`Custom rows must add up to ${active.teamFormat - 1}.`);
            else {
              setError(null);
              chooseFormation(built.name, built.slots);
            }
          }} accessibilityRole="button" accessibilityLabel="Apply custom formation">
            <Text style={styles.secondaryLabel}>Apply custom layout</Text>
          </Pressable>
        </View>
      ) : null}

      {active.status === 'scheduled' && canEdit && !previewLineup ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>3. Starting lineup</Text>
          <Text style={styles.meta}>{pitchEdit ? 'Tap a shirt, then drag it or tap another shirt to swap. Tap Done when you are finished.' : selectedSlot ? 'Now tap a player to place them in that slot.' : 'Tap Move to rearrange shirts. Tap a slot, then tap a player. Players left over are the bench.'}</Text>
          <View style={layout.split ? styles.setupSplit : undefined}>
            <View style={layout.split ? styles.setupPitch : undefined}>
              <PitchShell title="Pitch" summary={`${active.formationName} · ${Object.keys(active.assignments).length} on the pitch`} editing={pitchEdit} collapsed={Boolean(pitchCollapsed.setup)} canEdit={canEdit} onToggleEdit={() => { setCollapsed('setup', false); setPitchEdit(current => !current); }} onToggleCollapse={() => { setPitchEdit(false); setCollapsed('setup', !pitchCollapsed.setup); }}>
              <FormationPitch
                slots={active.slots}
                assignments={active.assignments}
                selectedSlot={selectedSlot}
            nameOf={nameOf}
            shirtOf={id => String(players.find(player => player.id === id)?.shirt_number ?? '')}
            fitOf={(slot, playerId) => fitsSlot(players.find(player => player.id === playerId)?.position_tag, slot.role)}
            onSelectSlot={slotId => {
              if (dragPlayer) {
                void updateActive(current => applyAssignments(current, placePlayer(current.assignments, slotId, dragPlayer)));
                setDragPlayer(null);
                return;
              }
              if (pitchEdit && selectedSlot && selectedSlot !== slotId) {
                swapSlots(selectedSlot, slotId);
                setSelectedSlot(slotId);
                return;
              }
              setSelectedSlot(current => current === slotId ? null : slotId);
            }}
            onMoveSlot={moveSlot}
            onSwapSlots={swapSlots}
            kit={kit}
            editMode={pitchEdit}
            editable={canEdit}
            badgeOf={id => active.captainId === id ? 'C' : players.find(player => player.id === id)?.available === false ? '!' : null}
            detailOf={(_id, slot) => slot.label}
            height={layout.phone ? 460 : 500}
              />
              </PitchShell>
            </View>
            <View style={layout.split ? styles.setupList : undefined}>
              {selectedSlot && active.assignments[selectedSlot] ? (
                <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => void updateActive(current => ({ ...current, captainId: current.assignments[selectedSlot] ?? null }))} accessibilityRole="button" accessibilityLabel="Make captain">
                  <Text style={styles.secondaryLabel}>Make captain</Text>
                </Pressable>
              ) : null}
              {selectedSlot && active.assignments[selectedSlot] ? (
                <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => {
                  void updateActive(current => applyAssignments(current, clearSlot(current.assignments, selectedSlot)));
                  setSelectedSlot(null);
                }} accessibilityRole="button" accessibilityLabel="Clear selected slot">
                  <Text style={styles.secondaryLabel}>Clear slot</Text>
                </Pressable>
              ) : null}
              {players.map(player => {
                const slot = active.slots.find(item => active.assignments[item.id] === player.id);
                const selected = active.slots.find(item => item.id === selectedSlot);
                const hint = selected
                  ? fitsSlot(player.position_tag, selected.role) ? `Fits ${selected.label}` : `${player.position_tag ?? 'No position'} · slot wants ${selected.role}`
                  : slot ? `Starting · ${slot.label}` : 'Bench';
                return (
                  <Pressable
                    key={player.id}
                    style={state => pressStyle([styles.boardRow, selected && fitsSlot(player.position_tag, selected.role) && styles.boardOn], state)}
                    onPress={() => placeOnSlot(player.id)}
                    onLongPress={() => setDragPlayer(player.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`${player.full_name}, ${hint}`}
                  >
                    <Text style={styles.playerName}>{player.shirt_number} {player.full_name}</Text>
                    <Text style={styles.meta}>{dragPlayer === player.id ? 'Drop on a shirt to place or swap' : hint}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <Text style={styles.cardTitle}>4. Bench</Text>
          <Text style={styles.meta}>{active.bench.length === 0 ? 'Everyone is on the pitch.' : active.bench.map(id => nameOf(id)).join(', ')}</Text>
          <View style={styles.row}>
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={saveTemplate} accessibilityRole="button" accessibilityLabel="Save lineup template">
              <Text style={styles.secondaryLabel}>Save template</Text>
            </Pressable>
            {savedTemplate ? (
              <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => loadTemplate(savedTemplate)} accessibilityRole="button" accessibilityLabel="Load saved lineup template">
                <Text style={styles.secondaryLabel}>Load template</Text>
              </Pressable>
            ) : null}
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={loadLastLineup} accessibilityRole="button" accessibilityLabel="Load last match lineup">
              <Text style={styles.secondaryLabel}>Load last lineup</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {(active.status === 'in_progress' || active.status === 'paused') && canEdit ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Formation · {active.formationName}</Text>
          <Text style={styles.meta}>Change the shape and the players on the pitch move to the new slots.</Text>
          <View style={styles.row}>
            {presetsFor(active.teamFormat).map(formation => (
              <Pressable key={formation.name} style={state => pressStyle([styles.chip, active.formationName === formation.name && styles.chipOn], state)} onPress={() => chooseFormation(formation.name, formation.slots)} accessibilityRole="button" accessibilityLabel={`Change formation to ${formation.name}`}>
                <Text style={[styles.chipLabel, active.formationName === formation.name && styles.chipLabelOn]}>{formation.name}</Text>
              </Pressable>
            ))}
          </View>
          <PitchShell title="Pitch" summary={`${active.formationName} · ${formatClock(clock)} · ${active.teamGoals}–${active.opponentGoals}`} editing={pitchEdit} collapsed={Boolean(pitchCollapsed.live)} canEdit={canEdit} onToggleEdit={() => { setCollapsed('live', false); setPitchEdit(current => !current); }} onToggleCollapse={() => { setPitchEdit(false); setCollapsed('live', !pitchCollapsed.live); }}>
          <FormationPitch
            slots={active.slots}
            assignments={active.assignments}
            selectedSlot={pitchEdit ? selectedSlot : active.slots.find(slot => active.assignments[slot.id] === picked)?.id ?? null}
            nameOf={nameOf}
            shirtOf={id => String(players.find(player => player.id === id)?.shirt_number ?? '')}
            fitOf={(slot, playerId) => fitsSlot(players.find(player => player.id === playerId)?.position_tag, slot.role)}
            onSelectSlot={slotId => {
              if (pitchEdit) {
                if (selectedSlot && selectedSlot !== slotId) {
                  swapSlots(selectedSlot, slotId);
                  setSelectedSlot(slotId);
                  return;
                }
                setSelectedSlot(slotId);
                return;
              }
              const playerId = active.assignments[slotId];
              if (playerId) choosePlayer(playerId);
            }}
            onMoveSlot={moveSlot}
            onSwapSlots={swapSlots}
            kit={kit}
            editMode={pitchEdit}
            editable={canEdit}
            badgeOf={id => active.captainId === id ? 'C' : due.some(swap => swap.outId === id || swap.inId === id) ? 'S' : players.find(player => player.id === id)?.available === false ? '!' : null}
            detailOf={id => formatPlayed(played[id] ?? 0)}
            height={layout.phone ? 460 : 500}
          />
          </PitchShell>
        </View>
      ) : null}

      {active.status === 'scheduled' && canEdit && !previewLineup ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>5. Rotation plan</Text>
          <Text style={styles.meta}>Set how often to rotate. The plan aims for equal minutes and you can change any swap.</Text>
          <View style={styles.row}>
            {INTERVALS.map(option => (
              <Pressable key={option.label} style={state => pressStyle([styles.chip, sameInterval(active.subInterval, option.value) && styles.chipOn], state)} onPress={() => void updateActive(current => ({ ...current, subInterval: option.value }))} accessibilityRole="button" accessibilityLabel={option.label}>
                <Text style={[styles.chipLabel, sameInterval(active.subInterval, option.value) && styles.chipLabelOn]}>{option.label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            {[15, 20, 25, 30].map(minutes => (
              <Pressable key={minutes} style={state => pressStyle([styles.chip, active.halfMinutes === minutes && styles.chipOn], state)} onPress={() => void updateActive(current => ({ ...current, halfMinutes: minutes, planMinutes: minutes * 2 }))} accessibilityRole="button" accessibilityLabel={`${minutes} minute half`}>
                <Text style={[styles.chipLabel, active.halfMinutes === minutes && styles.chipLabelOn]}>{minutes} min half</Text>
              </Pressable>
            ))}
            {(['halves', 'quarters'] as PeriodShape[]).map(shape => (
              <Pressable key={shape} style={state => pressStyle([styles.chip, active.periodShape === shape && styles.chipOn], state)} onPress={() => void updateActive(current => ({ ...current, periodShape: shape }))} accessibilityRole="button" accessibilityLabel={shape === 'halves' ? 'Play halves' : 'Play quarters'}>
                <Text style={[styles.chipLabel, active.periodShape === shape && styles.chipLabelOn]}>{shape === 'halves' ? 'Halves' : 'Quarters'}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable style={state => pressStyle(styles.primary, state)} onPress={() => void updateActive(current => ({
            ...current,
            rotation: planRotation({
              starters: current.starters,
              bench: current.bench,
              players: players.map(player => ({ id: player.id, position: current.slots.find(slot => current.assignments[slot.id] === player.id)?.role ?? player.position_tag })),
              interval: current.subInterval,
              matchSeconds: current.planMinutes * 60,
              mintId: mintRowId,
            }),
          }))} accessibilityRole="button" accessibilityLabel="Generate rotation plan">
            <Text style={styles.primaryLabel}>Generate plan</Text>
          </Pressable>
          {active.rotation.map(swap => (
            <View key={swap.id} style={styles.squadRow}>
              <Text style={styles.playerName}>{formatClock(swap.atSeconds)} · {nameOf(swap.inId)} on for {nameOf(swap.outId)}</Text>
              <View style={styles.row}>
                <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => setEditSwap({ id: swap.id, side: 'out' })} accessibilityRole="button" accessibilityLabel={`Change who comes off at ${formatClock(swap.atSeconds)}`}>
                  <Text style={styles.chipLabel}>Change off</Text>
                </Pressable>
                <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => setEditSwap({ id: swap.id, side: 'in' })} accessibilityRole="button" accessibilityLabel={`Change who comes on at ${formatClock(swap.atSeconds)}`}>
                  <Text style={styles.chipLabel}>Change on</Text>
                </Pressable>
                <Pressable style={state => pressStyle(styles.chip, state)} onPress={() => void updateActive(current => ({ ...current, rotation: current.rotation.filter(item => item.id !== swap.id) }))} accessibilityRole="button" accessibilityLabel="Remove planned swap">
                  <Text style={styles.chipLabel}>Remove</Text>
                </Pressable>
              </View>
            </View>
          ))}
          {editSwap ? (
            <View>
              <Text style={styles.meta}>{editSwap.side === 'out' ? 'Who comes off in this slot?' : 'Who comes on in this slot?'}</Text>
              {[...active.starters, ...active.bench].map(id => (
                <Pressable key={id} style={state => pressStyle(styles.playerPick, state)} onPress={() => {
                  void updateActive(current => ({
                    ...current,
                    rotation: current.rotation.map(swap => swap.id === editSwap.id ? { ...swap, [editSwap.side === 'out' ? 'outId' : 'inId']: id } : swap),
                  }));
                  setEditSwap(null);
                }} accessibilityRole="button" accessibilityLabel={nameOf(id)}>
                  <Text style={styles.playerName}>{nameOf(id)}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Pressable style={state => pressStyle(styles.go, state)} onPress={() => setPreviewLineup(true)} accessibilityRole="button" accessibilityLabel="Review starting lineup">
            <Text style={styles.goLabel}>6. Review lineup</Text>
          </Pressable>
        </View>
      ) : null}

      {undoNote ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{undoNote}</Text>
          <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => { undoLastSub(); setUndoNote(null); }} accessibilityRole="button" accessibilityLabel="Undo the last substitution">
            <Text style={styles.secondaryLabel}>Undo</Text>
          </Pressable>
        </View>
      ) : null}

      {due.length > 0 && active.status === 'in_progress' ? (
        <View style={styles.remind}>
          <Text style={styles.remindTitle}>Sub due</Text>
          <Text style={styles.remindText}>{nameOf(due[0]?.inId ?? '')} on for {nameOf(due[0]?.outId ?? '')}</Text>
          <View style={styles.row}>
            <Pressable style={state => pressStyle(styles.go, state)} onPress={() => recordSubs(due.slice(0, 1).map(swap => ({ outId: swap.outId, inId: swap.inId })))} accessibilityRole="button" accessibilityLabel="Make sub">
              <Text style={styles.goLabel}>Make sub</Text>
            </Pressable>
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => void updateActive(current => ({ ...current, snoozeUntil: clock + 120 }))} accessibilityRole="button" accessibilityLabel="Snooze substitution reminder">
              <Text style={styles.secondaryLabel}>Snooze</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {active.status === 'in_progress' || active.status === 'paused' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bench</Text>
          <View style={styles.row}>
            {[...active.bench, ...active.starters].filter(id => !active.onPitch.includes(id)).map(id => (
              <Pressable key={id} style={state => pressStyle([styles.benchChip, picked === id && styles.boardOn], state)} onPress={() => choosePlayer(id)} accessibilityRole="button" accessibilityLabel={`${nameOf(id)}, ${formatPlayed(played[id] ?? 0)}, on the bench`}>
                <Text style={styles.playerName}>{players.find(player => player.id === id)?.shirt_number} {nameOf(id).split(' ').slice(-1)[0]}</Text>
                <Text style={styles.minutes}>{formatPlayed(played[id] ?? 0)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {smartOpen && (active.status === 'in_progress' || active.status === 'paused') ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Smart subs</Text>
          {suggestions[0] ? (
            <Pressable style={state => pressStyle(styles.go, state)} onPress={() => { const top = suggestions[0]; if (top) recordSubs([{ outId: top.outId, inId: top.inId }]); }} accessibilityRole="button" accessibilityLabel="Make sub">
              <Text style={styles.goLabel}>Make sub · {nameOf(suggestions[0]?.inId ?? '')} on for {nameOf(suggestions[0]?.outId ?? '')}</Text>
            </Pressable>
          ) : <Text style={styles.meta}>No suggestion right now.</Text>}
          <Pressable style={state => pressStyle(queueMode ? styles.primary : styles.secondary, state)} onPress={() => { setQueueMode(current => !current); setPicked(null); }} accessibilityRole="button" accessibilityLabel={queueMode ? 'Stop queueing substitutions' : 'Queue several substitutions'}>
            <Text style={queueMode ? styles.primaryLabel : styles.secondaryLabel}>{queueMode ? 'Queueing' : 'Queue subs'}</Text>
          </Pressable>
          {pending.length > 0 ? (
            <Pressable style={state => pressStyle(styles.go, state)} onPress={() => recordSubs(pending)} accessibilityRole="button" accessibilityLabel="Confirm queued substitutions">
              <Text style={styles.goLabel}>Confirm {pending.length} subs</Text>
            </Pressable>
          ) : null}
          {active.rotation.map(swap => (
            <Text key={swap.id} style={styles.meta}>{formatClock(swap.atSeconds)} · {nameOf(swap.inId)} on for {nameOf(swap.outId)}</Text>
          ))}
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Squad</Text>
        {players.map(player => {
          const listed = active.starters.includes(player.id) ? 'starter' : active.bench.includes(player.id) ? 'bench' : 'out';
          return (
            <View key={player.id} style={styles.squadRow}>
              <Text style={styles.playerName}>{player.shirt_number} {player.full_name}</Text>
              <Text style={styles.meta}>{active.status === 'scheduled' ? (listed === 'starter' ? 'Starting' : listed === 'bench' ? 'Bench' : 'Not placed') : active.status === 'completed' || active.status === 'in_progress' || active.status === 'paused' ? formatPlayed(played[player.id] ?? 0) : listed}</Text>
            </View>
          );
        })}
      </View>

      {active.events.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Match log</Text>
          {active.events.map(event => (
            <Text key={event.id} style={styles.meta}>
              {formatClock(event.matchTimeSeconds)} · {event.kind === 'substitution' ? `Sub: ${nameOf(event.actorPlayerId)} on for ${nameOf(event.secondPlayerId ?? '')}` : event.kind === 'card_yellow' ? `Yellow card ${nameOf(event.actorPlayerId)}` : event.kind === 'card_red' ? `Red card ${nameOf(event.actorPlayerId)}` : `${event.kind} ${nameOf(event.actorPlayerId)}`}
            </Text>
          ))}
        </View>
      ) : null}

      {active.status === 'completed' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Minutes</Text>
          {Object.entries(minutesFromEvents(active.starters, active.bench, active.events, active.durationSeconds)).map(([id, seconds]) => (
            <Text key={id} style={styles.meta}>{nameOf(id)} · {formatPlayed(seconds)}</Text>
          ))}
        </View>
      ) : null}
    </View>
  ) : (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>No match selected</Text>
      <Text style={styles.meta}>Pick a fixture to choose the squad and run the clock.</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {layout.split ? (
        <View style={styles.split}>
          <ScrollView style={styles.splitList} contentContainerStyle={styles.screen}>{list}</ScrollView>
          <ScrollView style={styles.splitDetail} contentContainerStyle={styles.screen} scrollEnabled={!pitchEdit}>{recorder}</ScrollView>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.screen}
          keyboardShouldPersistTaps="handled"
          scrollEnabled={!pitchEdit}
          onScroll={event => {
            const y = event.nativeEvent.contentOffset.y;
            if (active && (active.status === 'in_progress' || active.status === 'paused') && y > scrollY.current + 24 && !collapsedRef.current.live) setCollapsed('live', true);
            scrollY.current = y;
          }}
          scrollEventThrottle={64}
        >
          {active ? recorder : list}
          {active ? (
            <Pressable style={state => pressStyle(styles.secondary, state)} onPress={() => setActiveId(null)} accessibilityRole="button" accessibilityLabel="Back to fixtures">
              <Text style={styles.secondaryLabel}>Back to fixtures</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
};

const fromServer = (value: unknown, teamId: string): LiveMatch | null => {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.id !== 'string' || typeof raw.opponent_name !== 'string' || typeof raw.match_date !== 'string') return null;
  const lineup = Array.isArray(raw.match_players) ? raw.match_players : [];
  const events = Array.isArray(raw.match_events) ? raw.match_events : [];
  const starters = lineup.filter(row => row && typeof row === 'object' && (row as { listed_as?: string }).listed_as === 'starter').map(row => String((row as { player_id: string }).player_id));
  const bench = lineup.filter(row => row && typeof row === 'object' && (row as { listed_as?: string }).listed_as === 'bench').map(row => String((row as { player_id: string }).player_id));
  const lineupIds: Record<string, string> = {};
  for (const row of lineup) {
    if (row && typeof row === 'object' && typeof (row as { id?: string }).id === 'string' && typeof (row as { player_id?: string }).player_id === 'string') {
      lineupIds[(row as { player_id: string }).player_id] = (row as { id: string }).id;
    }
  }
  return {
    id: raw.id,
    teamId,
    opponentName: raw.opponent_name,
    matchDate: raw.match_date,
    kickoffAt: typeof raw.kickoff_at === 'string' ? raw.kickoff_at : null,
    venue: typeof raw.venue === 'string' ? raw.venue : '',
    homeAway: raw.home_away === 'away' ? 'away' : 'home',
    teamFormat: isTeamFormat(raw.team_format) ? raw.team_format : 7,
    status: raw.status === 'in_progress' || raw.status === 'paused' || raw.status === 'completed' ? raw.status : 'scheduled',
    periodLabel: raw.period_label === '2nd Half' ? '2nd Half' : '1st Half',
    durationSeconds: typeof raw.duration_seconds === 'number' ? raw.duration_seconds : 0,
    teamGoals: typeof raw.team_goals === 'number' ? raw.team_goals : 0,
    opponentGoals: typeof raw.opponent_goals === 'number' ? raw.opponent_goals : 0,
    endedAt: typeof raw.ended_at === 'string' ? raw.ended_at : null,
    recordedAt: typeof raw.recorded_at === 'string' ? raw.recorded_at : new Date().toISOString(),
    clockStartedAt: null,
    elapsedBeforeRun: typeof raw.duration_seconds === 'number' ? raw.duration_seconds : 0,
    starters,
    bench,
    lineupIds,
    onPitch: starters,
    subInterval: { kind: 'every', minutes: 10 },
    planMinutes: 40,
    rotation: [],
    snoozeUntil: 0,
    halfMinutes: 20,
    periodShape: 'halves',
    phase: raw.status === 'completed' ? 'full' : raw.status === 'scheduled' ? 'scheduled' : 'first',
    periodIndex: 1,
    periodStartElapsed: 0,
    captainId: null,
    formationName: typeof raw.formation === 'string' && raw.formation ? raw.formation : '2-3-1',
    slots: [],
    assignments: {},
    events: events.flatMap(item => {
      if (!item || typeof item !== 'object') return [];
      const event = item as Record<string, unknown>;
      if (event.deleted_at || (event.kind !== 'goal' && event.kind !== 'assist' && event.kind !== 'substitution' && event.kind !== 'card_yellow' && event.kind !== 'card_red')) return [];
      return [{
        id: String(event.id ?? ''),
        kind: event.kind,
        actorPlayerId: String(event.actor_player_id ?? ''),
        secondPlayerId: typeof event.second_player_id === 'string' ? event.second_player_id : null,
        linkEventId: typeof event.link_event_id === 'string' ? event.link_event_id : null,
        periodLabel: event.period_label === '2nd Half' ? '2nd Half' : '1st Half',
        matchTimeSeconds: typeof event.match_time_seconds === 'number' ? event.match_time_seconds : 0,
        recordedAt: typeof event.recorded_at === 'string' ? event.recorded_at : new Date().toISOString(),
      }];
    }),
  };
};

const INTERVALS: { label: string; value: SubInterval }[] = [
  { label: 'Every 5 min', value: { kind: 'every', minutes: 5 } },
  { label: 'Every 10 min', value: { kind: 'every', minutes: 10 } },
  { label: 'Every 15 min', value: { kind: 'every', minutes: 15 } },
  { label: 'Each half', value: { kind: 'half' } },
  { label: 'Each quarter', value: { kind: 'quarter' } },
];

const sameInterval = (left: SubInterval, right: SubInterval): boolean =>
  left.kind === right.kind && (left.kind !== 'every' || right.kind !== 'every' || left.minutes === right.minutes);

const styles = {
  flex: { flex: 1 },
  split: { flex: 1, flexDirection: 'row' as const },
  splitList: { flex: 1, minWidth: 0, borderRightWidth: 1, borderRightColor: ci.color.border },
  splitDetail: { flex: 1.2, minWidth: 0 },
  screen: { padding: 16, gap: 12, backgroundColor: ci.color.background },
  column: { gap: 12 },
  header: { gap: 2 },
  title: { color: ci.color.text, fontSize: 22, fontWeight: '800' as const },
  meta: { color: ci.color.muted, fontSize: 13, lineHeight: 19 },
  error: { color: ci.color.danger, fontSize: 13, lineHeight: 19 },
  card: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 10, borderWidth: 1, borderColor: 'transparent' },
  cardOn: { borderColor: ci.color.accent },
  cardTitle: { color: ci.color.text, fontSize: 16, fontWeight: '800' as const },
  clock: { color: ci.color.accent, fontSize: 42, fontWeight: '800' as const, fontVariant: ['tabular-nums' as const] },
  period: { color: ci.color.text, fontSize: 22, fontWeight: '800' as const },
  paused: { color: ci.color.accent, fontSize: 16, fontWeight: '800' as const },
  toast: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8, padding: 12, borderRadius: ci.radius.card, backgroundColor: ci.color.raised },
  toastText: { color: ci.color.text, fontSize: 14, fontWeight: '700' as const, flexShrink: 1 },
  benchChip: { minHeight: 48, minWidth: 88, paddingHorizontal: 10, borderRadius: ci.radius.control, backgroundColor: ci.color.raised, justifyContent: 'center' as const },
  score: { color: ci.color.text, fontSize: 22, fontWeight: '800' as const },
  input: { minHeight: 46, borderRadius: ci.radius.control, borderWidth: 1, borderColor: ci.color.borderInput, backgroundColor: ci.color.raised, color: ci.color.text, paddingHorizontal: 12, fontSize: 15 },
  row: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 8 },
  primary: { minHeight: 48, paddingHorizontal: 14, borderRadius: ci.radius.control, backgroundColor: ci.color.primary, alignItems: 'center' as const, justifyContent: 'center' as const },
  primaryLabel: { color: ci.color.onPrimary, fontSize: 14, fontWeight: '800' as const },
  secondary: { minHeight: 48, paddingHorizontal: 14, borderRadius: ci.radius.control, backgroundColor: ci.color.raised, alignItems: 'center' as const, justifyContent: 'center' as const },
  secondaryLabel: { color: ci.color.text, fontSize: 14, fontWeight: '700' as const },
  go: { minHeight: 48, paddingHorizontal: 14, borderRadius: ci.radius.control, backgroundColor: ci.color.go, alignItems: 'center' as const, justifyContent: 'center' as const },
  goLabel: { color: ci.color.onGo, fontSize: 14, fontWeight: '800' as const },
  chip: { minHeight: 44, paddingHorizontal: 12, borderRadius: ci.radius.chip, backgroundColor: ci.color.raised, justifyContent: 'center' as const },
  chipOn: { backgroundColor: ci.color.accent },
  chipLabel: { color: ci.color.primary, fontSize: 13, fontWeight: '700' as const },
  chipLabelOn: { color: ci.color.onAccent },
  squadRow: { gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: ci.color.border },
  playerPick: { minHeight: 48, justifyContent: 'center' as const, borderTopWidth: 1, borderTopColor: ci.color.border },
  playerName: { color: ci.color.text, fontSize: 15, fontWeight: '700' as const, flexShrink: 1 },
  boardRow: { minHeight: 48, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, gap: 8, paddingHorizontal: 10, borderRadius: ci.radius.control, backgroundColor: ci.color.raised },
  boardOn: { borderWidth: 2, borderColor: ci.color.accent },
  minutes: { color: ci.color.primary, fontSize: 14, fontWeight: '800' as const, fontVariant: ['tabular-nums' as const] },
  suggest: { gap: 2, paddingVertical: 8, borderTopWidth: 1, borderTopColor: ci.color.border },
  remind: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.accent, gap: 8 },
  remindTitle: { color: ci.color.onAccent, fontSize: 16, fontWeight: '800' as const },
  remindText: { color: ci.color.onAccent, fontSize: 14, fontWeight: '700' as const },
  setupSplit: { flexDirection: 'row' as const, gap: 12, alignItems: 'flex-start' as const },
  setupPitch: { flex: 1.1, minWidth: 0 },
  setupList: { flex: 1, minWidth: 0, gap: 8 },
};
