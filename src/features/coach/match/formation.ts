import type { TeamFormat } from './matchDay';

export type SlotRole = 'GK' | 'DEF' | 'MID' | 'FWD';

export interface FormationSlot {
  id: string;
  label: string;
  role: SlotRole;
  /** 0–100 across the pitch, left to right. */
  x: number;
  /** 0–100 down the pitch. Own goal is at the bottom. */
  y: number;
}

export interface Formation {
  name: string;
  format: TeamFormat;
  slots: FormationSlot[];
}

export interface LineupTemplate {
  format: TeamFormat;
  formationName: string;
  slots: FormationSlot[];
  assignments: Record<string, string>;
}

const ROLE_FOR_POSITION: Record<string, SlotRole> = {
  goalkeeper: 'GK',
  keeper: 'GK',
  gk: 'GK',
  defender: 'DEF',
  defence: 'DEF',
  defense: 'DEF',
  midfielder: 'MID',
  midfield: 'MID',
  forward: 'FWD',
  striker: 'FWD',
  attacker: 'FWD',
};

export const roleForPosition = (position: string | null | undefined): SlotRole | null => {
  if (!position) return null;
  return ROLE_FOR_POSITION[position.trim().toLowerCase()] ?? null;
};

export const fitsSlot = (position: string | null | undefined, role: SlotRole): boolean => roleForPosition(position) === role;

const spread = (count: number, y: number, role: SlotRole, prefix: string): FormationSlot[] => {
  if (count <= 0) return [];
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}${index + 1}`,
    label: count === 1 ? prefix : `${prefix}${index + 1}`,
    role,
    x: ((index + 1) / (count + 1)) * 100,
    y,
  }));
};

type Band = { role: SlotRole; count: number; prefix: string };

function formationFromBands(format: TeamFormat, name: string, bands: Band[]): Formation | null {
  const outfield = bands.reduce((sum, band) => sum + band.count, 0);
  if (outfield !== format - 1 || bands.some(band => band.count < 1)) return null;
  const slots: FormationSlot[] = [{ id: 'GK', label: 'GK', role: 'GK', x: 50, y: 88 }];
  const ordered = [...bands].reverse();
  ordered.forEach((band, index) => {
    const y = ordered.length === 1 ? 36 : 16 + (index * 54) / (ordered.length - 1);
    slots.push(...spread(band.count, y, band.role, band.prefix));
  });
  return { name, format, slots };
}

/** Build a formation from outfield row counts. The keeper is always included. */
export function formationFromRows(format: TeamFormat, name: string, defenders: number, midfielders: number, forwards: number): Formation | null {
  if (defenders < 0 || midfielders < 0 || forwards < 0) return null;
  if (defenders + midfielders + forwards !== format - 1) return null;
  const bands: Band[] = [];
  if (defenders > 0) bands.push({ role: 'DEF', count: defenders, prefix: 'D' });
  if (midfielders > 0) bands.push({ role: 'MID', count: midfielders, prefix: 'M' });
  if (forwards > 0) bands.push({ role: 'FWD', count: forwards, prefix: 'F' });
  return formationFromBands(format, name, bands);
}

const PRESET_BANDS: Record<TeamFormat, { name: string; bands: Band[] }[]> = {
  5: [
    { name: '1-2-1', bands: [{ role: 'DEF', count: 1, prefix: 'D' }, { role: 'MID', count: 2, prefix: 'M' }, { role: 'FWD', count: 1, prefix: 'F' }] },
    { name: '2-1-1', bands: [{ role: 'DEF', count: 2, prefix: 'D' }, { role: 'MID', count: 1, prefix: 'M' }, { role: 'FWD', count: 1, prefix: 'F' }] },
    { name: '1-1-2', bands: [{ role: 'DEF', count: 1, prefix: 'D' }, { role: 'MID', count: 1, prefix: 'M' }, { role: 'FWD', count: 2, prefix: 'F' }] },
  ],
  7: [
    { name: '2-3-1', bands: [{ role: 'DEF', count: 2, prefix: 'D' }, { role: 'MID', count: 3, prefix: 'M' }, { role: 'FWD', count: 1, prefix: 'F' }] },
    { name: '3-2-1', bands: [{ role: 'DEF', count: 3, prefix: 'D' }, { role: 'MID', count: 2, prefix: 'M' }, { role: 'FWD', count: 1, prefix: 'F' }] },
    { name: '2-1-2-1', bands: [{ role: 'DEF', count: 2, prefix: 'D' }, { role: 'MID', count: 1, prefix: 'DM' }, { role: 'MID', count: 2, prefix: 'AM' }, { role: 'FWD', count: 1, prefix: 'F' }] },
  ],
  9: [
    { name: '3-3-2', bands: [{ role: 'DEF', count: 3, prefix: 'D' }, { role: 'MID', count: 3, prefix: 'M' }, { role: 'FWD', count: 2, prefix: 'F' }] },
    { name: '3-2-3', bands: [{ role: 'DEF', count: 3, prefix: 'D' }, { role: 'MID', count: 2, prefix: 'M' }, { role: 'FWD', count: 3, prefix: 'F' }] },
    { name: '3-4-1', bands: [{ role: 'DEF', count: 3, prefix: 'D' }, { role: 'MID', count: 4, prefix: 'M' }, { role: 'FWD', count: 1, prefix: 'F' }] },
  ],
  11: [
    { name: '4-3-3', bands: [{ role: 'DEF', count: 4, prefix: 'D' }, { role: 'MID', count: 3, prefix: 'M' }, { role: 'FWD', count: 3, prefix: 'F' }] },
    { name: '4-4-2', bands: [{ role: 'DEF', count: 4, prefix: 'D' }, { role: 'MID', count: 4, prefix: 'M' }, { role: 'FWD', count: 2, prefix: 'F' }] },
    { name: '4-2-3-1', bands: [{ role: 'DEF', count: 4, prefix: 'D' }, { role: 'MID', count: 2, prefix: 'DM' }, { role: 'MID', count: 3, prefix: 'AM' }, { role: 'FWD', count: 1, prefix: 'F' }] },
    { name: '3-5-2', bands: [{ role: 'DEF', count: 3, prefix: 'D' }, { role: 'MID', count: 5, prefix: 'M' }, { role: 'FWD', count: 2, prefix: 'F' }] },
  ],
};

export function presetsFor(format: TeamFormat): Formation[] {
  return PRESET_BANDS[format].flatMap(preset => {
    const built = formationFromBands(format, preset.name, preset.bands);
    return built ? [built] : [];
  });
}

export function defaultFormation(format: TeamFormat): Formation {
  return presetsFor(format)[0] ?? formationFromRows(format, 'Custom', Math.max(1, format - 2), 0, 1)!;
}

export function customFormation(format: TeamFormat, defenders: number, midfielders: number, forwards: number): Formation | null {
  return formationFromRows(format, `Custom ${defenders}-${midfielders}-${forwards}`, defenders, midfielders, forwards);
}

export function assignedPlayers(assignments: Record<string, string>): string[] {
  return Object.values(assignments).filter(Boolean);
}

export function benchFromSquad(squadIds: readonly string[], assignments: Record<string, string>): string[] {
  const starting = new Set(assignedPlayers(assignments));
  return squadIds.filter(id => !starting.has(id));
}

/** Place a player in a slot. If they already occupy another slot, they move. */
export function placePlayer(assignments: Record<string, string>, slotId: string, playerId: string): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [slot, occupant] of Object.entries(assignments)) {
    if (occupant !== playerId && slot !== slotId) next[slot] = occupant;
  }
  next[slotId] = playerId;
  return next;
}

export function clearSlot(assignments: Record<string, string>, slotId: string): Record<string, string> {
  const next = { ...assignments };
  delete next[slotId];
  return next;
}

/**
 * Move the players who are on the pitch into the new formation.
 * A player keeps a slot of the same role when one is free.
 */
export function remapToFormation(
  onPitch: readonly string[],
  slots: readonly FormationSlot[],
  positionOf: (playerId: string) => string | null,
): Record<string, string> {
  const remainingSlots = [...slots];
  const assignments: Record<string, string> = {};
  const leftover: string[] = [];

  for (const playerId of onPitch) {
    const role = roleForPosition(positionOf(playerId));
    const index = role ? remainingSlots.findIndex(slot => slot.role === role) : -1;
    if (index >= 0) {
      const slot = remainingSlots.splice(index, 1)[0];
      if (slot) assignments[slot.id] = playerId;
    } else {
      leftover.push(playerId);
    }
  }
  for (const playerId of leftover) {
    const slot = remainingSlots.shift();
    if (slot) assignments[slot.id] = playerId;
  }
  return assignments;
}

export interface SlotBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Place a slot on a phone pitch so a full row stays inside the touchline and clear of its neighbours. */
export function slotBox(slot: FormationSlot, pitchWidth: number, slots: readonly FormationSlot[], pitchHeight = 420): SlotBox {
  const row = slots.filter(item => Math.abs(item.y - slot.y) < 1).sort((a, b) => a.x - b.x);
  const gap = 4;
  const width = Math.max(34, Math.min(64, Math.floor((pitchWidth - 8 - gap * Math.max(0, row.length - 1)) / Math.max(1, row.length))));
  const height = 44;
  const total = row.length * width + Math.max(0, row.length - 1) * gap;
  const start = Math.max(4, (pitchWidth - total) / 2);
  const index = Math.max(0, row.findIndex(item => item.id === slot.id));
  const left = start + index * (width + gap);
  const top = Math.max(4, Math.min(pitchHeight - height - 4, (slot.y / 100) * pitchHeight - height / 2));
  return { left, top, width, height };
}

export function slotsOverlap(boxes: readonly SlotBox[]): boolean {
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      if (!a || !b) continue;
      const separate = a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top;
      if (!separate) return true;
    }
  }
  return false;
}

export function slotLabelFor(assignments: Record<string, string>, slots: readonly FormationSlot[], playerId: string): string | null {
  const slotId = Object.entries(assignments).find(([, occupant]) => occupant === playerId)?.[0];
  return slots.find(slot => slot.id === slotId)?.label ?? null;
}
